# Team status and handoff

Last updated 2026-12-08, for `docs/study-results`: **the study is the 2-person pilot**
(T01, T02, friends of the team), counted as the study for the deadline; no participant
sessions will run. The 96-line rating sheet was rated by an AI model (Claude), with no
independent raters in time. Its results are in the report, with its problems stated plainly
(`docs/report/evaluation-report.md`, sections 7–8). Before that: `fix/study-hide-latency`: **the 2-person pilot ran on
2026-12-07** (`docs/study/protocol.md`, "The pilot"): AI replies 457 / 657 ms, no
failures. Its fixes: study links hide the top bar's reply latency (it gave the condition
away), and the protocol says to close other game tabs, restart after a death at once and
say nothing during a half. Next: the 15–20 participant sessions. Before that:
`docs/regression-2026-12-07`: the regression pass with the real
model on the study machine found no regressions (`docs/regression/2026-12-07.md`); the
logging service was checked with a test session. Before that: `docs/report-details`: the study machine is the desktop with
an RTX 3060 12 GB (Ryzen 5 5500, 16 GB RAM); participants are friends of the team who play
games; the report has no future work (the final submission ends the project); advisor
Dr. Jonathan Hoyin Chan. Before that: `docs/final-report`: **the final submission** (due 2026-12-15
16:30, each of us submits): the final report, the code, a declaration of our own
contributions, and a **recorded** final presentation, with the demo recorded inside it.
The full report draft is `docs/report/final-report.md` (results left for the study). The
study can run on any local machine with an NVIDIA GPU, the same one for every session,
with its spec written in the report. The safety numbers in the docs now match the frozen
set (15 block, 20 allow).
Before that: `docs/final-demo`: **no separate demo video.** No Month-1 clip and no
final demo video; the demo is part of the recorded presentation, prepared once when
everything else is done (`docs/report/defense.md`).
Before that: `fix/memory-own-replies` (stacked on `chore/study-prep`):
a persona's own answers and emoji are left out of its memory, because Qwen3's Backseat
repeated its last answer to nearly every chat message. **The prompts are re-frozen** at
`2f0d204`, and the eval runs and rating sheet are redone (`docs/service.md`, "Memory").
Before that: `docs/prompt-freeze`: the prompts were frozen at commit `4111786` with `qwen3:4b-instruct-2507-q4_K_M` (`docs/setup.md`, "Prompt
versions"). Don't change `src/ai/personas/`, the context builder or the fixed lines
before the sessions end. Next: the safety test set, sample review, the 2-person pilot,
and a run on the study laptop. Before that: `fix/safety-bait` (stacked on `feature/study-freeze`): touchy
streamer messages (self-harm jokes, sex, groups of people, looks, where they live) get
fixed lines in both conditions, never the model; every prompt shares a backup rule; a few
swears joined the blocklist; `npm run ai:safety` reruns the bait test (`docs/personas.md`).
**Prompts changed**: rerun `npm run eval:runs` before the study. Before that:
`feature/study-freeze`: the evaluation event set v1 is
**frozen** (sha256 in `eval/manifest.json`; a change is a v2), and study and bot links show
only Wave Survival on the hub (`STUDY_GAMES`), so participants never see the extras.
The team picked the model: **`qwen3:4b-instruct-2507-q4_K_M`** (Qwen3 4B Instruct
2507) replaces `qwen2.5:3b`; run `ollama pull qwen3:4b-instruct-2507-q4_K_M`. The camera's CDN,
the second game and the unanswered kills are decided (below). The prompts are not frozen
yet: a safety pass comes first ("Waiting on someone").
Before that: `feature/idle-chatter` (stacked on `feature/chat-memory`): after
20-40 s with nothing happening viewers talk among themselves for 2-5 lines (the optional
`quiet` event, off in the study and the bot), and chat remembers the last stream: Go live
sends its last 2 exchanges, saved in the browser, to `POST /memory`. Before that:
`feature/chat-memory` (chat remembers the streamer's last 3
messages and what it answered; trial with `npm run ai:voice -- --memory`. **Changes the
ai condition's prompts: rerun `npm run eval:runs` before the study.** The team should look
at it before the prompts freeze). Before that: #49 (model replies pop into chat whole instead of
being typed in letter by letter, which looked like the model generating unchecked text; the
report's deviations table says so),
#48 (the site's own look, "Night
Arcade": deep navy, a lime accent, Space Grotesk headings, replacing the Twitch purple;
picked from three directions on the design canvas
https://claude.ai/artifact/UFCi4aNVGcMf5ec8zBiiYA; layout and the study are unchanged),
#47 (Shapphanyu's The Dark House and Just Chatting, extras outside the
study; the study links still list them on the hub), `feature/subtitles-setting` (voice subtitles are off by
default, with an on/off switch in the profile's stream settings; #45 had removed them).
Before that: #44 (the donation alert is see-through), `feature/eval-set-shooter` (#36, Prin: the evaluation set
rewritten for the wave shooter, `QA_LIMITS` from the laptop pilot; still a draft, freeze
it before the study). Before that: #42 (chat in the shop: a `shop` scene and a Backseat
buying rule; fewer bat lines; no fixed line twice in a row, in both conditions.
**Prompts and templates changed**: rerun `npm run eval:runs` before the study), #41 (the optional voice input with subtitles, joke rules, the menu
scene), #40 (the stream
page opens offline, a LIVE pill, a chat summary per past stream), #39 (the home page, profile and Go live recorded as extras in the report),
#38 (Go live / End stream with an offline screen; a profile page
with a display name, avatar colour, bio and the past streams; Home / Stream / Profile
nav. The display name reaches the prompts through `POST /condition`. Study links
(`?session=`) stay live with no name, so the study is unchanged), #37 (the home page; the stream moved to
`stream.html`), #35 (the stream page restyled like Twitch), #34
(Twitch-style donation alerts), #33 (chat
calls: "W in the chat" gets viewers spamming W, the same in both conditions; modern
slang for the Fan and the Hater), #32 (the last gaps against the proposal:
rejected replies and peak GPU memory in the session logs, failure cases and 95%
intervals, the deviations in the report draft), #31 (regression report), #30 (W12: `docs/setup.md`, the report draft and
defense checklist), #29 (W10 prompt pass, idle-GPU decision), #28 (variety metrics,
rating sheet, `npm run study:analyze`), #27 (the study kit, `docs/study/`),
#26 (Shapphanyu's W09–W12 overlay polish, study panel fix, sound and effects, optional
camera, draft demo clip), #13 (team status), #14 (Month-1 demo), #15 (persona prompts), #17 (persona
selector, coalescing, rate limit), #18 (W08 regression pass and Month-2 demo guide), #19
(safety filter, the Hater live, player-chat coalescing fix), #20 (scripted baseline
switch), #21/#22 (wave shooter, game hub, coin store), #23 (W08 laptop pilot, limits),
#24 (W09 full pipeline benchmark, `docs/benchmark-w09.md`) and #25 (status) merged.
Merged branches are deleted, `tawan` included.

