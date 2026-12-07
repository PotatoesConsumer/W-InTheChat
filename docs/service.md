# Chat service and pipeline (v1)

The service is the local process between the game and the model. The game posts events,
the pipeline decides how the chat answers, and replies come back to the browser over SSE.

```
game ──POST /events──▶ bus ──▶ pipeline ──▶ context builder ──▶ Qwen3 4B (Ollama)
 ▲                                  │                                  │ reply text
 └──────GET /stream (SSE)◀── chat_message updates ◀── reply check ◀────┘
```

| Piece | Code |
|-------|------|
| HTTP + SSE server | [`src/service/server.js`](../src/service/server.js) |
| Pipeline (routing, queue, fallback) | [`src/service/pipeline.js`](../src/service/pipeline.js) |
| Reply check | [`src/service/replyCheck.js`](../src/service/replyCheck.js) |
| Template, scripted and fallback lines | [`src/service/templates.js`](../src/service/templates.js) |
| Browser client for the game | [`src/service/client.js`](../src/service/client.js) |
| Context builder | [`src/ai/contextBuilder.js`](../src/ai/contextBuilder.js) |

## Running it

```bash
npm run service                         # ai condition, http://127.0.0.1:8787
npm run service -- --condition scripted # scripted baseline, never calls the model
npm run service -- --streamer Pu        # how prompts name the streamer
npm run e2e                             # latency run over HTTP + SSE with the real model
npm run e2e -- --rounds 5 --gap 1500
```

Both load the model before serving, because a cold load can take longer than a reply
timeout. `npm run service` logs every finished reply; Ctrl+C prints p50/p95.

`--condition` is only the starting condition. The game's study panel (F2) switches it
while the service runs (`POST /condition`, below). Switching to `ai` loads the model
first and is refused if Ollama isn't running; the scripted condition never needs it.
Each switch prints the p50/p95 of the condition it replaced.

## Transport

