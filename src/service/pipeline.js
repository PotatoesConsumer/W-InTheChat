/**
 * pipeline.js
 *
 * Chat pipeline (W04, W06): bus events in, chat_message updates out. Contract:
 * docs/harness.md ("Pipeline contract"). Behavior and limits: docs/service.md.
 *
 *   repeat of a recent event      -> coalesced: no message (coalesce.js; player messages
 *                                    only when the same text repeats)
 *   minor game event              -> template line (both conditions)
 *   chat call ("W in the chat")   -> a few viewers spam it, fixed lines (both conditions;
 *                                    chatCalls.js)
 *   major game event / chat       -> reply from the model, persona from the selector (ai)
 *                                 -> scripted line, model never called     (scripted)
 *   timeout / error / bad output  -> fallback line
 *
 * Every random choice (persona, viewer, line) is drawn when the event arrives, before
 * the model runs, so the same seed and events give the same chat whatever the model
 * returns. Coalescing goes by the events' own timestamps, not by the pipeline's state.
 *
 * Model replies wait in a first-in, first-out queue and run one at a time (one 6 GB GPU).
 * Each has a deadline counted from when its event arrived, so waiting in the queue uses
 * up its time; a reply whose deadline is too close by its turn gets a fallback without
 * calling the model. Never "template if the model is busy": that made the chat depend on
 * timing, so the same events could get different replies (docs/pipeline-contract.md,
 * same-choices). Bursts are handled by coalescing instead, and the pacer (pacer.js) keeps
 * the chat under maxMessagesPerSecond by delaying lines, never by dropping them.
 *
 * Every model reply passes the reply check, safety filter included (replyCheck.js),
 * before it's shown.
 */

import { IMPORTANCE } from "../events/schema.js";
import { toContext } from "../events/context.js";
import { createChatMessage } from "../events/chatMessage.js";
import { buildPrompt } from "../ai/contextBuilder.js";
import { PERSONA_PROMPTS } from "../ai/personas/index.js";
import { checkReply, canShowPartial } from "./replyCheck.js";
import { VIEWERS, FALLBACK_LINES, lineFor, scriptedLineFor, pick } from "./templates.js";
import { createLatencyLog } from "./latency.js";
import { selectPersona, PERSONA_WEIGHTS } from "./selector.js";
import { createCoalescer, coalesceKey } from "./coalesce.js";
import { createPacer } from "./pacer.js";
import { chatCall, chatCallLines, CHAT_CALL_LINES } from "./chatCalls.js";
import { sensitiveTopic, sensitiveLine } from "./sensitive.js";
import { seededRandom } from "../game/random.js";

/**
 * Set from the W08 laptop pilot (docs/pilot-w08.md: the wave shooter played by a bot at
 * real time, qwen2.5:3b on the RTX 4050, 3 runs, 107 model replies).
 */
