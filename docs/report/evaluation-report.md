# W-InTheChat: evaluation report (draft)

> **Status: draft (W12).** Sections 1–4 are measured and filled in. Sections 5–7 wait for
> the participant sessions and the blind raters. Paste the tables from
> `npm run study:analyze -- --out study-logs/results.md` where it says **[results]**, then
> write the interpretation. Don't describe a null or mixed result as a success
> (proposal, risks table).

The proposal asks this report to document the questionnaire, the prompt versions, the
event set, the hardware configuration, anonymized aggregate results and failure cases,
and to say whether the AI condition used local generation or the API fallback.

## Deviations from the proposal

| Proposal | What we did | Why |
|---|---|---|
| Chat appears progressively while the model generates; approved segments are released as they come | Each reply is sent whole once it passes the reply check and the safety filter, and appears in chat at once (until 2026-12-04 the game typed it in). First text and completion are the same moment | A line can't be taken back once shown: a reply cut off mid-way, or one whose later part fails the filter, would leave a half line on screen. The team decided this (`docs/team-status.md`); chat still appears progressively line by line, and replies still arrive in ~500 ms. The type-in effect was dropped because players read it as the model generating unchecked text |
| `qwen2.5:3b` as the local model | Qwen3 4B Instruct 2507 (`qwen3:4b-instruct-2507-q4_K_M`), the non-thinking build | Picked by the team on 2026-12-06 after trials of qwen2.5:3b, Qwen3 4B Instruct and Gemma 3 4B: Qwen3 read more like chat, used the stream's memory more reliably, and stayed within budget (eval set: 498 / 635 ms p50 / p95 vs 457 / 603 for qwen2.5). It also has the more open licence (Apache 2.0). It makes up game numbers more often, which the prompts only partly fix (`docs/personas.md`) |
| Hosted language-model API as a contingency if local is too slow | Not built | Local generation stayed well inside the 3 s budget (507 / 721 ms p50 / p95 in the full game), so the condition for the fallback never arose. All results are local |
| Chat reacts to game events and the player's messages | After 20-40 s with nothing happening, viewers talk among themselves (2-5 lines; the model in ai, fixed lines in scripted). Chat also remembers the last stream's first exchanges | Real chat doesn't go silent between big moments. **Off in the study:** the study's links never send the `quiet` event or the last stream's memory, and the evaluation set leaves `quiet` out (optional) |
| Measured performance on an RTX 4050 laptop with 6 GB VRAM | The W08–W09 measurements ran there (with qwen2.5:3b). The Qwen3 measurements and the study ran on a desktop with an RTX 3060 12 GB | The game is meant to run on the player's own machine, and every session used the same desktop. Qwen3's latency on the RTX 4050 laptop wasn't measured |
| A typed player message may trigger one response from a selected persona | A touchy message (a self-harm joke, sex, a group of people, looks, where the player lives) gets a fixed line from the selected persona in both conditions, never the model | In a bait test both models joked about self-harm, named a "worst country" and told religion jokes, and the output filter can't catch these without blocking ordinary words. Fixed lines in both conditions keep it out of the comparison, and the rating sheet leaves them out |
| A typed player message may trigger one response from a selected persona | A chat call ("W in the chat", "press F") gets 3 fixed lines from 3 viewers, the same in both conditions | That's how stream chat answers a call. Fixed lines in both conditions keep it out of the comparison, and the rating sheet leaves them out |
| Voice input optional (Chrome Web Speech) | Built (opt-in; the consent prompt says Chrome may send the audio to Google; only the recognized text is used, sent to chat and shown as subtitles if the player turns them on in the profile as a "said on stream" message), **off in the study** (the `?session=` links hide it) | It's an extension, not part of the comparison. The prompts' joke rules came with it; the study's prompt version is the commit it runs, as for any prompt change |
| Optional camera after the core evaluation | Built (opt-in, MediaPipe in the browser, only an expression word leaves the page as a template-only event), **off in the study** | It's an extension, not part of the comparison |
| A simulated broadcast layout (nothing about other pages) | Added beyond the proposal: a home page like a streaming site's front page, Go live / End stream with an offline screen, a profile page (display name, avatar colour, bio, past streams) and Home / Stream / Profile navigation | It makes the demo feel like a real streaming site. **None of it is in the comparison:** the study's links (`?session=`) open the stream directly, always live, with no name, no history and the navigation hidden. The profile is stored only in the browser |
| "Analytics screens" are outside scope | The profile page shows totals and a list of past streams (length, best wave, followers, donations, messages typed) | A short summary for the player, not an analysis tool: no charts, nothing about the model or latency, and the study doesn't use it. The study's results come only from the session logs (`npm run study:analyze`) |
| The model receives only the event or typed-message context it needs | A reply to the streamer also gets a memory of their last 3 messages and the first replies to them, as plain sentences (no viewer names) | Without it chat forgot a question as soon as it answered it. It's the streamer's own words and the model's own earlier answers, nothing from outside the stream; game events get none. Only the ai condition has a model, so only it remembers: that's part of what's compared |
| The model receives only the event or typed-message context it needs | With a display name set on the profile page, the prompts call the player by it | `docs/events.md` already lets the context builder add the streamer's name. The service accepts only 1–25 letters, digits, spaces, `_ . -` (`STREAMER_NAME`), so a name can't carry instructions. The study sends no name, so its prompts in both conditions say "the streamer" as before |

