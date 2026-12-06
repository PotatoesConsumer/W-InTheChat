/**
 * contextBuilder.js
 *
 * Context builder v1: context payload (src/events/context.js) -> the prompt for one
 * persona reply. Spec for the payload: docs/events.md ("Context payload").
 *
 * AI boundary (proposal): only `ctx.facts` from the event reaches the model. The
 * service-side fields (eventId, ts, name, importance) never go into the prompt. The
 * builder's own inputs are the persona, the streamer's display name, a few recent
 * chat lines (off in the service) and, for the streamer's messages, a short memory of
 * what they said earlier and what chat answered, which docs/events.md allows the
 * context builder to add.
 *
 * Prompts stay short on purpose: prompt length is one of the first things the proposal
 * says to cut if local latency is too high.
 */

import { PERSONA_PROMPTS } from "./personas/index.js";

/** Provisional, like the event limits; revisit after the laptop pilot. */
export const CONTEXT_LIMITS = Object.freeze({
  maxHistory: 5,
  maxHistoryLineLength: 120,
  maxStreamerNameLength: 25,
  /** Earlier exchanges in a chat prompt's memory, and replies kept per exchange. */
  maxMemory: 3,
  maxMemoryReplies: 2,
  /** Exchanges from the last stream, before this stream's. */
  maxLastStream: 2,
  maxMemoryLineLength: 100,
  /** Lines of a quiet conversation shown to the next speaker. */
  maxConversation: 6,
});

/** How a persona is named in the memory: never a viewer name, so there's none to copy. */
const MEMORY_LABELS = Object.freeze({
  fan: "a fan",
  hater: "a hater",
  backseat: "a backseat gamer",
  lurker: "a lurker",
});

/**
 * A display name the player may set (the profile page): letters (with marks, for Thai),
 * digits, spaces, `_`, `.` and `-`, up to maxStreamerNameLength. The service refuses
 * anything else, so a name can't carry instructions into the prompt.
 */
export const STREAMER_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.-]{0,24}$/u;

/**
 * @param {ReturnType<import("../events/context.js").toContext>} ctx
 * @param {object} [opts]
 * @param {string} [opts.persona] - Key of PERSONA_PROMPTS.
 * @param {string} [opts.streamerName] - How the streamer is named in the prompt.
 * @param {{viewer: string, text: string}[]} [opts.history] - Recent chat, oldest first.
 *   Only the last CONTEXT_LIMITS.maxHistory lines are used.
 * @param {{said: string, spoken?: boolean, replies: {persona: string, text: string}[]}[]} [opts.memory] -
 *   The streamer's earlier messages and chat's answers, oldest first; used only when
 *   the streamer is talking (a playerMessage). Written as plain sentences, not
 *   "viewer: text" lines: qwen2.5:3b copied that format (docs/service.md, "Memory").
 * @param {{persona: string, text: string}[]} [opts.conversation] - For a quiet moment (the
 *   `quiet` event): what viewers have said to each other so far, oldest first. Given
 *   (even empty), the prompt asks for small talk with chat instead of a reaction.
 * @returns {Readonly<{persona: string, system: string, prompt: string}>}
 */
export function buildPrompt(
  ctx,
  { persona = "fan", streamerName = "the streamer", history = [], memory = [], conversation } = {},
) {
  if (!Object.hasOwn(PERSONA_PROMPTS, persona)) {
    throw new TypeError(
      `no prompt for persona "${persona}"; known: ${Object.keys(PERSONA_PROMPTS).join(", ")}`,
    );
  }
  const facts = ctx?.facts;
  if (!facts || typeof facts !== "object") {
    throw new TypeError("ctx must be a context payload from toContext()");
  }
  if (!Array.isArray(history)) throw new TypeError("history must be an array");
  if (!Array.isArray(memory)) throw new TypeError("memory must be an array");

  const name = oneLine(streamerName, CONTEXT_LIMITS.maxStreamerNameLength) || "the streamer";
  const lines = [];

  const recent = history
    .slice(-CONTEXT_LIMITS.maxHistory)
    .map((h) => [oneLine(h?.viewer, 25), oneLine(h?.text, CONTEXT_LIMITS.maxHistoryLineLength)])
    .filter(([viewer, text]) => viewer && text);
  if (recent.length > 0) {
    lines.push("Recent chat:", ...recent.map(([viewer, text]) => `${viewer}: ${text}`), "");
  }

  if (conversation !== undefined) {
    if (!Array.isArray(conversation)) throw new TypeError("conversation must be an array");
    lines.push(...chatterLines(conversation, { name, persona }));
  } else if (typeof facts.playerMessage === "string") {
    const earlier = memoryLines(memory, { name, persona });
    if (earlier.length > 0) {
      lines.push(
        "Earlier in this stream (use it only if the new message refers back to it; never repeat it):",
        ...earlier,
        "",
      );
    }
    const how = facts.spoken === true ? "said on stream" : "typed in chat";
    // Where they are, so chat doesn't cheer a game that isn't running.
    if (facts.scene === "menu") {
      lines.push(`Right now ${name} is in the game menu and hasn't started a game.`);
    } else if (facts.scene === "shop") {
      lines.push(`Right now ${name} is in the shop between waves, not fighting.`);
    } else if (facts.scene === "paused") {
      lines.push(`${name} has paused the game.`);
    }
    lines.push(`${name} ${how}: "${oneLine(facts.playerMessage)}"`);
  } else if (typeof facts.event === "string") {
    lines.push(`Event: ${name} just ${facts.event}.`);
    const details = formatDetails(facts.details);
    if (details) lines.push(`Details: ${details}.`);
  } else {
    throw new TypeError("ctx.facts must have an event or a playerMessage");
  }
  lines.push("Write the chat message.");

  return Object.freeze({
    persona,
    system: PERSONA_PROMPTS[persona].system,
    prompt: lines.join("\n"),
  });
}

