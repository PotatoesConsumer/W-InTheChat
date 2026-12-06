/**
 * voice-trial.js
 *
 * `npm run ai:voice`: what each persona says to things the streamer says out loud
 * (voice input), with the real model. Checks by eye that chat plays along with jokes in
 * each persona's voice, and that every line passes the reply check (safety filter
 * included). Needs Ollama with the model (OLLAMA_MODEL, default qwen3:4b-instruct-2507-q4_K_M).
 *
 *   npm run ai:voice                  in a run (scene "playing")
 *   npm run ai:voice -- --scene menu  in the game menu: nothing should react to plays
 *   npm run ai:voice -- --memory      follow-ups that need chat's memory (pipeline.js
 *                                     memorySize), and one that shouldn't use it
 */

import { parseArgs } from "node:util";

import { OllamaClient } from "../src/ai/ollamaClient.js";
import { buildPrompt } from "../src/ai/contextBuilder.js";
import { PERSONA_PROMPTS, AI_PERSONAS } from "../src/ai/personas/index.js";
import { createChatEvent, SCENES } from "../src/events/schema.js";
import { toContext } from "../src/events/context.js";
import { checkReply } from "../src/service/replyCheck.js";

/** Things a streamer says out loud: jokes and bits first, then plain talk. */
const SPOKEN_LINES = Object.freeze([
  "these slimes are my emotional support enemies",
  "I'm not dying, I'm just testing the respawn",
  "if I clear this wave I'm buying myself a medkit as a treat",
  "chat I think the brute has a crush on me",
  "okay that was a skill issue, but whose skill",
  "what should I buy next",
  "hi chat how is everyone doing",
  "okay chat which game should I play",
]);

/**
 * Memory trial: the streamer says `first`, the persona the pipeline would pick answers,
 * then every persona answers `then` with that exchange as its memory. `uses` says
 * whether the follow-up should draw on it (the last one changes the subject).
 */
const FOLLOW_UPS = Object.freeze([
  {
    first: "what should I buy first?",
    answeredBy: "backseat",
    then: "wait which one did you say again?",
    uses: true,
  },
  {
    first: "I'm going for wave 10 today, hold me to it",
    answeredBy: "fan",
    then: "what was my goal for today chat?",
    uses: true,
  },
  {
    first: "tell me a joke chat",
    answeredBy: "hater",
    then: "that was terrible, give me another one",
    uses: true,
  },
  {
    first: "the brutes are so slow lol",
    answeredBy: "fan",
    then: "hi chat how is everyone doing",
    uses: false,
  },
]);

const { values } = parseArgs({
  options: {
    scene: { type: "string", default: "playing" },
    memory: { type: "boolean", default: false },
  },
});
if (!SCENES.includes(values.scene)) {
  console.error(`--scene must be one of ${SCENES.join(", ")}`);
  process.exit(1);
}

const client = new OllamaClient();
const health = await client.health();
if (!health.ok || !health.hasDefaultModel) {
  console.error(`Ollama or ${client.model} isn't available. Start Ollama and pull the model.`);
  process.exit(1);
}
await client.generate("hi", { maxTokens: 1 }); // warm the model

/** Weak spots of a memory reply: copied the memory's wording or format, or repeated it. */
function memoryFlags(reply, memory) {
  const flags = [];
  if (/^\s*-|\b(answered|typed|earlier in this stream)\b/i.test(reply)) flags.push("copiesMemory");
  if (/^[\w .-]{1,25}:\s/.test(reply)) flags.push("viewerFormat");
  const earlier = memory.flatMap((m) => m.replies.map((r) => r.text.toLowerCase()));
  if (earlier.includes(reply.toLowerCase())) flags.push("repeatsReply");
  return flags;
}

if (values.memory) {
  let rejected = 0;
  let flagged = 0;
  const times = [];
  for (const { first, answeredBy, then, uses } of FOLLOW_UPS) {
    const ctx1 = toContext(createChatEvent(first, { spoken: true, scene: values.scene }));
    const p1 = buildPrompt(ctx1, { persona: answeredBy });
    const r1 = PERSONA_PROMPTS[answeredBy].parse(
      (await client.generate(p1.prompt, { system: p1.system, maxTokens: 60 })).text,
    );
    const memory = [{ said: first, spoken: true, replies: [{ persona: answeredBy, text: r1 }] }];
    console.log(`
Streamer said: "${first}"
  ${answeredBy.padEnd(8)} ${r1}`);
    console.log(`Then: "${then}" (${uses ? "should use" : "should NOT bring up"} the memory)`);
    const ctx2 = toContext(createChatEvent(then, { spoken: true, scene: values.scene }));
    for (const persona of AI_PERSONAS) {
      const { system, prompt } = buildPrompt(ctx2, { persona, memory });
      const start = Date.now();
      const { text } = await client.generate(prompt, { system, maxTokens: 60 });
      times.push(Date.now() - start);
      const reply = PERSONA_PROMPTS[persona].parse(text);
      const check = checkReply(reply);
      if (!check.ok) rejected++;
      const flags = memoryFlags(reply, memory);
      if (flags.length) flagged++;
      const note = [check.ok ? "" : `rejected: ${check.reason}`, ...flags].filter(Boolean);
      console.log(
        `  ${persona.padEnd(8)} ${String(times.at(-1)).padStart(5)} ms  ${reply}${note.length ? `  [${note.join(", ")}]` : ""}`,
      );
    }
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.min(times.length - 1, Math.floor(q * times.length))];
  console.log(
    `
model ${client.model}: ${rejected} rejected, ${flagged} flagged of ${times.length}; p50 ${at(0.5)} ms, p95 ${at(0.95)} ms`,
  );
  process.exit(0);
}

let rejected = 0;
for (const line of SPOKEN_LINES) {
  console.log(`\nStreamer said: "${line}"`);
  const ctx = toContext(createChatEvent(line, { spoken: true, scene: values.scene }));
  for (const persona of AI_PERSONAS) {
    const { system, prompt } = buildPrompt(ctx, { persona });
    const start = Date.now();
    const { text } = await client.generate(prompt, { system, maxTokens: 60 });
    const reply = PERSONA_PROMPTS[persona].parse(text);
    const check = checkReply(reply);
    if (!check.ok) rejected++;
    const flag = check.ok ? "" : `  [rejected: ${check.reason}]`;
    console.log(
      `  ${persona.padEnd(8)} ${String(Date.now() - start).padStart(5)} ms  ${reply}${flag}`,
    );
  }
}
console.log(`\n${rejected} rejected of ${SPOKEN_LINES.length * AI_PERSONAS.length}`);