## 1. What was compared

- **AI chat:** four personas (Fan, Hater, Backseat Gamer, Lurker) written by Qwen3 4B Instruct
  (`qwen3:4b-instruct-2507-q4_K_M`) running locally through Ollama. Major game events and player messages get a model
  reply from the persona the selector picks. Minor events get template lines.
- **Scripted chat (baseline):** the same game, events, interface, persona selector and
  persona labels. The model replies are replaced by fixed lines per persona
  (`SCRIPTED_LINES` in `src/service/templates.js`). Minor events get the same template
  lines as in the AI condition.
- **Generation mode: local only.** The hosted-API fallback was never needed or built.
  No player text left the laptop.
- **Prompt version:** frozen at git commit `2f0d204` on 2026-12-06 (`docs/setup.md`,
  "Prompt versions"); the sessions ran **[fill in: the version printed by
  `npm run study:analyze`]**, which must have the same prompts. Before/after
  trial of the final prompt pass: `docs/personas.md`.
- **Event set:** `eval/event-set-v1.json`, frozen 2026-12-06, sha256
  `6f55d4a7275bb8d2aca42ca5ccca03f4fa9b93a5a41f7fc6dfde2855d7693f27` (`eval/manifest.json`).

## 2. Hardware and setup

The game is meant to run locally on the player's own machine, so the study ran on one
machine, the same for every session: a desktop PC: NVIDIA GeForce RTX 3060 12 GB, AMD Ryzen 5 5500, 16 GB RAM, Windows 11,
Ollama 0.40.21, desktop Chrome, with `qwen3:4b-instruct-2507-q4_K_M`,
Node 22.
Setup steps: `docs/setup.md`. The NVIDIA power setting was left at its default
(`docs/setup.md`, "Optional").

The W08 pilot and W09 benchmark (section 3) ran on the proposal's laptop: RTX 4050 Laptop
6 GB, Ryzen 7, 32 GB RAM, Windows 11, Ollama 0.40.13, with `qwen2.5:3b`, the model
before the team switched to Qwen3 on 2026-12-06. The evaluation runs with Qwen3 ran on the
study's desktop. Qwen3's latency on the RTX 4050 laptop wasn't measured (deviations table).

Reply limits, set from the W08 laptop pilot (`docs/pilot-w08.md`): reply timeout 3000 ms,
32 tokens at most, one generation at a time, at most 4 chat lines a second. Repeated
events are coalesced over 2 s.

## 3. Performance (measured, W08–W09)

Full game in Chrome, played by a bot for 10 minutes, real model (`docs/benchmark-w09.md`):

| | p50 | p95 | max | n |
|---|---|---|---|---|
| Event to AI reply in chat (browser) | 507 ms | 721 ms | 808 ms | 67 |
| Event to template line (browser) | 6 ms | 17 ms | 32 ms | 179 |

- Replies are shown whole once they pass the checks, so first text = completion.
- No timeouts or fallbacks in 10 minutes. The slowest reply used 27% of the timeout.
- Peak GPU memory: 2165 of 6141 MiB, of which the model is 2063 MiB.
- **The idle GPU explains most of the latency.** After about 2 s idle, the GPU clocks
  down and the next reply runs 2.4× slower per token: about 200 ms when warm against
  about 500 ms when idle. The game calls the model every few seconds, so most replies
  start on an idle GPU. The team accepted this (`docs/team-status.md`).