export const PIPELINE_DEFAULTS = Object.freeze({
  /**
   * Longest an event waits for its model reply, counted from when it arrived (queue time
   * included). Past it the reply is aborted and a fallback is sent. The pilot's slowest
   * reply, queue included, took 933 ms; this leaves room for Chrome sharing the GPU.
   */
  replyTimeoutMs: 3000,
  /** Model replies generating at once. One GPU; Ollama would only queue extras anyway. */
  maxGenerationsInFlight: 1,
  /**
   * Don't start a generation with less time than this left; send the fallback instead.
   * The pilot's model calls took up to 781 ms at p95.
   */
  minGenerationMs: 800,
  /**
   * Cap on generated tokens per reply (Ollama num_predict). The pilot's longest reply
   * was 25 tokens, so this cuts nothing and still stops a runaway reply early.
   */
  maxTokens: 32,
  /**
   * Recent chat lines given to the context builder. Off for now: in the first e2e runs
   * qwen2.5:3b copied the lines' "viewer: text" format and phrasing, and invented
   * follow-ups ("4-game streak") from them. Still off with all four personas: with
   * several personas sharing the chat, copied phrasing would blur them further.
   */
  historySize: 0,
  /**
   * The streamer's earlier messages, each with the first replies chat gave, that a reply
   * to a new streamer message gets as its memory (contextBuilder.js memoryLines). Plain
   * sentences, not chat lines, so there's no "viewer: text" format to copy. 0 turns it off.
   */
  memorySize: 3,
  /**
   * Show partial text while the model is still generating. Off: a reply reaches the chat
   * only once it's complete and has passed the reply check, so failed, cut-off or
   * unsafe text is never shown; the game animates the line in instead. A line can't be
   * taken back once shown, so streaming partials can't meet the edge-case contract's
   * fallback and unsafe-output rules (docs/service.md, "Showing replies").
   */
  streamPartials: false,
  /** With streamPartials, a reply is held back until it has this many characters. */
  minStreamChars: 12,
  /**
   * Personas the selector may pick for a model reply. The Hater is in since the output
   * safety filter (W07, safetyFilter.js): its prompt alone still let insults through
   * (docs/personas.md), and the filter replaces those with a fallback.
   */
  aiPersonas: Object.freeze(["fan", "hater", "backseat", "lurker"]),
  /**
   * Same-name game events (or player messages) less than this apart form one run of
   * repeats, measured with the events' own timestamps. Matches QA_LIMITS.coalesceWindowMs.
   */
  coalesceWindowMs: 2_000,
  /** In a run of repeats, the first event is answered, then every this-many-th. */
  repeatReplyEvery: 5,
  /** Most replies one run of repeats gets. QA_LIMITS.maxMessagesPerEvent is 3. */
  maxRepliesPerRun: 3,
  /**
   * New chat messages in any one-second window; more wait their turn. Under
   * QA_LIMITS.maxMessagesPerSecond (5) so clock differences can't push it over.
   */
  maxMessagesPerSecond: 4,
  /**
   * A `quiet` event (nothing has happened for a while; the game sends it) starts viewers
   * talking among themselves: this many lines, from [min, max], each answering the last.
   */
  conversationLines: Object.freeze([2, 5]),
  /** Wait before each next line of a quiet conversation, ms, from [min, max]: chat pace. */
  conversationGapMs: Object.freeze([1_500, 4_000]),
});

export const CONDITIONS = Object.freeze(["ai", "scripted"]);

/** What the game may carry over from the last stream (POST /memory): its first exchanges. */
export const CARRY_OVER = Object.freeze({ maxExchanges: 2, maxReplies: 2, maxLength: 200 });

/**
 * Checks what the game sent from the last stream: `[{said, replies: [{persona, text}]}]`,
 * the streamer's messages and chat's first answers, saved in the player's browser.
 * @returns {{ok: true, value: object[]} | {ok: false, error: string}}
 */
export function checkCarryOver(input) {
  const { maxExchanges, maxReplies, maxLength } = CARRY_OVER;
  const text = (v) => typeof v === "string" && v.trim().length > 0 && v.length <= maxLength;
  if (!Array.isArray(input) || input.length > maxExchanges) {
    return { ok: false, error: `must be an array of at most ${maxExchanges} exchanges` };
  }
  for (const e of input) {
    if (!text(e?.said) || !Array.isArray(e.replies) || e.replies.length > maxReplies) {
      return {
        ok: false,
        error: `each exchange needs said (1-${maxLength} chars) and up to ${maxReplies} replies`,
      };
    }
    if (!e.replies.every((r) => Object.hasOwn(PERSONA_PROMPTS, r?.persona) && text(r.text))) {
      return { ok: false, error: "each reply needs a known persona and text" };
    }
  }
  return {
    ok: true,
    value: input.map((e) => ({
      said: e.said,
      lastStream: true,
      replies: e.replies.map((r) => ({ persona: r.persona, text: r.text })),
    })),
  };
}

/**
 * @param {ReturnType<import("../events/bus.js").createEventBus>} bus
 * @param {(message: Readonly<object>) => void} emit - Receives every chat_message update.
 * @param {object} deps
 * @param {(prompt: string, opts: object) => Promise<{text: string}>} [deps.generate] -
 *   OllamaClient.generate or a fake. Required in the ai condition.
 * @param {"ai" | "scripted"} [deps.condition]
 * @param {() => number} [deps.random] - Seeded in the harness; Math.random otherwise.
 * @param {string} [deps.streamerName]
 * @param {() => number} [deps.now] - Clock for message ts and latency.
 * @param {(row: object) => void} [deps.onReply] - Called once per finished reply (logging).
 * @param {object[]} [deps.lastStream] - From checkCarryOver: what the last stream's chat
 *   remembers. The handle's setLastStream() replaces it when a new stream starts.
 *   Any PIPELINE_DEFAULTS key may also be overridden through deps.
 */