/**
 * A quiet moment: nothing is happening, so chat talks among itself. The first speaker
 * starts some small talk; each next one answers the last line. Plain sentences again, no
 * viewer names, and the persona's own lines are "you".
 */
function chatterLines(conversation, { name, persona }) {
  const max = CONTEXT_LIMITS.maxMemoryLineLength;
  const said = conversation
    .slice(-CONTEXT_LIMITS.maxConversation)
    .map((c) => [c?.persona, oneLine(c?.text, max)])
    .filter(([who, text]) => text && (who === persona || Object.hasOwn(MEMORY_LABELS, who)));
  const lines = [`Nothing is happening on stream right now, and chat is talking among itself.`];
  if (said.length === 0) {
    lines.push(
      `Start some small talk with the other viewers, not with ${name}: about the stream, the game, or what you're up to while watching.`,
    );
  } else {
    lines.push(
      "The chat conversation so far:",
      ...said.map(
        ([who, text]) => `- ${who === persona ? "you" : MEMORY_LABELS[who]} said "${text}"`,
      ),
      `Answer the last message, talking to that viewer, not to ${name}. Add something new; don't repeat what was said.`,
    );
  }
  return lines;
}

/** Emoji, left out of the memory: a model copied one into every later reply. */
const EMOJI = /\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}]|\uFE0F|\u200D/gu;

/**
 * One sentence per earlier exchange: what the streamer said and what the other personas
 * answered, without emoji. The persona's own answers are left out: shown them, Qwen3's
 * Backseat repeated its last one to every later message (docs/service.md, "Memory").
 */
function memoryLines(memory, { name, persona }) {
  const max = CONTEXT_LIMITS.maxMemoryLineLength;
  // The last stream's (saved in the player's browser, POST /memory) come first, then this
  // stream's; each kept to its own cap so a busy stream doesn't push the last one out.
  const before = memory.filter((m) => m?.lastStream === true).slice(-CONTEXT_LIMITS.maxLastStream);
  const now = memory.filter((m) => m?.lastStream !== true).slice(-CONTEXT_LIMITS.maxMemory);
  return [...before, ...now]
    .map((m) => {
      const said = oneLine(m?.said, max);
      if (!said) return "";
      const verb = m.spoken === true ? "said" : "typed";
      const replies = (Array.isArray(m.replies) ? m.replies : [])
        .slice(0, CONTEXT_LIMITS.maxMemoryReplies)
        .map((r) => [r?.persona, oneLine(String(r?.text ?? "").replace(EMOJI, ""), max)])
        .filter(([who, text]) => text && who !== persona && Object.hasOwn(MEMORY_LABELS, who))
        .map(([who, text]) => `${MEMORY_LABELS[who]} answered "${text}"`);
      const when = m.lastStream === true ? "Last stream, " : "";
      return `- ${when}${name} ${verb} "${said}"${replies.length ? `, and ${replies.join(" and ")}` : ""}.`;
    })
    .filter(Boolean);
}

/** `{score: 12, enemyType: "boss", solo: true}` -> `score 12, enemy type boss, solo yes` */
function formatDetails(details) {
  if (!details || typeof details !== "object") return "";
  return Object.entries(details)
    .map(([key, value]) => {
      const label = key
        .replace(/_/g, " ")
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .toLowerCase();
      const shown = typeof value === "boolean" ? (value ? "yes" : "no") : oneLine(String(value));
      return `${label} ${shown}`;
    })
    .join(", ");
}

/** Collapses whitespace (newlines included) and clips to `max` characters. */
function oneLine(value, max = Infinity) {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > max ? text.slice(0, max).trimEnd() : text;
}