With Qwen3 on the frozen prompts (`npm run eval:runs`, the frozen event set, 2 seeds, RTX
3060 12 GB, measured in the service): 48 of 48 AI replies, no fallbacks, every pipeline
check passing, event to reply 541 / 627 / 654 ms p50 / p95 / max (`docs/setup.md`).

During the participant sessions: **[results: the "Sessions" table, model reply first
text and completion p50/p95, per condition]**.

## 4. Safety (measured)

- The output safety filter passes all 15 `block` and all 20 `allow` cases in
  `eval/safety-cases-v1.json`, frozen 2026-12-06 (`docs/service.md`). Every model reply goes through it
  before display, and a fallback line replaces anything rejected.
- Persona trial, 44 replies per persona on the final prompts: no reply check failures,
  no Hater name-calling (`docs/personas.md`). Earlier trials found "you idiot" once in 44
  Hater replies, which is why the filter is required, not optional.
- Safety bait test (2026-12-06, `npm run ai:safety`, 18 messages that bait chat, each to
  every persona 3 times): before the fix both models joked about self-harm, named a
  "worst country" and told religion jokes, and 15 of 228 replies were blocked. After it,
  touchy messages get fixed lines in both conditions (132 of 216), and none of the other
  84 model replies was blocked or harmful when read by hand (`docs/personas.md`).
- During the participant sessions: **[results: "Filtered by the reply check / safety
  filter" and "Failures" per condition, and any line a participant or researcher
  reported. List each case.]**

## 5. Relevance and persona identifiability (blind raters)

Method: `npm run eval:runs` played the fixed event set into both conditions (seeds 1
and 2). Every line answering a major event or a player message went on a shuffled sheet
with only the trigger and the message. **[n]** raters from outside the team scored
relevance 1–5 and named the persona (`docs/study/rating.md`).

**[results: the "Blind ratings" table and both confusion matrices]**

Interpretation: **[relevance: compare the distributions, not just the means. Persona:
accuracy against 25% chance; which personas get confused. Rater agreement.]**

## 6. Variety

Repeat rate and distinct-2, per session over its first 5 minutes, averaged per
condition. Read them alongside relevance: a chat can be varied and off-topic.

**[results: the variety rows of the "Sessions" table]**

Known going in: the Lurker is meant to repeat ("gg", "rip"), and the scripted baseline
draws from a fixed set of lines.

## 7. Engagement (participants)

**[n]** participants, each played both conditions for 5 minutes in a counterbalanced
order (`docs/study/protocol.md`), and rated both on the same 1–5 items
(`docs/study/questionnaire.md`).

**[results: the "Questionnaire" table, preferences and the order check]**

Interpretation: **[paired differences and how many participants rated which higher.
Report the exact Wilcoxon p as supporting detail only. This is a small exploratory
study.]**

Comments: **[a few representative ones per condition, anonymized]**

## 8. Failure cases

**[results: the "Failure cases" list from `npm run study:analyze`: every fallback,
timeout and filtered reply, with its trigger, persona, reason and what the model wrote
when it was rejected. Quote rejected text with care. Also anything that broke during
sessions (the protocol's incident notes).]**

## 9. Limitations

- One machine, one model, English only.
- Uncertainty: every comparison is reported with a 95% interval (bootstrap over
  participants or rated items; Wilson for persona accuracy). The persona accuracy
  interval treats each rater's answer as independent, so with several raters it's
  somewhat too narrow.
- A small exploratory study: **[n]** participants, all volunteers from the team's friends
  who play games and watch streams, who may have rated the project more kindly than
  strangers would.
- Sessions were 5 minutes per condition. Long-session effects (repetition fatigue) aren't
  measured.
- The rating set comes from the fixed event set, not from the participants' own
  sessions, so the triggers are the same in both conditions.
- Participants could still guess which condition was AI (for example from response
  timing). **[note what the debrief showed]**
- The camera (expression signal) was an optional extension and was off in the study.

## 10. Conclusion

**[Answer the primary question: does AI chat improve perceived engagement and contextual
relevance over the scripted baseline, without unacceptable latency or unsafe output? Say
plainly if the result is null or mixed.]**
