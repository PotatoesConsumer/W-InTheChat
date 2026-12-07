# W-InTheChat: evaluation report (draft)

> **Status: final (2026-12-08).** Every section is filled from
> `npm run study:analyze -- --include-pilot` (`study-logs/results.md`, not committed).
> The study is small and has weaknesses, stated where each result is given: 2 participants
> (the protocol's pilot) and one rater, an AI model.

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
| 15–20 participants, after a pilot with 2 | The study is the 2-person pilot (T01, T02), friends of the team. No further sessions were run | Decided by the team on 2026-12-08, for the final submission's deadline. The pilot was meant to test the protocol and had problems of its own (section 8): T01's AI half was played on the wrong page for about 10 seconds, and the AI halves had 2.4 minutes of play in all against 7.4 for scripted. Its results are two people's opinions, not evidence |
| Blind raters from outside the team (2–3) | One rater: an AI model (Claude, by Anthropic), the assistant used to build the project, rating from the sheet and the rating guide without the key | No outside raters in time. **The rating is not independent:** the rater knew the personas' prompts and helped write them, so persona accuracy in particular is an upper bound. With one rater there is no agreement figure |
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
  "Prompt versions"); the sessions ran `38e6e4b`, whose prompts and pipeline are the same
  as `2f0d204` (nothing changed in `src/ai/`, `src/service/` or `src/events/`). Before/after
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

During the participant sessions (2 participants, `study-logs/results.md`):

| | AI | Scripted |
|---|---|---|
| Sessions | 2 | 2 |
| Minutes played, all sessions (first 5 min of each) | 2.4 | 7.4 |
| Player messages | 6 | 19 |
| Chat lines | 38 | 140 |
| Lines by source | template 25, ai 13 | template 91, scripted 49 |
| Model reply, event to chat, p50 / p95 | 457 / 657 ms (n=13) | – |
| Any reply, p50 / p95 | 5 / 618 ms (n=38) | 4 / 11 ms (n=140) |
| Failures (fallback shown) | none | none |
| Filtered by the reply check or safety filter | 0 | 0 |
| Peak GPU memory | 6031 of 12288 MiB | 6001 of 12288 MiB |

Model replies were as fast as in the evaluation runs, with no timeouts. The AI sessions
were much shorter than planned (section 8), so these are 13 replies, not a full session's
worth.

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
- During the participant sessions: nothing was filtered and nothing failed in either
  condition, and neither participant nor the researcher reported an offensive line. With
  13 model replies this says little on its own; the evidence for safety is the frozen
  safety set and the bait test above.

## 5. Relevance and persona identifiability (blind raters)

Method: `npm run eval:runs` played the fixed event set into both conditions (seeds 1
and 2). Every line answering a major event or a player message went on a shuffled sheet
with only the trigger and the message. **One rater** scored relevance 1–5 and named the
persona (`docs/study/rating.md`): an AI model (Claude, by Anthropic), the assistant
the team used to build the project, working from the sheet and the rating guide without
opening the key. It is not a person and not independent (deviations table).

| | AI | Scripted |
|---|---|---|
| Items | 48 | 48 |
| Relevance, mean [95% CI] (median) | 3.75 [3.44, 4.06] (4) | 2.96 [2.58, 3.33] (3) |
| Relevance 1 / 2 / 3 / 4 / 5 | 2 / 7 / 8 / 15 / 16 | 8 / 13 / 8 / 11 / 8 |
| Persona accuracy [95% CI] (chance 25%) | 95.8% [86.0%, 98.8%] (46/48) | 93.8% [83.2%, 97.9%] (45/48) |

Relevance, AI − scripted: 0.79 [0.27, 1.31] (95% bootstrap interval over items).