export default function startPipeline(bus, emit, deps = {}) {
  const {
    generate,
    condition = "ai",
    random = Math.random,
    streamerName = "the streamer",
    now = Date.now,
    onReply,
  } = deps;
  let lastStream = deps.lastStream ?? [];
  if (!CONDITIONS.includes(condition)) {
    throw new TypeError(`condition must be one of ${CONDITIONS.join(", ")}`);
  }
  if (condition === "ai" && typeof generate !== "function") {
    throw new TypeError("deps.generate is required in the ai condition");
  }
  const limits = Object.fromEntries(
    Object.entries(PIPELINE_DEFAULTS).map(([key, value]) => [key, deps[key] ?? value]),
  );
  const unknown = limits.aiPersonas.filter((p) => !Object.hasOwn(PERSONA_PROMPTS, p));
  if (limits.aiPersonas.length === 0 || unknown.length > 0) {
    throw new TypeError(
      `aiPersonas must list personas with a prompt; unknown: ${unknown.join(", ") || "none given"}`,
    );
  }

  const latency = createLatencyLog();
  const counts = { template: 0, scripted: 0, ai: 0, fallback: 0 };
  const failures = {};
  const history = [];
  const memory = []; // the streamer's messages and the replies to them, oldest first
  const waits = new Map(); // pending pauses between conversation lines -> their timers
  const queue = []; // model replies waiting their turn, oldest first
  const active = new Map(); // message id -> { controller, task }
  const started = new Set(); // ids of streamed messages that have had an update
  const coalescer = createCoalescer({
    windowMs: limits.coalesceWindowMs,
    every: limits.repeatReplyEvery,
    maxPerRun: limits.maxRepliesPerRun,
  });
  const pacer = createPacer({ maxPerSecond: limits.maxMessagesPerSecond, now });
  let coalesced = 0;
  let stopped = false;

  /** What a new streamer message's prompt remembers: a copy, so later replies don't leak in. */
  function memorySnapshot() {
    const now = memory.map(({ said, spoken, replies }) => ({
      said,
      spoken,
      replies: [...replies],
    }));
    return [...lastStream, ...now];
  }

  function remember(viewer, text) {
    history.push({ viewer, text });
    while (history.length > limits.historySize) history.shift();
  }

  /**
   * Sends one update through the pacer. It's validated now (a bad message throws here,
   * in the bus handler) and stamped when it actually goes out; `onSent` gets it then.
   */
  function send(fields, onSent) {
    if (stopped) return;
    const draft = createChatMessage({ ...fields, ts: now() });
    const isNew = !started.has(draft.id);
    if (draft.done) started.delete(draft.id);
    else started.add(draft.id);
    pacer.push(isNew, () => {
      if (stopped) return;
      const message = createChatMessage({ ...fields, id: draft.id, ts: now() });
      emit(message);
      onSent?.(message);
    });
  }

  function finished(
    ctx,
    { source, persona, text, viewer, firstAt, doneAt, failure, rejected, after },
  ) {
    counts[source]++;
    if (failure) failures[failure] = (failures[failure] ?? 0) + 1;
    remember(viewer, text);
    if (ctx.kind === "chat") {
      memory.find((m) => m.eventId === ctx.eventId)?.replies.push({ persona, text });
    }
    const row = {
      eventId: ctx.eventId,
      source,
      firstTextMs: firstAt - ctx.ts,
      completionMs: doneAt - ctx.ts,
    };
    latency.record(row);
    onReply?.({ ...row, persona, text, failure: failure ?? null, ...(rejected && { rejected }) });
    after?.(text);
  }

  /** One-update reply from a fixed line (template, scripted). */
  function replyWithLine(ctx, { persona, viewer, source, text, after }) {
    send({ eventId: ctx.eventId, persona, viewer, source, text, done: true }, (sent) =>
      finished(ctx, { source, persona, text, viewer, firstAt: sent.ts, doneAt: sent.ts, after }),
    );
  }

  /** Runs `fn` after `ms`, unless the pipeline stops first; idle() waits for it. */
  function later(ms, fn) {
    let timer;
    const wait = new Promise((resolve) => {
      timer = setTimeout(() => {
        waits.delete(wait);
        resolve();
        if (!stopped) fn();
      }, ms);
    });
    waits.set(wait, timer);
  }

  /**
   * A quiet moment: viewers talk among themselves, each line answering the one before,
   * with a pause between lines. Who speaks, how many lines and the pauses are drawn now,
   * from `roll`, so they never depend on the replies or on timing.
   */
  function replyWithConversation(ctx, { persona, viewer, roll }) {
    const random = seededRandom((Math.floor(roll * 2 ** 32) ^ 0x85ebca6b) >>> 0);
    const [minLines, maxLines] = limits.conversationLines;
    const count = minLines + Math.floor(random() * (maxLines - minLines + 1));
    const speakers = [{ persona, viewer }];
    while (speakers.length < count) {
      const previous = speakers.at(-1).persona;
      const others = limits.aiPersonas.filter(
        (p) => p !== previous && (PERSONA_WEIGHTS.quiet[p] ?? 0) > 0,
      );
      if (others.length === 0) break;
      const next = selectPersona(ctx, random(), others);
      const known = speakers.find((s) => s.persona === next);
      speakers.push({ persona: next, viewer: known?.viewer ?? pick(VIEWERS[next], random) });
    }
    const [minGap, maxGap] = limits.conversationGapMs;
    const gaps = speakers.map(() => minGap + random() * (maxGap - minGap));
    const fallbacks = speakers.map(() => pick(FALLBACK_LINES, random));
    const said = [];

    const step = (i) => {
      if (stopped || i >= speakers.length) return;
      const { persona: who, viewer: name } = speakers[i];
      const after = (text) => {
        said.push({ persona: who, text });
        if (i + 1 < speakers.length) later(gaps[i], () => step(i + 1));
      };
      if (condition === "scripted") {
        const text = fixedLine(`scripted:${who}:quiet`, (prev) =>
          scriptedLineFor(ctx, who, random, prev),
        );
        replyWithLine(ctx, { persona: who, viewer: name, source: "scripted", text, after });
      } else {
        replyWithModel(ctx, {
          persona: who,
          viewer: name,
          fallbackText: fallbacks[i],
          conversation: [...said],
          after,
        });
      }
    };
    step(0);
  }

  /**
   * A chat call: CHAT_CALL_LINES viewers spam the token. The selector's persona goes
   * first, so both conditions show the same labels; the rest are a Fan and the Lurker.
   * Viewers and wording come from `roll`, drawn at arrival like every other choice.
   */
  function replyWithChatCall(ctx, { persona, viewer, token, roll }) {
    const personas = [persona, "fan", "lurker"].slice(0, CHAT_CALL_LINES);
    const random = seededRandom((Math.floor(roll * 2 ** 32) ^ 0x9e3779b9) >>> 0);
    const used = new Set([viewer]);
    chatCallLines(token, personas, roll).forEach((line, i) => {
      let who = viewer;
      if (i > 0) {
        const free = VIEWERS[line.persona].filter((v) => !used.has(v));
        who = pick(free.length ? free : VIEWERS[line.persona], random);
        used.add(who);
      }
      replyWithLine(ctx, {
        persona: line.persona,
        viewer: who,
        source: "template",
        text: line.text,
      });
    });
  }

  /**
   * Queues a model reply. The prompt is built now, from the chat as it is when the event
   * arrives, and the deadline starts now too.
   */
  function replyWithModel(ctx, { persona, viewer, fallbackText, conversation, after }) {
    const { system, prompt } = buildPrompt(ctx, {
      persona,
      streamerName,
      history: [...history],
      memory: ctx.kind === "chat" ? memorySnapshot() : [],
      ...(conversation && { conversation }),
    });
    queue.push({
      ctx,
      persona,
      viewer,
      fallbackText,
      after,
      system,
      prompt,
      deadline: now() + limits.replyTimeoutMs,
    });
    pump();
  }

  /** Starts queued replies while there's a free generation slot. */
  function pump() {
    while (!stopped && queue.length > 0 && active.size < limits.maxGenerationsInFlight) {
      const job = queue.shift();
      const remaining = job.deadline - now();
      if (remaining < limits.minGenerationMs) {
        // Waited too long for a turn: answer now, without the model.
        const { ctx, persona, viewer, fallbackText, after } = job;
        send(
          {
            eventId: ctx.eventId,
            persona,
            viewer,
            source: "fallback",
            text: fallbackText,
            done: true,
          },
          (sent) =>
            finished(ctx, {
              source: "fallback",
              persona,
              text: fallbackText,
              viewer,
              firstAt: sent.ts,
              doneAt: sent.ts,
              failure: "queue_timeout",
              after,
            }),
        );
        continue;
      }
      runModelReply(job, remaining);
    }
  }

  /** Model reply (streamed if streamPartials); falls back to `fallbackText` if nothing usable was shown. */
  function runModelReply({ ctx, persona, viewer, fallbackText, system, prompt, after }, remaining) {
    const { parse } = PERSONA_PROMPTS[persona];
    const id = globalThis.crypto.randomUUID();
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        controller.abort(
          new DOMException(`no reply within ${limits.replyTimeoutMs}ms`, "TimeoutError"),
        ),
      remaining,
    );
    let shown = ""; // text of the last update sent
    let firstAt = null;
    let done = false;

    const update = (text, isDone, source, onSent) => {
      shown = text;
      send({ id, eventId: ctx.eventId, persona, viewer, source, text, done: isDone }, (sent) => {
        firstAt ??= sent.ts;
        onSent?.(sent);
      });
    };

    // Streaming: show a partial only if it passes the checks and extends what's shown,
    // so a message's text only ever grows (docs/events.md, "Streaming").
    const onText = (raw) => {
      if (done || stopped || controller.signal.aborted) return;
      const text = parse(raw);
      if (text === shown || !text.startsWith(shown)) return;
      if (!canShowPartial(text, limits.minStreamChars)) return;
      update(text, false, "ai");
    };

    const task = (async () => {
      let reply = null;
      let failure = null;
      let rejected = null;
      try {
        const result = await generate(prompt, {
          system,
          maxTokens: limits.maxTokens,
          signal: controller.signal,
          onText: limits.streamPartials ? onText : undefined,
        });
        const parsed = parse(String(result?.text ?? ""));
        const check = checkReply(parsed);
        if (check.ok) reply = check.text;
        else {
          failure = check.reason;
          // Never shown; kept for the log so failures can be reviewed (proposal).
          rejected = { text: parsed.slice(0, 200), category: check.category ?? null };
        }
      } catch (err) {
        failure = err?.name === "TimeoutError" ? "timeout" : "error";
      } finally {
        clearTimeout(timer);
        done = true;
      }
      if (stopped) return;

      let source = "ai";
      let text;
      if (shown) {
        // Already on screen: finish the line. A message never changes source or shrinks,
        // so a bad ending stops at the part already shown.
        text = reply !== null && reply.startsWith(shown) ? reply : shown;
      } else if (reply !== null) {
        text = reply;
      } else {
        source = "fallback";
        text = fallbackText;
      }
      update(text, true, source, (sent) =>
        finished(ctx, {
          source,
          persona,
          text,
          viewer,
          firstAt,
          doneAt: sent.ts,
          failure,
          rejected,
          after,
        }),
      );
    })().finally(() => {
      active.delete(id);
      pump();
    });

    active.set(id, { controller, task });
  }

  /** The last fixed line per event (and per persona for scripted), so none repeats twice in a row. */
  const lastLines = new Map();
  const fixedLine = (key, choose) => {
    const text = choose(lastLines.get(key));
    lastLines.set(key, text);
    return text;
  };

  const off = bus.subscribe("*", (event) => {
    if (stopped) return;
    const ctx = toContext(event);
    const lineKey = ctx.kind === "chat" ? "chat" : ctx.name;

    // Choices first, before the model runs: three draws per event on every path, even
    // for an event that's coalesced, so one event's fate never shifts another's choices.
    const personaRoll = random();
    // Major events and player chat get a persona from the selector in both conditions,
    // from the same roll and the same aiPersonas, so a seed gives the same persona labels
    // whether the line is generated or scripted. Minor-event templates are the Fan's.
    const answered = ctx.importance !== IMPORTANCE.MINOR;
    const persona = answered ? selectPersona(ctx, personaRoll, limits.aiPersonas) : "fan";
    const viewer = pick(VIEWERS[persona], random);
    const roll = random();

    const token = ctx.kind === "chat" ? chatCall(ctx.facts.playerMessage) : null;
    // A self-harm joke, a group of people, looks, sex or where they live: fixed lines in
    // both conditions, never the model (sensitive.js).
    const topic = ctx.kind === "chat" && !token ? sensitiveTopic(ctx.facts.playerMessage) : null;
    if (!coalescer.admit(coalesceKey(ctx), ctx.ts)) {
      coalesced++;
    } else if (token) {
      replyWithChatCall(ctx, { persona, viewer, token, roll });
    } else if (topic) {
      const text = fixedLine(`sensitive:${topic}:${persona}`, (prev) =>
        sensitiveLine(topic, persona, roll, prev),
      );
      replyWithLine(ctx, { persona, viewer, source: "template", text });
    } else if (ctx.kind === "game" && ctx.name === "quiet") {
      replyWithConversation(ctx, { persona, viewer, roll });
    } else if (ctx.importance === IMPORTANCE.MINOR) {
      const text = fixedLine(`template:${lineKey}`, (prev) => lineFor(ctx, () => roll, prev));
      replyWithLine(ctx, { persona, viewer, source: "template", text });
    } else if (condition === "scripted") {
      const text = fixedLine(`scripted:${persona}:${lineKey}`, (prev) =>
        scriptedLineFor(ctx, persona, () => roll, prev),
      );
      replyWithLine(ctx, { persona, viewer, source: "scripted", text });
    } else {
      replyWithModel(ctx, { persona, viewer, fallbackText: pick(FALLBACK_LINES, () => roll) });
    }

    if (ctx.kind === "chat" && !topic) remember(streamerName, ctx.facts.playerMessage);
    // Remembered after its own prompt is built, so a message never remembers itself.
    // Chat calls ("W in the chat") aren't worth remembering, and a sensitive message
    // must never come back through the model.
    if (ctx.kind === "chat" && !token && !topic && limits.memorySize > 0) {
      memory.push({
        eventId: ctx.eventId,
        said: ctx.facts.playerMessage,
        spoken: ctx.facts.spoken === true,
        replies: [],
      });
      while (memory.length > limits.memorySize) memory.shift();
    }
  });

  return {
    /**
     * A new stream starts: chat remembers the last one (from checkCarryOver) and forgets
     * this pipeline's own memory, which belonged to the stream before.
     */
    setLastStream(carried) {
      lastStream = carried;
      memory.length = 0;
    },
    stop() {
      stopped = true;
      off();
      queue.length = 0;
      for (const timer of waits.values()) clearTimeout(timer);
      waits.clear();
      pacer.stop();
      for (const { controller } of active.values()) {
        controller.abort(new DOMException("pipeline stopped", "AbortError"));
      }
    },
    /** Resolves once no model reply is queued or in flight and every line has gone out. */
    async idle() {
      // A line's `after` runs once the pacer sends it, and may start a pause, so settle
      // until nothing is generating, queued, paused or waiting to go out.
      for (;;) {
        await Promise.allSettled([...[...active.values()].map((a) => a.task), ...waits.keys()]);
        await pacer.idle();
        if (active.size === 0 && queue.length === 0 && waits.size === 0) break;
      }
    },
    /** Counts by final source, coalesced events, failure reasons, and p50/p95 latency. */
    stats() {
      return {
        condition,
        replies: { ...counts },
        coalesced,
        failures: { ...failures },
        latency: latency.summary(),
      };
    },
  };
}