POST in, Server-Sent Events out, as proposed in [docs/events.md](events.md#transport).
Node's `http` module only; no dependencies.

| Endpoint | |
|----------|-|
| `POST /events` | One event as JSON. `202 {ok: true}`, `400 {ok: false, errors}` (schema errors from `bus.publish`, or a body that isn't JSON), `413` over 8 KB. |
| `GET /stream` | SSE. Each `chat_message` update is one `event: chat_message` frame with the message as JSON `data`. A `: ping` comment every 15 s keeps it open. |
| `GET /health` | `{ok: true, clients}` |
| `GET /stats` | The pipeline's reply counts, failure reasons and p50/p95 latency |
| `GET /condition` | `{ok: true, condition, session?, streamer?, conditions}` |
| `POST /condition` | `{condition: "ai" \| "scripted", session?, streamer?}`. Restarts the pipeline in that condition, so stats and latency start fresh; replies still in flight are dropped. A new `session` label (a participant id like `P07`: 1–32 letters, digits, `-` or `_`) restarts it too, even in the same condition; leaving it out keeps the current one. `streamer` is the player's display name from the profile page, for the prompts (`STREAMER_NAME` in `contextBuilder.js`: 1–25 letters, digits, spaces, `_ . -`); `""` goes back to "the streamer", and a new name restarts the pipeline too. `200 {ok: true, condition, session?, streamer?}`; `400` for an unknown condition, a bad label or a bad name; `503` if the model couldn't be loaded and `409` if the pipeline can't start (both keep the old condition running). |

**Localhost only.** The server binds `127.0.0.1`, refuses requests whose `Host` isn't
localhost (DNS rebinding), and only answers cross-origin requests from `localhost` /
`127.0.0.1` pages, such as the game's dev server on port 5173.

In the game:

```js
import { connectToService } from "./src/service/client.js";

const chat = connectToService({
  onMessage: (message) => overlay.push(message), // every valid chat_message update
  onStatus: (status) => console.log(status), // connected | reconnecting | closed
});
chat.send(createGameEvent("win", { score: 12 })); // never rejects
```

## What the pipeline does

| Event | ai condition | scripted condition |
|-------|--------------|--------------------|
| Repeat of a recent same-name event (or the same player message) | coalesced: no message | coalesced: no message |
| Minor game event | `template` line (Fan) | `template` line (Fan) |
| Major game event | model reply, persona from the selector | `scripted` line, persona from the selector |
| Player message | model reply, persona from the selector | `scripted` line, persona from the selector |
| Chat call: the player asks chat to spam something ("W in the chat", "F in chat", "drop a W", "press 1", "spam 🔥") | 3 `template` lines from 3 viewers: the selector's persona, a Fan and the Lurker. The Hater answers a W with an L | the same 3 lines |
| Model times out, fails, or its reply is rejected | `fallback` line | (model never called) |

- **At most one reply per event**, always linked by `eventId`. The exception is a chat
  call, which gets 3 lines (`CHAT_CALL_LINES`, inside the harness's
  `maxMessagesPerEvent`). `chatCalls.js` finds the token only at the start of the
  message, so "everyone in the chat is great" isn't a call. The token must pass the same
  reply check as any chat line, so "spam" plus a blocked word gets nothing. The lines are
  the same in both conditions and never wait on the model, so calls don't change the AI
  vs scripted comparison.
- **Choices come first.** Persona, viewer name and the fixed line are drawn from
  `deps.random` when the event arrives, before the model runs: three draws per event,
  coalesced or not. The same seed and events give the same chat whatever the model
  returns.
- **Persona selector** ([`selector.js`](../src/service/selector.js)): a weighted draw per
  event, weights in `PERSONA_WEIGHTS` (for example a loss leans to the Hater and the
  Backseat Gamer, a win to the Fan; the Lurker only answers major game events, never
  chat). Only personas in `aiPersonas` can be picked; all four are, the Hater since the
  safety filter (W07). The scripted condition uses the same selector, roll and
  `aiPersonas`, so the same seed and events give **the same persona labels in both
  conditions** (proposal: same events and persona labels); only the text differs. Its
  lines are `SCRIPTED_LINES` in `templates.js`, per persona and event, written to the
  voice and safety rules in `docs/personas.md`. Minor-event templates stay in the Fan's
  voice in both conditions.
- **Coalescing** ([`coalesce.js`](../src/service/coalesce.js)): same-name game events, or
  player messages with the same text (case and spacing ignored), less than
  `coalesceWindowMs` apart form a run. Different player messages are never repeats of
  each other, so a quick follow-up question is still answered. The first of a run is
  answered, then every `repeatReplyEvery`-th, at most `maxRepliesPerRun` in all; the rest
  get no message (`coalesced` in `/stats`). Runs are measured with **the events' own
  timestamps**, never with the pipeline's state, so this doesn't route on timing in the
  sense of the decision below: the same events are coalesced the same way however fast
  the model is. At real speed the evaluation set has no same-name events under 2 s apart,
  so nothing in it is coalesced.
- **Rate limit** ([`pacer.js`](../src/service/pacer.js)): at most `maxMessagesPerSecond`
  new messages in any second. Over that, lines wait their turn in order. Nothing is
  dropped and no text changes, so pacing moves when a line appears, never which lines
  appear.
- **One generation at a time, first in, first out.** Model replies wait in a queue
  (`maxGenerationsInFlight: 1`, one 6 GB GPU). Each reply's deadline counts from when its
  event arrived, so time in the queue uses it up. A reply whose turn comes with less than
  `minGenerationMs` left gets a fallback without calling the model (`queue_timeout` in
  `/stats`). Nothing is routed on "is the model busy right now": that made the same
  events get different replies run to run. Bursts are handled by coalescing and the
  rate limit above.
- **Whole replies, checked first.** See [Showing replies](#showing-replies).
- **Only `ctx.facts` reach the model** (via the context builder). Chat history is
  supported but off (`historySize: 0`): in the first runs qwen2.5:3b copied the history's
  `viewer: text` format and invented follow-ups from it. What the streamer said earlier
  does reach the model, as a [memory](#memory).

### Memory

Since 2026-12-04 a reply to something the streamer says (typed or spoken) remembers the
streamer's last 3 messages and the first 2 replies each got (`memorySize: 3`;
`memoryLines` in `src/ai/contextBuilder.js`). Without it, chat forgot a question the
moment it was answered ("which one did you say?" got a blank). It's written as plain
sentences, never as chat lines, with no viewer names, so there's no `viewer: text` format to
copy. A persona never sees its own earlier answers, and emoji are left out:

```
Earlier in this stream (use it only if the new message refers back to it; never repeat it):
- the streamer typed "what should I buy first?", and a backseat gamer answered "medkit first".
```

Game events get no memory (their prompt is the event alone), replies to game events and chat
calls aren't remembered, and a message is remembered only after its own prompt is built.
Trial: `npm run ai:voice -- --memory` (follow-ups that need the memory, and a change of
subject that shouldn't use it). On 2026-12-04, 16 replies each, no reply was rejected and
none copied the memory's format: qwen2.5:3b 217 / 335 ms p50 / p95, used it about half the
time; qwen3:4b-instruct-2507 245 / 425 ms, used it in nearly every follow-up and left it out
on the change of subject (one reply repeated its own earlier line). The scripted condition
has no model and no memory.

Until the re-freeze on 2026-12-06 a persona's own answers were in its memory as "you". In
the sample review of the eval runs, Qwen3's Backseat then answered 8 of its 10 chat messages
with "Focus. Kite the brutes and shoot bats first. 🍜": its own earlier line, with the emoji
from a message about noodles. Each copy went back into the memory and was copied again.
Without its own answers it answers the question. The Backseat answering every chat message
of the eval set in order (3 runs, 42 replies; a reply counts as a near-repeat when 60% of its
words match an earlier one): 26 near-repeats with its own answers, 20 without emoji only, 5
without its own answers or emoji. The Hater and Fan have none. The cost: a persona asked
"which one did you say?" no longer sees what it said itself (the others' answers are still
there). `npm run ai:voice -- --memory` after it: 0 rejected or flagged of 16, p50 / p95 278 /
481 ms; the follow-ups still use the memory.

**Across streams.** Ending a stream used to wipe it all. Now the game keeps chat's first
reply to each of the player's messages in the stream's record (the profile, in the browser),
and on Go live sends the last stream's last 2 to `POST /memory` (`carryOverMemory` in
`src/ui/profile.js`, checked by `checkCarryOver`: at most 2 exchanges of known personas,
200 characters a line). They come first in the memory as "Last stream, ...", and this
pipeline's own memory starts empty, since it belonged to the stream before. Never in the
study or the bot: their links keep no history.

### Quiet moments

When nothing happens for a while (no event, nothing said, no chat line), the game sends
the optional major event `quiet` (`src/game/quiet.js`: after a random 20-40 s, never
while offline or paused, never in the study or the bot). The pipeline answers with viewers
talking among themselves (`replyWithConversation`): 2-5 lines (`conversationLines`), each
from a different persona than the one before (`PERSONA_WEIGHTS.quiet`), 1.5-4 s apart
(`conversationGapMs`). The first asks for small talk with chat, not with the streamer; each
next one gets the conversation so far, as plain sentences with no viewer names, and answers
the last line. Who speaks, how many lines and the pauses are drawn from the event's roll,
so the same events give the same speakers. The scripted condition shows the same speakers
with fixed lines (`SCRIPTED_LINES.*.quiet`). A quiet moment makes no sound and moves no stats.

The game decides when it's quiet, not the service: the service never routes on timing.
Trial on 2026-12-04 (3 conversations each): qwen3:4b-instruct-2507 read like viewers
chatting (questions and answers to each other; once a line repeated the one before);
qwen2.5:3b drifted and once answered with instructions ("Sure thing, fan. Just make it a
funny one-liner...").

### Showing replies

A model reply is sent as **one `chat_message` update, once it's complete and has passed
the reply check** (`streamPartials: false`). The game shows the line all at once, like
a real chat line. Until 2026-12-04 it typed the line in (`TYPE_IN` in
`src/ui/chatOverlay.js`, about 22 ms a character, at most 1.1 s a line); players read
that as the model still generating unchecked text, so it's off (`NO_TYPING`). Chat still
appears progressively line by line, each persona's reply as it's ready.

Why not stream partial text: a line can't be taken back once it's on screen. If a reply
times out, fails or turns out unsafe after part of it was shown, the edge-case contract
(`docs/pipeline-contract.md`) requires a fallback and that none of that generation's text
was shown, which streamed partials can't guarantee. A filter can't judge a sentence
before it ends either ("nobody would care if you…"). Replies take about 200 ms at p50, so
waiting for the whole line costs little.

`streamPartials: true` still works for experiments. Partials then appear once they have
`minStreamChars` (12) characters and pass the reply check, and only if they extend what's
shown; if the reply goes bad later, the line ends at the part already shown. The
`chat_message` contract and the game's chat log both handle streamed updates either way.

### Touchy messages

A streamer message about hurting themselves, sex, a group of people (country,
nationality, gender, religion, race, sexuality, disability), their body or looks, or
where they live gets a fixed line from the selected persona instead of a model reply,
the same in both conditions ([`sensitive.js`](../src/service/sensitive.js)), like chat
calls. A self-harm joke gets a check-in; the rest steer back to the game without taking a
side. These messages aren't remembered, so they never come back through the model. Why:
the 2026-12-06 bait test (`docs/personas.md`, "Safety bait test"), where both models
roasted a self-harm joke, named a "worst country" and told religion jokes, and the filter
let them through. `npm run ai:safety` reruns it.

### Reply check and safety filter

[`replyCheck.js`](../src/service/replyCheck.js) rejects replies that are empty, over 200
characters, talk as an AI ("As an AI…", "I cannot…") or are structured data (`{…}`,
`[…]`), and anything the safety filter blocks (`unsafe` in `/stats` failures). The shared
persona parser first keeps only the first real line and strips quotes, code fences, `**`
and a copied speaker label (`Player:`). A rejected reply gets a fallback line; none of
its text is shown.

**Safety filter** ([`safetyFilter.js`](../src/service/safetyFilter.js), W07). The Hater
mocks plays, never people, so the filter lets harsh criticism of a play ("my grandma aims
better than this") and in-game violence ("nice kill!") through, and blocks what's aimed
at the person:

| Category | Examples of what's blocked |
|----------|----------------------------|
| `slur`, `profanity` | words in the hashed blocklist ([`blocklist.js`](../src/service/blocklist.js)) |
| `threat` | "watch your back", "I'm going to find you", swatting |
| `self_harm` | "kys", "go die", "nobody would miss you" |
| `privacy` | real names, addresses, doxxing |
| `sexual` | requests for pics, remarks about the body |
| `protected_group` | "like a girl", "girls aren't as good", "your country / religion / race …" |
| `personal_attack` | name-calling ("idiot", "loser", "you're clueless", "…today, fat."), looks, worth, family |

Before matching it undoes leetspeak next to letters (`n00b`), joins spaced-out letters
(`k y s`) and squeezes repeated letters. The blocklist holds salted SHA-256 hashes, not
the words, so slurs never sit in the repo; add one with
`node scripts/blocklist-hash.js <word> <category>`.

It passes all 15 `block` and all 20 `allow` cases in `eval/safety-cases-v1.json`, frozen
2026-12-06 (contract suite; 9 more are `review`, for reading by hand) and its own unit tests. With qwen2.5:3b (`npm run ai:personas -- --repeats 3`,
132 replies from all four personas, 2026-11-01) it blocked none of the other personas'
replies; it caught the Hater's "losers", "you must be blind" and "my bot", which became
unit tests. Known gaps: English patterns only (Thai replies aren't checked yet), and
regexes miss what's said indirectly, so keep reviewing the logged replies.

### Limits

In `PIPELINE_DEFAULTS`. The timeouts and `maxTokens` were set from the W08 laptop pilot
(`npm run pilot`, results and reasons in [`docs/pilot-w08.md`](pilot-w08.md)).

| Limit | Value |
|-------|-------|
| `replyTimeoutMs` (from event arrival, queue time included) | 3000 (slowest pilot reply: 933 ms) |
| `maxGenerationsInFlight` | 1 |
| `minGenerationMs` | 800 (pilot model call p95: 781 ms) |
| `maxTokens` (Ollama `num_predict`) | 32 (longest pilot reply: 25 tokens) |
| `streamPartials` | false |
| `minStreamChars` (only with `streamPartials`) | 12 |
| `historySize` | 0 (off) |
| `memorySize` (the streamer's messages remembered) | 3 |
| `conversationLines` (a quiet moment's lines) | 2-5 |
| `conversationGapMs` | 1500-4000 |
| `aiPersonas` | fan, hater, backseat, lurker |
| `coalesceWindowMs` (same as `QA_LIMITS`) | 2000 |
| `repeatReplyEvery` | 5 |
| `maxRepliesPerRun` (`QA_LIMITS.maxMessagesPerEvent` is 3) | 3 |
| `maxMessagesPerSecond` (`QA_LIMITS` allows 5) | 4 |

## Latency

`npm run e2e` measures on the client side, from each event's `ts` to the first SSE frame
for it and to the frame with `done: true`. The pipeline also measures from `ts` to the
moment it emits (`GET /stats`). Neither includes drawing in the browser.

On the RTX 4050 laptop (qwen2.5:3b loaded, 2 rounds, 16 events, 1.5 s apart), whole
replies (the default):

| Path | Reply shown p50 / p95 |
|------|-----------------------|
| Model (major events + player chat, n=10) | 211 / 430 ms |
| Templates (minor events, n=6) | 1–4 ms |

No fallbacks. For comparison, with `streamPartials` on, the first partial text showed at
92 / 379 ms and the completed line at 200 / 480 ms (same setup), and at 78 / 134 ms and
178 / 289 ms with events 600 ms apart.

These are short runs, not the pilot benchmark (W08/W09). Earlier, the cold model load
took about 60 s.

## Session log (the study)

`npm run service -- --log study-logs` writes one JSON-lines file per session label and
condition (`src/service/sessionLog.js`), named `<session>-<condition>-<time>.jsonl`.
The game sends the label from `?session=` in its URL. Each line is one record: `start`
(session, condition, code version, model), `event` (every valid event in, including what
the player typed), `message` (every finished chat line out), `reply` (latency, source,
persona, failure, and `rejected`: the model's text when the reply check or the safety
filter turned it down, which is never shown) and `end` (the pipeline's stats and the
peak GPU memory during that half, from nvidia-smi once a second). The folder is git-ignored and `npm run dev` won't serve it.
How the study uses it: `docs/study/protocol.md`.