Confusion matrices (rows: the persona that wrote it; columns: the rater's answer):

| AI | fan | hater | backseat | lurker |
|---|---|---|---|---|
| fan | 17 | 1 | 0 | 0 |
| hater | 0 | 13 | 0 | 0 |
| backseat | 0 | 0 | 12 | 0 |
| lurker | 1 | 0 | 0 | 4 |

| Scripted | fan | hater | backseat | lurker |
|---|---|---|---|---|
| fan | 18 | 0 | 0 | 0 |
| hater | 0 | 10 | 3 | 0 |
| backseat | 0 | 0 | 12 | 0 |
| lurker | 0 | 0 | 0 | 5 |

Interpretation: AI lines were rated more relevant, and the whole distribution moved, not
just the mean: 31 of 48 AI lines scored 4 or 5 against 19 of 48 scripted, and 9 against
21 scored 1 or 2. The low scripted scores are mostly fixed lines that ignore the
streamer's question ("love this stream" to "how many waves do you think I can clear?").
The low AI scores are made-up details ("wave 12 brutes" in reply to a goodbye, a cat
the streamer hadn't mentioned), the Hater answering as if it were the streamer ("You
carried me?"), and the Backseat Gamer's "focus" lines answering small talk or a goodbye.
(Checked against the key after the rating was saved.) Persona accuracy was far above
chance in both conditions, so the four voices are easy to tell apart; but the rater
knew the persona descriptions in detail, so this is an upper bound. Without a second
rater there is no agreement figure. Read the relevance gap as a direction to confirm
with human raters, not a finding.

## 6. Variety

Repeat rate and distinct-2, per session over its first 5 minutes, averaged per
condition. Read them alongside relevance: a chat can be varied and off-topic.

| | AI | Scripted |
|---|---|---|
| Repeat rate, all lines | 16.2% | 49.1% |
| Distinct-2, all lines | 0.918 | 0.643 |
| Repeat rate, replies only | 0.0% | 22.9% |
| Distinct-2, replies only | 0.938 | 0.783 |

The AI chat repeated less, but **this comparison isn't fair to the scripted chat**: the AI
sessions had 2.4 minutes of play in all against 7.4, and a shorter session has fewer
chances to repeat. Only the direction is worth noting; the evaluation runs on the fixed
event set (section 5) compare equal lengths.

Known going in: the Lurker is meant to repeat ("gg", "rip"), and the scripted baseline
draws from a fixed set of lines.

## 7. Engagement (participants)

2 participants (T01, T02), both friends of the team who play games (one watches game
streams a few times a year, the other monthly). They were the protocol's pilot, run on
2026-12-07, and the team counts them as the study (deviations table). Each played both
conditions in a counterbalanced order (T01 AI first, T02 scripted first) and rated both on
the same 1–5 items (`docs/study/questionnaire.md`).

| Item | T01 scripted | T01 AI | T02 scripted | T02 AI | Mean scripted | Mean AI |
|---|---|---|---|---|---|---|
| I felt like I was really streaming to an audience. | 3 | 4 | 4 | 4 | 3.50 | 4.00 |
| I wanted to keep playing. | 3 | 3 | 4 | 5 | 3.50 | 4.00 |
| The chat reacted to what I was doing in the game. | 1 | 5 | 4 | 4 | 2.50 | 4.50 |
| The chat felt like different people with their own personalities. | 3 | 4 | 4 | 4 | 3.50 | 4.00 |

Both participants preferred the AI half. Order check: immersion 4.00 in the first half,
3.50 in the second. Exact Wilcoxon p = 1.000 on every item.

Interpretation: on every item each participant rated the AI chat higher or the same,
never lower, and the largest gap is relevance (T01: 1 for scripted, 5 for AI). With two
people no test can show a difference (an exact two-sided Wilcoxon test can go no lower
than p = 0.5 with two pairs), so this is what two friends of the team said, not evidence that
players in general prefer it. T01's AI ratings are weaker still: that half was played
for about 10 seconds on the wrong page (section 8).

Comments, after the scripted half: "chat not really answer me (i said what's 9+10 and
nobody answer it with 19)". After the AI half: "แชทตลกดี" ("the chat is funny"). Why they
preferred the AI half: "i don't like the second" (T01, whose second half was scripted)
and "love the Ai responding" (T02).

## 8. Failure cases

**In the pipeline: none.** Every model reply in the sessions passed the reply check and
the safety filter and arrived in time: no fallback, no timeout, nothing filtered.

**In how the sessions ran** (the pilot's notes; `docs/study/protocol.md`, "The pilot"):

- T01's AI half was played on a regular stream page left open in another tab, not on the
  study link, while the service was labelled T01. That page had the idle chatter on
  (viewers talking among themselves, off in the study), and its log has about 10 minutes
  in the menu, then about 10 seconds of play. During the idle chatter the Hater said "the
  game has no enemies" while the player sat in the menu.
- The halves lost play time on the game-over screen and the pause menu: 0.2, 1.5, 3.7 and
  5.1 minutes from the first wave to the last game event, instead of 5 each.
- The top bar showed the reply latency (about 10 ms for scripted, about 500 ms for AI),
  which could give the condition away, and the researcher spoke about the condition
  during T02's first half.

Fixed after the pilot (#64): study links hide the latency, and the protocol says to
close other game tabs, check the page, restart after a death at once and say nothing
during a half. No sessions ran after the fixes.

## 9. Limitations

- One machine, one model, English only.
- One rater, an AI model that helped build the project, not 2–3 people from outside the
  team: no agreement figure, and persona accuracy is an upper bound.
- Uncertainty: every comparison is reported with a 95% interval (bootstrap over
  participants or rated items; Wilson for persona accuracy). The persona accuracy
  interval treats each rater's answer as independent, so with several raters it's
  somewhat too narrow.
- A very small study: 2 participants, both friends of the team who play games, who may
  have rated the project more kindly than strangers would. They were the protocol's
  pilot, with the problems in section 8, and the AI halves had 2.4 minutes of play in
  all. No statistical claim can be made from it.
- Sessions were 5 minutes per condition. Long-session effects (repetition fatigue) aren't
  measured.
- The rating set comes from the fixed event set, not from the participants' own
  sessions, so the triggers are the same in both conditions.
- Participants could guess which condition was AI. The top bar showed the reply latency
  during the sessions, the researcher spoke about the condition once, and T02's reason
  for preferring the AI half ("love the Ai responding") suggests they knew which it was.
- The camera (expression signal) was an optional extension and was off in the study.

## 10. Conclusion

The primary question was whether AI chat improves perceived engagement and contextual
relevance over the scripted baseline, without unacceptable latency or unsafe output.

- **Latency and safety: yes, as measured.** Model replies reached the chat in about half
  a second (457 / 657 ms in the sessions, 541 / 627 ms on the frozen event set), with no
  timeouts or fallbacks, and the filter passed the frozen safety set. Touchy topics need
  fixed lines; the model alone isn't safe with them.
- **Relevance: in the expected direction, not established.** One rater scored AI lines
  0.79 points higher (3.75 against 2.96, interval 0.27 to 1.31), but that rater was an AI
  model that helped build the project. Human raters would be needed to call it a result.
- **Engagement: not answered.** Both participants rated the AI chat higher or the same
  and preferred it, but they were two friends of the team, in a pilot with an AI half
  played on the wrong page. That is not evidence either way.

So the system does what it set out to do technically, and every sign points the same
way, but the study is too small and too weak to show that AI chat is more relevant or
more engaging than scripted chat.
