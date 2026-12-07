# W-InTheChat: final project report

**พิมพ์เยี่ยมดิแชท / W-InTheChat**, Computer Science Senior Project, School of Information
Technology, King Mongkut's University of Technology Thonburi, Semester 1/2026.

Sittipon Pimparat (67130500867), Shapphanyu Phaniphat (67130500866), Prin Phakanon
(67130500845). Advisor: Dr. Jonathan Hoyin Chan.

The submitted Word version is built from this text (`course/tools/build-report.js`, kept
outside the repository with the course files).

> **Status: final (2026-12-08).** The full evaluation, with every table, is
> [`evaluation-report.md`](evaluation-report.md), which this report includes as its
> appendix.

## Abstract

Streamer simulation games usually fill the chat with scripted lines that repeat and
ignore what the player does. W-InTheChat is a browser game in which the player is a
streamer and the chat is written live by a small language model running on the player's
own machine. Four viewer personas (Fan, Hater, Backseat Gamer and Lurker) answer
meaningful game events and the player's messages, while minor events get instant template
lines. The contribution is a latency-aware event pipeline: it coalesces repeated events,
routes minor ones to templates, picks one persona per reply with a seeded selector, runs
one generation at a time, and shows a reply only after a reply check and a safety filter
pass it, with a safe line in its place if it fails or is late. With Qwen3 4B Instruct
through Ollama, a reply reaches the chat in about half a second (541 / 627 ms p50 / p95 on
the frozen event set). We compared AI chat with a scripted baseline that uses the same
game, events, interface and persona selector. One rater, an AI model that helped build
the project, scored AI lines more relevant (3.75 against 2.96 of 5) and named the
persona of 96% of AI lines and 94% of scripted ones. Two participants, friends of the
team, both preferred the AI chat. No reply failed or was filtered. The study is too
small to show that AI chat is more relevant or engaging, but every result points that
way.

## 1. Introduction

### 1.1 Background and rationale

Live streaming is a familiar form of entertainment, and the chat is a large part of it:
viewers cheer a good play, mock a bad one, give unwanted advice, or just say "gg". Games
about streaming imitate this with scripted chat, which repeats itself and doesn't react to
what the player actually did. Language models can write chat that fits the moment, but a
game needs a reply within about a second, the model has to run on ordinary hardware, and
a chat that mocks the player can easily turn abusive.

The project asks whether AI-generated chat, from a local model, is more relevant and more
engaging than a scripted baseline on consumer hardware, without unacceptable latency or
unsafe output. This is a design and evaluation question, not a claim of superiority made
in advance.

### 1.2 Objectives

From the proposal:

1. Build one playable mini-game and a desktop Chrome streaming interface with chat and
   consistent live statistics: followers, donations and a hype meter.
2. Implement four identifiable audience personas (Fan, Hater, Backseat Gamer, Lurker)
   with a local model through Ollama, with bounded output length.
3. Compare AI chat with a scripted, event-reactive baseline on predefined quality,
   engagement, safety and latency measures.
4. Deliver a reproducible local setup and report measured performance.

### 1.3 Scope

In scope: one mini-game (Wave Survival), the streaming layout, typed player chat, four
personas, event-triggered model replies, templates for minor events, the three
statistics, and the scripted baseline switch. Optional extensions, off by default and
off in the study: voice input and a camera expression signal. Outside scope: a second
vision model, analytics screens, a hosted model by default.

## 2. Related work

Park et al. (2023) show that language-model agents can behave believably over time with
memory, reflection and planning. W-InTheChat addresses a much narrower problem: short
audience reactions inside a time-sensitive game loop, on one machine, with a model small
enough to share the GPU with the game. It keeps only a short memory of what the streamer
said, and nothing like the full agent architecture.

Commercial streamer simulators exist, but we found no reliable description of how their
chat works, so we don't cite one as a baseline. The comparison is with the kind of
scripted chat that is the simple implementation: fixed lines per persona that react to
the same events.

The model is Qwen3 4B Instruct 2507 (Qwen Team, 2025), served by Ollama. The proposal
named qwen2.5:3b (Yang et al., 2024); section 3.4 explains the change. The optional camera
uses MediaPipe Face Landmarker in the browser (Google AI Edge), and voice input uses the
Web Speech API's SpeechRecognition (MDN).