Written for the three of us **and for the AI assistants we work with**. AI assistant:
read this before starting a task, then check it against the code and `git log`. If
something here no longer matches the code, trust the code and say so.

## Where things stand

- `master` has the event contract, harness, evaluation set, deterministic and edge-case
  checks (Prin, #3–#8, #10), and the context builder (Sittipon, #9).
- The real chat pipeline and the local service are merged (#11): events in over HTTP,
  replies out over SSE, using `qwen2.5:3b`. End to end without the browser (`npm run e2e`),
  model replies reach the client in 211 / 430 ms at p50 / p95 on the RTX 4050.
- The game loop, input and chat overlay are merged (#12, Shapphanyu's work from `tawan`).
- **The game talks to the service** (#14): `npm run service` + `npm run dev`
  is the Month-1 demo. Whole replies are typed in; the top bar has followers, donations,
  the hype meter and the reply p50/p95; a facecam avatar reacts to events. Keys 1–5 send
  the major events. `devChatFeed.js` is gone. Run guide, clip shot list and bug bash:
  `docs/demo-m1.md`.
- **All four personas have prompts** (#15): Hater, Backseat Gamer and Lurker join the
  Fan, with voice and safety rules in `docs/personas.md` and a trial,
  `npm run ai:personas`. The selector picks one per event (#17). **The Hater is live**
  since the output safety filter (W07): every reply is filtered before display, and a
  fallback replaces anything blocked (`docs/service.md`, "Reply check and safety filter").
- **The game opens on a game hub**, since we plan more than one mini-game
  (#21, merged through #22). The first is **Wave Survival**, a top-down wave shooter
  (Shapphanyu's pick): waves that get harder, a shop between waves, and a coin store
  where donations buy coin packs. It sends the catalog events itself; the old names
  are kept with phrases that describe the shooter, plus one new event,
  `coin_purchase` (`docs/events.md`).

## Week by week

The plan is 12 weeks in three segments of four, with one task per person each week. It's
the "W-InTheChat Rundown" (https://claude.ai/artifact/CAzFSbKuLLS5tV6Y2on9sK, ask Sittipon
for access); the state below is checked against the code and PRs, not just the Rundown's
ticks. Lanes are a suggested split, so swap tasks if that suits you better.

✅ done · 🟡 started or in a PR · ⬜ not started

**SEG 01, Core Engine (W01–W04).** Milestone M1: the Fan reacts live to gameplay, with
p50/p95 measured on the RTX 4050.

| Week | Sittipon (backend / AI) | Shapphanyu (frontend / game) | Prin (multimodal / QA) |
|------|-------------------------|------------------------------|------------------------|
| W01 | ✅ Ollama client wrapper (#1, #2) | ✅ Canvas loop and input (#12) | ✅ Repo scaffold, lint/format, CI, branch rules (#5) |
| W02 | ✅ Context builder (#9) | ✅ Streamer avatar, followers / donations / hype model (#14) | ✅ Event schema and bus contract (#3, #4) |
| W03 | ✅ Fan persona prompt and parser (first commit) | ✅ Chat overlay (#12) | ✅ Mock-event harness (#6) |
| W04 | ✅ Pipeline end to end, p50/p95 logged (#11, #14) | ✅ Hype meter, follower and donation counters (#14) | ✅ Bug bash done (#14); the Month-1 clip was dropped: no separate demo video, the demo is in the recorded presentation (2026-12-07) |

**SEG 02, Four Personas & Baseline (W05–W08).** Milestone M2: four personas live behind
the safety filter, the mini-game playable start to finish, and the scripted baseline
switch running on the same events.

| Week | Sittipon (backend / AI) | Shapphanyu (frontend / game) | Prin (multimodal / QA) |
|------|-------------------------|------------------------------|------------------------|
| W05 | ✅ Hater, Backseat Gamer, Lurker prompts with voice and safety rules (#15) | ✅ Typed player chat into the pipeline (#14) | ✅ Fixed evaluation event set (#7) |
| W06 | ✅ Persona selector, coalescing, rate limit (#17); minor events to templates (#11) | ✅ Replies typed in whole, once checked (#14) | ✅ Deterministic checks (#8) |
| W07 | ✅ Output safety filter, the Hater live (#19); fallbacks (#11) | ✅ Scripted baseline switch: study panel (F2) and `?condition=`, `POST /condition`, scripted lines per persona (#20) | ✅ Edge-case checks and safety test set (#10) |
| W08 | ✅ Laptop pilot: `npm run pilot`, limits set from it (#23, `docs/pilot-w08.md`) | ✅ Wave shooter wired to AI reactions and the 3 stats (#21, #22) | ✅ Month-2 demo prep, full regression pass (#18): `npm run regression`, `docs/demo-m2.md` |

**SEG 03, Study & Report (W09–W12).** Milestone M3: a locally runnable prototype, AI vs
scripted chat compared with real participants, p50/p95 reported, report ready to defend.
Sittipon's W09 benchmark (#24) and Shapphanyu's W09 polish (#26) are done. Shapphanyu has
started W10–W12, and the study materials are ready (`docs/study/`), so the pilot session
can run. **From here, most tasks need people**: the pilot, 15–20 participants, blind
raters, a real face for the camera thresholds, and the presentation.

| Week | Sittipon (backend / AI) | Shapphanyu (frontend / game) | Prin (multimodal / QA) |
|------|-------------------------|------------------------------|------------------------|
| W09 | ✅ Full pipeline benchmark in Chrome: AI reply 507 / 721 ms p50 / p95, GPU 2.2 of 6 GB; the idle GPU explains the slower replies (#24, `docs/benchmark-w09.md`) | ✅ Overlay polish (#26): **the study panel showed at startup** (fixed, see below), coin store layout, Lurker lines dimmed | ✅ Study materials done (#27): protocol, consent, questionnaire, `npm run study:order`, session log (`--log`). Shapphanyu ran a 3-person pilot of the game (#43); the 2-person dry run of the full protocol ran on 2026-12-07 (`docs/study/protocol.md`, "The pilot") |
| W10 | ✅ Prompt pass for the wave shooter from the bot pilot and #18's samples (#29, `docs/personas.md`): copied examples, loss-as-win, he/she and long Backseat lines all 0 of 44; local stays (no hosted API). Idle GPU: accept ~500 ms | ✅ Sound and reaction effects (#26); fixes from Shapphanyu's 3-person pilot: AI replies stopping (model unloaded), facecam blocking the player, a shot sound (#43, see below) | ⬜ Participant sessions, about 15–20 people, both conditions |
| W11 | 🟡 Variety metrics (repeat rate, distinct-2), latency and failure analysis built (#28, `npm run study:analyze`); **the numbers come after the participant sessions** | 🟡 Optional camera done (#26): opt-in MediaPipe expression signal, tested with Chrome's fake camera; thresholds to tune on a real face | 🟡 Blind rating sheet, rater guide and analysis built (`npm run eval:runs`, `study:rating-sheet`, `study:analyze`); **needs 2–3 raters from outside the team** |
| W12 | ✅ Setup docs: Ollama install, model pull, prompt versions, troubleshooting (`docs/setup.md`, #30) | ✅ Draft clip and shot list (`docs/demo-final.md`); no separate video: the demo is in the recorded presentation (2026-12-07) | 🟡 Report drafted with the measured parts filled (`docs/report/evaluation-report.md`) and a defense checklist (`docs/report/defense.md`); **results after the sessions, rehearsal with the team** |

So far: 30 done, 5 started (Prin's W09 protocol dry run, W11 rating and
W12 report, Shapphanyu's W11, Sittipon's W11 analysis), 1 not started (Prin's W10
participant sessions). **Everything left needs people**: the protocol dry run and the sessions, the raters, a
real face for the camera, the results in the report, and the presentation.
SEG 02 is complete; SEG 03 has started. `npm test` has no TODO
tests left.

## Decisions already made

Don't change these without talking to the team first. The reasons are in the linked docs.

| Decision | Why | Details |
|----------|-----|---------|
| One rater for the blind rating: an AI model (Claude), without the key, decided 2026-12-08 | No outside raters in time. The report says it isn't independent: relevance is a direction, persona accuracy an upper bound | `docs/report/evaluation-report.md`, section 5 |
| The study is the 2-person pilot (T01, T02), decided 2026-12-08; no further sessions | The final submission's deadline. The report says it's the pilot, with its problems, and makes no statistical claim | `docs/report/evaluation-report.md`, sections 7–9 |
| The model is `qwen3:4b-instruct-2507-q4_K_M` (Qwen3 4B Instruct 2507), decided 2026-12-06 | The non-thinking build has no thinking step (why Qwen3 was ruled out before); ~500 ms replies; reads more like chat and uses the memory better than `qwen2.5:3b`. It makes up numbers more often (9 of 48 eval-set replies vs 1) | `CLAUDE.md`, `docs/personas.md` |
| The optional camera may load MediaPipe from a CDN (pinned), and stays off in the study | It's free (Apache 2.0) and loads only when the player turns the camera on | `docs/team-status.md`, W11 |
| A second game: The Dark House and Just Chatting (#47), extras outside the study; study links show only Wave Survival | 2 of 3 W10 pilot players asked for one; the study measures one game | `docs/team-status.md`, #47 |
| Touchy streamer messages (self-harm jokes, sex, groups of people, looks, where they live) get **fixed lines in both conditions**, never the model | Both models said harmful things the filter can't catch without blocking ordinary words; fixed lines keep it out of the comparison, like chat calls | `docs/service.md`, "Touchy messages" |
| **No separate demo video**: no Month-1 clip and no final demo video. The demo is part of the recorded final presentation (the course asks for a recorded presentation), prepared once when everything else is done | The proposal asks for "a short demonstration", which the demo in the presentation is; a separate video would be extra work to redo after every fix | `docs/report/defense.md` |
| **The study runs on any local machine** with an NVIDIA GPU, the same one for every session; its spec goes in the report | The game is meant to run locally on the player's own machine. The proposal's RTX 4050 laptop is where W08–W09 were measured (with qwen2.5:3b); a different study machine is a deviation the report states | `docs/report/evaluation-report.md`, section 2 |
| Half the kills going without a chat line is fine for the study | Coalescing and the rate limit keep chat readable; both conditions get the same events | `docs/pilot-w08.md`, finding 1 |
| The service sends each model reply **whole, once checked** (`streamPartials: false`); it appears at once (the type-in effect is off since 2026-12-04: it looked like unchecked text being generated) | A line can't be taken back once shown, so streamed partials can't guarantee failed or unsafe text never appears | `docs/service.md`, "Showing replies" |
| Model replies run **one at a time** from a first-in, first-out queue, with deadlines counted from event arrival | One 6 GB GPU; and routing on "is the model busy" made the same events get different chat | `docs/service.md` |
| No routing decision may depend on timing | The same seed and events must give the same chat (`same-choices`) | `docs/pipeline-contract.md` |
| Chat history is not sent to the model (`historySize: 0`); a reply to the streamer gets a short memory of their last 3 messages and the replies, as plain sentences (`memorySize: 3`, 2026-12-04) | The model copied the history's `viewer: text` format and invented follow-ups. Without any memory chat forgot what it had just said; sentences with no viewer names gave nothing to copy in the trial | `docs/service.md`, "Memory" |
| Idle GPU: accept ~500 ms p50 / ~720 ms p95 in the game (W10) | Well inside the 3 s timeout; keeping the GPU warm would queue with real replies, and a required driver setting is one more thing to get wrong on a study laptop. The NVIDIA "prefer maximum performance" setting stays an optional step in the setup docs | `docs/benchmark-w09.md` |
| Template lines for minor events stay the Fan's (#18 finding 3) | They're the same in both conditions, so they don't change the comparison, and the rating sheet leaves them out | `docs/evaluation.md` |
| Chat calls ("W in the chat") get 3 fixed lines in both conditions, not a model reply | Real chat spams the token, which one persona reply can't do; fixed lines keep the comparison fair and never wait on the model | `docs/service.md` |
| Voice input (optional in the proposal) is added, off in the study (2026-11-12; it was left out until then) | The player asked for it. Chrome's Web Speech may send the audio to Google, so it's off until the player agrees to a prompt that says so; only text is used, never audio. The study's links hide it, so the comparison is unchanged | `docs/report/evaluation-report.md`, "Deviations" |
| Prompts are frozen once the participant sessions start | Results must name one prompt version (the git commit); a change mid-study splits the data | `docs/study/protocol.md` |

## Shapphanyu (frontend / game): what's next

0. **A second game, The Dark House (`feature/horror-game`), an extra outside the
   study** (2 of 3 W10 pilot players asked for more games). 3D first person: find 3 keys
   by flashlight in a dark house, then leave through the door before the monster catches
   you (`src/game/horror/`). The flashlight is the only light; the monster is a
   low-poly figure built from plain shapes, no model file. It draws at 960 x 540 off
   screen whatever the screen size. On the dev PC (RTX 5060) the GPU sat at 2-4 % with
   the house on screen and AI replies took 161-371 ms; **not measured on the RTX 4050
   laptop yet** (`npm run benchmark` only drives the shooter).
   - Its 5 events (`horror_start`, `key_found`, `monster_near`, `escaped`, `caught`)
     are **minor and `optional`**: chat answers with fixed lines, the evaluation set
     leaves them out, and no prompt changed. Typed chat still goes to the model, whose
     prompts describe only the shooter, so a persona can mention waves. Teaching the
     prompts which game is on is Sittipon's call, after the study.
   - **Team calls:** Three.js from a CDN is a second exception to "no runtime
     dependencies" (pinned 0.160.0, loaded only when the game opens, needs the internet
     the first time). Keep it out of the study: participants play Wave Survival only.
   - **Just Chatting, the base (`feature/just-chatting`)**, a third game that ties the
     other two together (`src/game/base/`, `src/game/progress.js`). Wave Survival kills
     drop wood (slimes, bats) and rock (brutes); escaping The Dark House pays dark matter
     (1 / 3 / 5 by Haunted House level). You start outside, in a yard the camera
     follows: fix the Haunted House (1 dark matter) to raise its level and buy horror
     items, fix the Training Board (5 wood + 5 rock) for shooter boosts (Power shot +1 a
     level becomes +2, then +3), and the Store button (top left) sells materials for donations (dearer
     than coins, because they stay). Inside your house: a workbench in the top-right
     corner crafts chairs, tables and wardrobes into the bag (button top right); place
     them on the grid, right-click to move or pack them. A wardrobe makes clothes (looks
     only, worn in Wave Survival). With the badge the ghost lives in the house: pet it or
     talk to it for its upgrades (damage, flying speed, hit speed; dark matter only).
     In Wave Survival the ghost flies to an enemy and hurts it: 0.4 a hit at level 0, so
     5 hits for a slime. Haunted House levels: 2 is 5 keys in a bigger house with a
     monster as fast as your walk, 3 is 8 keys, bigger again, a faster monster and less
     stamina; the Haunted House menu picks which unlocked level you play. Horror items are bought once and kept; you carry one into a run: the sonar
     is always on, energy (5 s) and the freeze gun (10 s) then cool down (20 s / 40 s).
     The monster's footsteps play louder when it's near, from its side. Donations can now
     come on a key, an escape and (rarely) petting the ghost. New minor, optional events:
     `crafted`, `material_purchase` (spends donations like `coin_purchase`), `ghost_pet`.
     **None of it reaches the study or the bot**: `perks.shooter()` is null there and
     drops are off, so the shooter makes the same random draws and events as before.
     Prices are a first guess; tune them after playing.
   - **Badges** carry a reward from one game to another. Escaping the house earns the
     **Ghost Friend** (`BADGES` in `src/ui/profile.js`, saved in this browser, listed on
     the profile page): from the next Wave Survival run, a ghost helps the player
     (it flies to an enemy and hurts it; levels in the base). Games get it as `perks.ghost()`, asked when a run starts. **Never
     in the study or the benchmark** (`?session=`, `?bot=`): no badge is earned there and
     the ghost stays off, so every participant plays the same shooter.

0. **W09–W12, merged (#26):**
   - **Bug, important for the study: the study panel (AI chat / Scripted chat) was visible
     at startup** since #20. `.study-panel { display: flex }` beat the `hidden`
     attribute, so participants could see their condition. Fixed with a global
     `[hidden] { display: none !important }` in `overlay.css`, and a test guards it.
     **Prin: check this before the pilot session**; any session run on `master` before
     this merge showed the panel.
   - Reaction effects (`src/game/effects.js`): "WAVE CLEARED!" / "CLOSE CALL!" /
     "NEW BEST!" / "N KILL STREAK!" banners, a screen shake on a hit, and a donation
     alert. **Since `feature/donation-alerts` (Sittipon) the alert is Twitch-style:**
     one at a time at the top centre of the game, with the donor, the amount and their
     message; $5+ and $20+ get a bigger, longer alert in another colour, $20+ adds
     confetti, and the chime plays when the alert appears, not when it's queued.
     `witc.testAlert(amount)` shows one for a demo. Sound (`src/game/sound.js`): Web Audio blips per event and a
     donation chime, no audio files; M or the top-bar button mutes. Both react to bus
     events, so the same events give the same effects in both conditions.
   - Coin store: the pack price buttons overlapped "Back to the shop"; fixed. Lurker
     lines are dimmer than the rest of chat (per-persona styling).
   - W12: a 75 s draft clip and the shot list for the real video (`docs/demo-final.md`).
     **Warm the model before recording: the first load took 84 s.**
   - **W11, the optional camera:** a "camera off" button in the top bar asks for
     consent, then MediaPipe Face Landmarker reads the webcam in the tab (CPU, so the
     model keeps the GPU) and turns blendshapes into one word: smiling, surprised or
     frowning (`src/game/expression.js`, `camera.js`). The facecam copies it, and at
     most every 8 s it goes to chat as a new **minor** catalog event, `expression`.
     Minor on purpose: chat answers with fixed lines, so the model (and the Hater)
     never comments on the streamer's real face. The facecam shows the live camera
     on this screen only; frames are never saved or sent. If the camera drops (Iriun),
     the button says so; it's off on every page load. **Team calls:** MediaPipe loads from a CDN
     (pinned 0.10.14, about 6 MB, only when turned on), an exception to "no runtime
     dependencies"; and it's marked `optional`, so the evaluation set leaves it out:
     keep it off in the study. Thresholds are a first guess: tune `EXPRESSION_RULES`
     with `witc.camera()` on a real face.
   - **W10, pilot with 3 classmates** (Shapphanyu ran it; Prin's pilot hasn't happened).
     What they said and what changed:
     - "The AI answers slowly or never answers" (2 of 3). The service log showed why:
       after a few fast replies, every model reply timed out at 3 s and got a fallback.
       Ollama unloads an idle model after 5 minutes by default; a cold load (about 7 s)
       is longer than `replyTimeoutMs`, and each timeout cancels the load, so the model
       never came back. **Fix:** the service asks Ollama to keep the model loaded
       (`keep_alive: -1`, `OllamaClient({keepAlive})`); `ollama ps` now says "Forever".
       It stays in GPU memory (2.2 GB) after the service stops, until Ollama quits.
       **This affects every earlier run with a pause over 5 minutes, the study
       included:** run on this branch or later.
     - "The character can't go under the facecam" (1 of 3): it was a solid wall. Now
       the player can go under it, and it fades while the player or an enemy is behind
       it.
     - "Should have more sound" (1 of 3): every event already had one, so firing got a
       short, quiet shot sound.
     - "Should have more games" (2 of 3): not done; a team call (the hub draws one
       tile per game in `games.js`). Nobody missed a donation or the hype meter, and nothing was too
       loud or too fast.

1. **Your W01–W04 is done** (#12, plus #14, which Sittipon wrote with the team's OK; it's
   your area, so read through it). Start new work from `master` on a `feature/...`
   branch. `tawan` was fully merged and has been deleted, with your OK. What's in #14:
   - `src/game/stats.js`: followers / donations / hype as a pure reducer, registered in
     `statsModels`, so `stats-valid` and `same-stats` run. The numbers are a first pass;
     tune `STAT_RULES` once the mini-game is chosen.
   - `src/ui/statsHud.js`: counters with "+N" pop-ups and the hype meter, in the top bar.
   - `src/game/streamer.js`: the facecam avatar, mood from events.
   - `src/ui/chatOverlay.js`: whole replies are typed in (`typeInDelay`); streamed
     updates still work.
   - `src/game/main.js`: events go to the stats and to the service; keys 1–5 are dev
     shortcuts for the major events.
2. **The mini-game (W08), merged (#21, #22)**: a top-down wave shooter in
   `src/game/shooter/`. Keys 1–5 and the box scene are gone.
   - Each wave has more enemies, spawning faster, with more HP and speed; bats from
     wave 3, brutes from wave 5 (`waves.js`).
   - The shop between waves (`shop.js`): six items for coins. Enemies drop coins. The
     coin store sells coin packs for donations like a mobile currency store ($10 = 25
     up to $100 = 330, bigger packs give a bonus). **Donations are now a balance:**
     a purchase sends `coin_purchase {pack, dollars, coins}` and `stats.js` takes the
     dollars off (never below 0).
   - **Game hub and pause menu** (`hub.js`, `hubView.js`, `games.js`): the stream
     opens on the hub; Esc or P pauses (resume, restart run, quit to hub), and so
     does leaving the window. `hub.js` documents the module interface a new game
     implements; `shooter/index.js` is the example.
   - Events (`game.js`): a cleared wave is `close_call` on low HP (40% of max or less),
     else `new_best` when a run first passes an earlier run's best wave, else `win`;
     `streak` every 10 kills without a hit; `loss` on death; `item_pickup` for a
     purchase; `round_start` per wave.
   - **Everyone: the catalog phrases changed** to describe waves (`src/events/schema.js`),
     so prompts now say "cleared a wave" instead of "won the round". Sittipon: the
     persona trial's `lossAsWin` check now keys on the event name. Prin: the
     evaluation set is still a draft; its `data` (score, round) could use the
     shooter's fields (wave, hp, maxHp) before it's frozen. I added one
     `coin_purchase` step to it (at 42 s), since the set must cover every event.
   - **Donations are rarer and smaller** (`src/game/donations.js`): a big moment brings
     one by chance (15–50%, by hype; none below 30), mostly $1–9, $20+ about 1 in 50,
     each with a donor name and a fixed message shown in chat. Drawn from a random
     seeded with the event id, so `same-stats` still holds. Not sent to the chat
     service yet, so the AI doesn't react to donations.
   - The rest of `STAT_RULES` is untouched; tune it after playing (every kill adds 4 hype).
3. **Scripted baseline switch (W07), #20 from `feature/baseline-switch`:**
   - The game: **F2** opens a study panel (hidden from participants) with AI chat /
     Scripted chat. Picking one reloads with `?condition=...`, so stats and chat start
     fresh; the game sets that condition on the service before the round starts.
   - The service: `GET`/`POST /condition` restarts the pipeline in the other
     condition (`src/service/server.js`); switching to ai loads the model first.
   - The scripted baseline now uses **the same persona selector** as the ai condition,
     with per-persona lines (`SCRIPTED_LINES` in `src/service/templates.js`). Before,
     every scripted line was the Fan's, so the two conditions didn't show the same
     persona labels. **Sittipon: please review the `pipeline.js` / `server.js` part.**

## Prin (multimodal / QA): what changed in your area

These changes are on `master` (merged in #11):

1. **`same-choices` compares replies in event order** (`choices()` in
   `src/harness/checks.js`). When replies to different events overlap, the order they
   finish in depends on timers; on Windows that failed about 3 runs in 10 with identical
   chat. Now 10/10 locally. Unit test added in `test/harness/checks.test.js`.
2. **Edge cases can be `pending`** in `test/contracts/edgeCases.contract.test.js`. Each
   edge case has an `id`; a registered pipeline can list
   `pending: { <id>: "reason" }`, and those show as TODO with the reason. Unknown ids fail
   a test, so typos are caught.
3. **The service pipeline is registered** in `test/contracts/implementations.js`, and
   now nothing is `pending`: `burst` passes since W06 and `unsafe` since the safety
   filter, which is also registered in `filters` (13/13 block, 16/16 allow then; the frozen
   set has 15 and 20). Your
   regression pass (#18) should show those as passing, not ⏸ known.

The Month-1 demo clip (W04) is dropped, and so is a separate final video: the demo is part
of the recorded final presentation (`docs/report/defense.md`). `docs/demo-m1.md` keeps the first
bug bash (fixed bugs and known issues).

**W08 is done (#18).** Run `npm run regression` (add `-- --model` with Ollama running)
before every demo and after big merges; reports go in `docs/regression/`.

**W09 study materials are ready** (#27, written by Sittipon with your
lane's tasks; read them before the pilot): `docs/study/protocol.md` is the session
script, with `consent.md`, `questionnaire.md` and `responses-template.csv` next to it.
`npm run study:order` prints the counterbalanced schedule. `npm run service -- --log
study-logs` logs every half to its own file, labelled by the game's `?session=`.

**Ready for the pilot** (`feature/eval-set-shooter`): the evaluation set is rewritten for
the wave shooter, two runs with the data the game sends (a test checks it against
bot-played games), and `QA_LIMITS` are set from the laptop pilot: replies within
3000 ms plus 1000 ms for pacing (`docs/pipeline-contract.md`, "Limits"). Still yours:
**freeze the set** once the team has looked at it, **a dry run of the full protocol**
(consent, questionnaire, session logs; Shapphanyu's 3-person game pilot is in #43), then
the participant sessions (W10). Fill in the advisor's name on the consent form (the
proposal leaves it blank too).

## Sittipon (backend / AI): what's next

| Task | What's left |
|------|-------------|
| W05 | Done (#15). Known weaknesses for a later prompt pass are in `docs/personas.md`; the Backseat Gamer's advice can name real actions once the mini-game is chosen |
| W06 | Done (#17): persona selector, coalescing by event timestamps, and a rate limit that delays lines instead of dropping them. Since #19, player messages only coalesce when the same text repeats (a quick follow-up question used to get no reply, #18 finding 1) |
| W07 | Done: the safety filter (#19), `src/service/safetyFilter.js`, registered in `filters`, the Hater in `aiPersonas`. Scripted lines per persona came with Shapphanyu's switch (#20, #18 finding 2) |
| Prompt pass | Done with W10 (#29): numbers only from the details, the Lurker's "hi" only to a greeting, and template lines stay all-Fan (decided below) |
| W08 | Done (#23): `npm run pilot` (a bot plays the shooter into the real model) and `replyTimeoutMs` 3000, `minGenerationMs` 800, `maxTokens` 32 from its numbers (`docs/pilot-w08.md`) |
| W09 | Done (#24): `npm run benchmark` with the bot in Chrome (`?bot=`): AI reply 507 / 721 ms p50 / p95, templates 6 ms, GPU 2.2 of 6 GB. Idle test: after ~2 s idle the GPU clocks down and replies run 2.4× slower per token, which is why the game is slower than `npm run e2e` (`docs/benchmark-w09.md`) |
| W10 | Done (#29): every prompt describes the shooter (`GAME_CONTEXT`), the Fan answers questions, the Backseat names real actions and is cut at 15 words; the trial's before/after is in `docs/personas.md`. Idle GPU: accepted ~500 ms (decision below). If Prin's pilot with people turns up new problems, do one more pass before the sessions, then freeze the prompts |
| W11 | Built (#28): `npm run study:analyze`. Run it after the sessions |
| W12 | Done (#30): `docs/setup.md`, with the prompt versions table. Session logs now record the code version and model, and `study:analyze` prints the version per condition |
| Hater prompt | Done (`fix/hater-prompt`, 2026-12-06): no quoted roasts to copy, chat knows no numbers the event doesn't give, never greets chat. Tried on qwen2.5:3b and Qwen3 4B Instruct (`docs/personas.md`). **Prompts changed**: rerun `npm run eval:runs` before the study. Qwen3 still makes up numbers on player messages; decide that with the model switch |

## Waiting on someone

| What | Waiting on |
|------|------------|
| W08 findings 3 and 5 (template lines all Fan, reply quality) in `docs/demo-m2.md`; 1 was fixed in #19, 2 and 4 in #20 | Sittipon |