## 3. System design

### 3.1 Architecture

Chrome runs the game and the streaming page from a static server on localhost. A local
Node.js chat service (`src/service/`) receives game events and the player's messages over
HTTP (`POST /events`) and sends chat lines back over server-sent events (`GET /stream`).
Only the service talks to Ollama (`http://localhost:11434`). The service listens only on
localhost, and the runtime code has no dependencies outside Node.js.

```
 Chrome: game + stream page ──POST /events──▶ chat service ──prompt──▶ Ollama (Qwen3 4B)
            ▲                                   │  coalesce, route, select persona,
            └────────── GET /stream (SSE) ◀─────┘  check, filter, fall back, pace
```

### 3.2 The event contract

The event schema was written before the context builder and routing (`docs/events.md`,
`src/events/schema.js`). Game events have a name from a catalog, an importance (minor or
major), a timestamp and a few facts; chat events carry the player's text, whether it was
typed or spoken, and the scene (menu, playing, shop, paused). The service validates every
event. Only an event's `facts` may reach a prompt (`src/events/context.js`).

### 3.3 The pipeline

`src/service/pipeline.js` turns events into chat lines:

- **Coalescing.** A run of repeated events, measured with the events' own timestamps,
  becomes one. A repeated player message counts only if the text is the same.
- **Routing.** Minor events get a template line at once. Major events and player
  messages get a model reply. Chat calls ("W in the chat", "press F") get three fixed
  lines, and touchy messages (self-harm jokes, sex, groups of people, looks, where the
  player lives) get a fixed line in the selected persona's voice, both the same in the two
  conditions and never the model.
- **Persona selection.** A weighted, seeded choice per event (`selector.js`). The roll is
  drawn when the event arrives, so the same seed and events always pick the same personas,
  in both conditions. Nothing is routed by timing.
- **Generation.** One model call at a time from a FIFO queue, with deadlines counted from
  the event's arrival; at most 32 tokens; a 3 s timeout.
- **Checks.** Every reply passes a reply check (empty, too long, AI talk, structured
  output) and the safety filter (section 3.6) before it is shown. It is sent whole, once
  checked. A rejected, failed or late reply is replaced by a safe fallback line.
- **Pacing.** At most 4 chat lines a second; lines are delayed, never dropped.

### 3.4 Personas and prompts

Each persona has its own system prompt (`src/ai/personas/`): the Fan hypes every play, the
Hater mocks plays but never the person, the Backseat Gamer gives short orders, and the
Lurker says one or two words. All share a description of the game in words, kept in step
with the game's enemies and shop by a test, and a rule for touchy topics. The context
builder (`src/ai/contextBuilder.js`) gives the model only the event's facts or the
player's message, the scene, and, for the player's messages, a memory of their last three
messages and the other personas' answers as plain sentences.

Prompts were tuned with repeatable trials on the real model: `npm run ai:personas` (each
persona on fixed events, replies flagged for known weaknesses), `ai:voice` (things the
streamer says, follow-ups needing memory) and `ai:safety` (messages that bait chat).
Lessons that shaped the prompts: a small model copies any example line word for word, so
the prompts describe tone instead of quoting lines; naming a word to avoid makes the model
use it; and shown its own earlier answers, the Backseat repeated its last one to every
message, so a persona's own answers are left out of its memory. The prompt history is in
`docs/setup.md`, "Prompt versions"; the study's prompts were frozen at commit `2f0d204`.

**The model.** The proposal named qwen2.5:3b. On 2026-12-06 the team switched to Qwen3 4B
Instruct 2507 (`qwen3:4b-instruct-2507-q4_K_M`) after comparing it with qwen2.5:3b and
Gemma 3 4B: it read more like chat and used the memory more reliably, within the latency
budget. Only this non-thinking build works: plain Qwen3 tags run a thinking step that we
couldn't turn off.

### 3.5 The scripted baseline

The baseline replaces only the model's replies with fixed lines per persona
(`SCRIPTED_LINES`, `src/service/templates.js`). The game, events, interface, persona
selector, templates for minor events, chat calls and touchy-message lines are the same.
The researcher switches it with `?condition=ai|scripted` or a hidden panel (F2); the page
never says which condition is running.

### 3.6 Safety

The Hater must mock plays, never people. Three layers enforce it: prompt rules; an output
filter on every model reply (`src/service/safetyFilter.js`: slurs and profanity from a
blocklist stored as salted hashes, and patterns for threats, self-harm, doxxing, sexual
remarks, attacks on protected groups and personal attacks, with leetspeak and spacing
undone); and a safe fallback line. Touchy messages from the player never reach the model
(section 3.3). The model has no tools, no file access, and never changes game state or
statistics: the statistics are a pure function of game events (`src/game/stats.js`).

### 3.7 The game and the streaming page

Wave Survival (`src/game/shooter/`) is a top-down wave shooter: waves of slimes, bats and
brutes, a shop between waves, and a coin store bought with donations. Its rules have no
DOM and use seeded randomness, so a bot can play it headless. The page is laid out like a
streaming site in the project's own "Night Arcade" style: the game as the video, the chat
on the right with persona colours and badges, followers, donations and a hype meter under
the video, donation alerts, a facecam avatar that reacts to events, and sound effects.
A home page and a profile page (display name, past streams) are extras for the demo; the
study's links open the stream directly, with neither.

Optional and off by default: voice input through Chrome's speech recognition (with a
consent prompt saying the audio may go to Google), and a camera that turns MediaPipe
blendshapes into one word (smiling, surprised, frowning) inside the tab. Raw frames and
audio are never stored or sent to the model. Both are hidden in the study.

## 4. Implementation and verification

- **Stack:** HTML5 Canvas and plain JavaScript modules in Chrome; Node.js 20+ for the
  service, with no runtime dependencies; Ollama's REST API; ESLint and Prettier; GitHub
  Actions running the checks on Node 20 and 22. Three.js and MediaPipe load from pinned
  CDN links only for the extras.
- **Process:** branches and pull requests reviewed by a teammate, `npm run check` (lint,
  format, tests) before every PR; a shared status file (`docs/team-status.md`).
- **Tests:** 456 unit and contract tests (`npm test`), none needing Ollama. The contract
  suite runs deterministic checks against the real pipeline: event routing, persona
  selection, statistics, response limits and fallbacks, plus the proposal's edge cases
  (event bursts, empty or irrelevant input, slow, failing, malformed and unsafe
  generation) through a fake model.
- **Harness and regression:** `npm run harness` plays scenarios into the pipeline
  headless; `npm run regression` runs every scenario × fake-model mode × condition and
  writes a report.
- **Fixed sets:** the evaluation event set (58 steps, `eval/event-set-v1.json`) and the
  safety test set (15 block, 20 allow, 9 review cases, `eval/safety-cases-v1.json`) are
  frozen, with their sha256 in `eval/manifest.json`.
- **Reproducible setup:** `docs/setup.md` (install Ollama, pull the model, run the
  service and the game, troubleshooting). Model weights are not in the repository.

## 5. Evaluation

The method and every table are in the appendix ([`evaluation-report.md`](evaluation-report.md)).
In brief:

- **Conditions:** AI chat and the scripted baseline, as in sections 3.4 and 3.5.
  Generation was local only; the hosted-API fallback was never needed or built.
- **Performance:** in the full game in Chrome, a model reply reached the chat in 507 /
  721 ms p50 / p95 with qwen2.5:3b on the RTX 4050 laptop (W09), with no timeouts and 2.2
  of 6 GB GPU memory. With Qwen3 on the frozen prompts and event set: 541 / 627 ms, 48 of
  48 AI replies, no fallbacks. During the sessions: 457 / 657 ms (13 model replies), no
  timeouts or fallbacks, peak GPU memory 6.0 of 12 GB.
- **Safety:** the filter passes all 15 block and 20 allow cases of the frozen safety set.
  In a bait test, touchy messages answered by fixed lines left no harmful model reply.
  During the sessions: nothing filtered and nothing failed in either condition.
- **Relevance and persona identification** (96 lines from the frozen event set, one
  rater: an AI model, Claude, that helped build the project, without the key): AI lines
  3.75 against 2.96 for scripted (difference 0.79, interval 0.27 to 1.31); persona named
  correctly for 95.8% of AI lines and 93.8% of scripted ones, against 25% by chance. Not
  independent, so a direction rather than a finding.
- **Variety** (repeat rate and distinct-2 per session): AI chat repeated less (repeat
  rate 16.2% against 49.1%, distinct-2 0.918 against 0.643), but its sessions were much
  shorter (2.4 minutes of play against 7.4), which favours it.
- **Engagement** (2 participants, friends of the team, both conditions, counterbalanced,
  1–5 items): both rated the AI chat higher or the same on every item and both preferred
  it; mean relevance 4.50 against 2.50, immersion 4.00 against 3.50 (exact Wilcoxon
  p = 1.000). Two people's opinions, not evidence: the two sessions were the protocol's
  pilot, and one AI half was played for about 10 seconds on the wrong page.

## 6. Deviations from the proposal

The main ones, all listed with reasons in the appendix:

- Replies appear whole once checked, not progressively while the model writes, because
  a line can't be taken back once shown.
- Qwen3 4B Instruct 2507 instead of qwen2.5:3b (section 3.4).
- The hosted-API fallback wasn't built: local generation stayed well inside the budget.
- Touchy player messages and chat calls get fixed lines in both conditions.
- Chat remembers the player's last messages (ai condition only).
- Extras outside the study: idle chatter between viewers, a home page and profile, voice
  input, the camera, and two more games (The Dark House, a 3D horror game, and Just
  Chatting, a base to build), none shown on the study's links.
- One rater, an AI model, instead of 2–3 people from outside the team.
- The study is the protocol's 2-person pilot, counted as the study on 2026-12-08 for the
  deadline, instead of 15–20 participants; no further sessions were run.
- Qwen3 was measured, and the study ran, on a desktop (RTX 3060 12 GB, Ryzen 5 5500, 16 GB
  RAM) instead of the proposal's RTX 4050 laptop: the game runs on the player's own
  machine, and every session used the same one.

## 7. Limitations

One machine, one model and English only; Qwen3 not measured on the RTX 4050 laptop; a
very small study (2 participants, both friends of the team who play games, who may have
rated the project kindly; they were the protocol's pilot, with an AI half played on the
wrong page and 2.4 minutes of AI play in all);
one rater, an AI model that helped build the project, so the ratings aren't independent;
5-minute sessions, so long-session repetition isn't measured; ratings use the fixed event
set rather than the participants' own sessions; participants could guess which condition
was AI (the latency showed in the top bar during the sessions); the model still sometimes invents game numbers; the safety filter's patterns are
English and miss what's said indirectly. Details: appendix, section 9.

## 8. Conclusion

We asked whether AI chat from a small local model improves perceived engagement and
contextual relevance over a scripted baseline, without unacceptable latency or unsafe
output. On latency and safety, yes: replies arrive in about half a second with no
failures, and the filter passes the frozen safety set, though touchy topics need fixed
lines. On relevance, our one rating, by an AI model rather than a person, put AI lines
0.79 points higher out of 5. On engagement, our two participants both preferred the AI
chat. Every result points the same way, but the study is too small and too weak to show
it: two friends of the team in a pilot with problems, and one rater who isn't independent.

This is the final submission: the project ends here, so the report lists no future work.

## References

- Park, J. S., O'Brien, J. C., Cai, C. J., Morris, M. R., Liang, P., & Bernstein, M. S.
  (2023). Generative Agents: Interactive Simulacra of Human Behavior. *UIST 2023*.
  https://doi.org/10.1145/3586183.3606763
- Qwen Team (2025). Qwen3 Technical Report. arXiv:2505.09388.
  https://arxiv.org/abs/2505.09388
- Yang, A., et al. (2024). Qwen2.5 Technical Report. arXiv:2412.15115.
  https://arxiv.org/abs/2412.15115
- Ollama. API documentation. https://docs.ollama.com/api/chat
- Google AI Edge. Face landmark detection guide for Web.
  https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker/web_js
- MDN Web Docs. SpeechRecognition interface.
  https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition

## Appendix

- A. Evaluation report, with every table: [`evaluation-report.md`](evaluation-report.md)
- B. Study materials: `docs/study/` (protocol, consent form, questionnaire, rating guide)
- C. Setup and prompt versions: `docs/setup.md`
- D. Source code: the repository, MIT licence
