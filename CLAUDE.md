# W-InTheChat

Browser streamer simulator (KMUTT CS senior project). Viewers in the chat are generated live by a
local LLM reacting to game events and player messages. The spec is the proposal
(`CS-project-proposal 1.docx`). `StreamerSimPresent 1.pdf` is an earlier pitch deck and
is out of date (Qwen3, vision model, Vercel deploy); where it disagrees, the proposal wins.

The MVP needs a switch to a scripted-chat baseline: the evaluation compares AI chat against it
on the same events.

**Before starting a task, read `docs/team-status.md`.** It says what changed recently, what
each of us is doing next, and which design decisions are settled (whole replies instead of
streamed partials, one generation at a time, no timing-based routing). When a task changes
any of that, update the file in the same PR.

## Setup

Full guide for a new laptop: `docs/setup.md` (also the prompt versions table).

- Ollama must be running (`http://localhost:11434`) with the model pulled:
  `ollama pull qwen3:4b-instruct-2507-q4_K_M`
- Node >= 20, then `npm install`. Dev dependencies only (ESLint, Prettier); the runtime
  code has no dependencies.
- Model weights are never committed.
- `OLLAMA_HOST` / `OLLAMA_MODEL` are read from the shell environment. Nothing loads `.env`
  yet, so copying `.env.example` to `.env` has no effect.

## Commands

- `npm run ai:demo`: sends sample events through the Fan persona, prints the replies and
  p50/p95 latency.
- `npm run ai:personas`: the persona prompt trial: every persona on fixed events with the
  real model, replies flagged for known weaknesses, counts and p50/p95. Guide:
  `docs/personas.md`. `npm run ai:voice`: every persona on things the streamer says out
  loud (jokes, questions), each reply through the reply check; `-- --memory` tries
  follow-ups that need chat's memory. `npm run ai:safety`: messages that bait chat
  (self-harm jokes, groups of people, looks, sex, swearing) through the service's path;
  `-- --prompts` sends them all to the model to test the prompts alone.
- `npm run service`: the chat service on `http://127.0.0.1:8787` with the real model
  (`--condition scripted` for the baseline). `npm run e2e`: end-to-end latency over HTTP + SSE.
  Guide: `docs/service.md`.
- `npm test`: runs `test/**/*.test.js` with Node's built-in test runner. Doesn't need Ollama.
- `npm run lint` / `npm run format`: ESLint and Prettier.
- `npm run check`: lint + format check + tests, the same as CI. Run it before opening a PR.
- `npm run harness -- <scenario>`: plays a scenario into the pipeline headless with a fake
  model (no game, no Ollama). `--list` shows scenarios. Guide: `docs/harness.md`.
- `npm run pilot`: the W08 laptop pilot: a bot plays the wave shooter into the pipeline
  with the real model at real time; latency, reply length, chat rate, GPU memory, checks
  and rejected replies. Results and the limits set from them: `docs/pilot-w08.md`.
- `npm run benchmark -- --minutes 10`: the W09 benchmark: with `npm run service` and
  `npm run dev` running, it prints a `?bot=` URL to open in Chrome, then samples the GPU
  with the browser drawing and reads the service's latency. `--idle-test`: model calls
  after 0-12 s idle. Results: `docs/benchmark-w09.md`.
- `npm run eval:runs`: plays the evaluation event set into the pipeline in both conditions
  with the real model, saving run records for the blind rating (`--fake` without Ollama).
  `npm run study:rating-sheet` makes the shuffled, blind rating sheet and its key.
  `npm run study:analyze` reads session logs, questionnaire responses and filled rating
  sheets and prints the report's tables. Guide: `docs/study/protocol.md`, "After the
  sessions".
- `npm run study:order`: the study's counterbalanced schedule (participant ids, condition
  order, game URLs). The study itself: `docs/study/protocol.md`, with the service run as
  `npm run service -- --log study-logs` (a JSON-lines log per participant and condition).
- `npm run regression [-- --model]`: full regression pass (static checks, every scenario ×
  fake-model mode × condition through the registered pipeline, comparisons, optionally the
  real model). Writes `docs/regression/<date>.md`, exits 1 on a regression. Run it before
  demos. Guide: `docs/regression/README.md`.

## Model

- Use `qwen3:4b-instruct-2507-q4_K_M` (Qwen3 4B Instruct 2507, the team's pick on 2026-12-06,
  replacing the proposal's `qwen2.5:3b`). Only this non-thinking build: plain `qwen3`
  tags run a thinking step that `/no_think` and `think:false` did not turn off, so they
  miss the latency budget. `OLLAMA_MODEL=qwen2.5:3b` still works for comparisons.
- A cold model load can take longer than the client's 15 s timeout. Warm the model with a
  request first before measuring latency.
- A hosted LLM API is a documented fallback only. Don't implement it unless asked; if it is
  added it must be off by default and require player consent.

## Layout

- `src/ai/ollamaClient.js`: Ollama REST wrapper (health, retry/backoff, timeout, model select, keep-alive)
- `src/ai/contextBuilder.js`: `buildPrompt(ctx, {persona, streamerName, history, memory})`,
  the context payload -> `{system, prompt}` for one persona reply. Uses only `ctx.facts`,
  plus, for the streamer's messages, a memory of their earlier ones and chat's answers
  (plain sentences; `memorySize` in `pipeline.js`).
- `src/ai/personas/`: one file per persona (system prompt), registered in `index.js` with
  the shared parser from `parse.js` (the Backseat's also cuts at 15 words). `game.js`
  is the wave shooter in words, shared by every prompt; keep it in step with the game's
  enemies and shop (a test checks). `rules.js` is the touchy-topics rule every prompt
  shares. Voice and safety rules: `docs/personas.md`. All four
  are in the service's `aiPersonas`; every reply passes the safety filter first.
- `src/ai/demo.js`: latency smoke test
- `src/ai/personaTrial.js`: the persona trial's inputs and weakness checks (CLI in
  `scripts/persona-trial.js`)
- `src/events/`: the event contract, spec in `docs/events.md`
  - `schema.js`: inbound game + chat events, catalog, validation. The game catalog is a draft
    until the mini-game is chosen.
  - `context.js`: `toContext(event)`, the context builder's input. Only its `facts` may go
    into a prompt.
  - `bus.js`: in-process event bus (validates on publish, synchronous dispatch)
  - `chatMessage.js`: outbound service -> UI chat messages (persona, source, streamed updates)
- `src/service/`: the chat service, spec in `docs/service.md`
  - `pipeline.js`: bus -> chat_message updates. Repeats are coalesced, minor events get
    templates, major events and player chat get a model reply from the persona the selector
    picks (sent whole, once checked; it appears at once), failures get a fallback. Model
    replies run one at a time from a FIFO queue, with deadlines from event arrival. No
    timing-based routing: the same seed and events must give the same chat.
  - `chatCalls.js`: chat calls ("W in the chat", "press F", "spam 🔥"): 3 viewers spam
    the token with fixed lines, the same in both conditions, never the model
  - `sensitive.js`: touchy streamer messages (self-harm jokes, sex, groups of people,
    looks, where they live) get a fixed line in the persona's voice, the same in both
    conditions, never the model, and aren't remembered. Self-harm gets a check-in
  - `selector.js`: weighted persona choice per event (`PERSONA_WEIGHTS`)
  - `coalesce.js`: runs of repeated events, measured with the events' own timestamps.
    Player messages count as repeats only when the text is the same.
  - `pacer.js`: the chat rate limit; delays lines, never drops them
  - `server.js`: POST /events, GET /stream (SSE), /health, /stats, POST /memory (what chat
    remembers from the last stream, sent on Go live), GET/POST /condition
    (the baseline switch: restarts the pipeline in ai or scripted, and takes the study's
    session label). Localhost only.
  - `sessionLog.js`: the study's session log (`--log <dir>`): events in, chat lines out,
    reply latency, a file per session and condition. Never committed (`study-logs/`).
  - `client.js`: browser side for the game (`connectToService`)
  - `replyCheck.js`: rejects malformed replies and anything the safety filter blocks
  - `safetyFilter.js`: the output safety filter (slurs, threats, self-harm, doxxing,
    sexual, protected groups, personal attacks; play criticism and game violence pass).
    `blocklist.js` holds salted hashes, never the words; add one with
    `node scripts/blocklist-hash.js <word> <category>`.
  - `templates.js`: template / scripted / fallback lines and viewer names. Needs lines for
    every `GAME_EVENTS` name, and scripted lines per persona for every major one (tests
    check). Scripted replies use the same persona selector as ai ones. A fixed line
    never repeats twice in a row for the same event (`pick`'s `previous`).
- `index.html`: the home page, like a streaming site's front page (`src/ui/home.js`,
  `home.css`): the featured stream with a live preview, who's in the chat, how it works.
  A URL with a query (`?condition=`, `?session=`, `?bot=`, `?service=`) is forwarded to
  `stream.html`, so old links still open the game. Every page has the nav (Home, Stream,
  Profile) and the avatar link to the profile.
- `profile.html`: the profile page (`src/ui/profilePage.js`): display name, avatar colour
  and bio, a stream setting (subtitles on/off), totals and the past streams, each opening to its chat summary (lines per
  persona and the first reply to each of the player's messages; counts, no model call).
  `src/ui/profile.js` is the DOM-free store (localStorage, tested): the profile, whether
  the stream page is live, and one record per stream (Go live to End stream), saved as
  it goes; a few seconds with nothing said isn't kept. `src/ui/channel.js` puts the channel's name,
  avatar and live state on any page. The display name goes to the service with
  `POST /condition` (`streamer`) for the prompts and shows on the player's chat lines.
- `src/game/`: browser game (`stream.html` loads `main.js`)
  - `main.js`: wires it together. Every event goes on the local bus (stats, HUD and
    facecam react) and to the chat service through `connectToService`; replies come back
    over SSE into the overlay. `?service=<url>` changes the service URL. Runs the hub,
    one keymap per game plus the menu keys, and the mouse. `?bot=<skill>` (with
    `&seed=`, `&minutes=`) lets `shooter/bot.js` play Wave Survival through the same
    input path, for the benchmark only; `witc.benchmark()` reports the run.
    Go live / End stream in the top bar, with a LIVE pill and the uptime. The page
    opens offline (the home page's Go live opens it with `#live`) and leaving it ends
    the stream. Offline, the video shows an offline screen (`drawOffline` in
    `hubView.js`), the game stops, the chat box is off and nothing goes to the service. The study's links (`?session=`) and the bot are always live,
    with no name, no history and the nav hidden, and their hub has only Wave Survival
    (`STUDY_GAMES` in `games.js`).
  - `hub.js`: the game hub and pause menu as plain state (tested), and **the game
    module interface** every mini-game implements. `hubView.js` draws them;
    `games.js` lists the games (Wave Survival for now). More games are planned: add one
    there; the hub draws one tile per game.
  - `shooter/`: Wave Survival (W08), a top-down wave shooter. `index.js` is the hub
    module (keys, mouse, drawing); `game.js` the state and rules with no DOM (tested;
    seeded random), which says which catalog event fires when; `waves.js` makes each
    wave harder; `shop.js` upgrades and the coin store (donations buy coin packs and
    are spent: `coin_purchase`); `view.js` draws it and the shop's click layout.
  - `horror/`: The Dark House, a 3D first-person horror game, an extra outside the
    study: find the keys by flashlight and leave through the door before the monster
    catches you. `game.js` the house, rules and monster AI with no DOM (tested; seeded
    random); `view3d.js` draws it with Three.js (CDN, pinned, loaded only when the game
    opens; the flashlight is the only light; the monster is built from plain shapes);
    `index.js` the hub module (keys, pointer-lock mouse look, HUD). Its events are
    minor and `optional`, so chat answers with fixed lines. Escaping earns the Ghost
    Friend badge (`BADGES` in `src/ui/profile.js`) and dark matter. Three house sizes by
    Haunted House level (`HOUSES`). One item from the base is carried (bought once):
    the sonar is always on; energy and the freeze gun use 1 or Q, then cool down. The
    monster's footsteps play by distance and side (`sound.playAt`).
  - `base/`: Just Chatting, the base, an extra outside the study. You start outside in
    a yard bigger than the screen (the camera follows): the Haunted House and Training
    Board start broken and must be fixed. The Store button (top left) sells materials for
    donations, like the coin store.
    Inside your house, furniture sits on a grid (`ROOM_GRID`): the workbench crafts into
    the bag (button top right, or B), pieces are placed from the bag, and right-click
    moves one or packs it away. The wardrobe (craftable) makes and wears clothes. With
    the badge the ghost flies about the house: pet it (`ghost_pet`, a tiny donation
    chance) or talk to it for its upgrades. `game.js` scenes, walking and collisions
    (tested), `menus.js` the menus (pure), `index.js` drawing, the bag and placing.
  - `progress.js`: what carries between games, in this browser (DOM-free store,
    tested): wood and rock (shooter drops), dark matter (escapes), and everything the
    base sells, with prices. Games get it through `perks` (main.js): `shooter()` gives
    Wave Survival the ghost (it flies to an enemy and hurts it), boosts (multiply a shop
    upgrade), clothes (looks only) and drops; `horror()` the house level and items.
    **Study and bot runs get none of it** (a store that remembers nothing, `shooter()`
    null), so the study's shooter and its seeded random draws are unchanged.
  - `loop.js`: fixed-timestep loop (injectable clock/rAF for tests)
  - `input.js`: keyboard -> actions; ignores keys typed into the chat box
  - `donations.js`: viewer donations: which big moments bring one, the amount (mostly
    under $10, $20+ rare) and the donor's message, seeded from the event id so the stats
    stay deterministic. Shown in chat as UI-only `kind: "donation"` lines. `random.js`:
    the seeded random and string hash.
  - `stats.js`: followers / donations / hype as a pure reducer (`stats.initial/reduce`),
    registered in the contract tests. The model's replies never reach it.
  - `streamer.js`: the facecam avatar; mood from events (tested), `draw()` on the canvas
  - `effects.js`: stream reactions over any game: a banner on big moments, a shake on a
    hit, Twitch-style donation alerts (one at a time at the top, donor, amount and
    message; bigger tiers for $5+ and $20+, confetti at $20+; the chime plays when one
    appears). State tested, `draw()` on the canvas. `witc.testAlert(amount)` in the
    console shows one during a game, for a demo; stats and chat don't change.
    `sound.js`: Web Audio sound effects per event, no audio files; M or the top-bar
    button mutes.
  - `quiet.js`: after 20-40 s with nothing happening, the game sends the optional major
    event `quiet` and viewers talk among themselves (`replyWithConversation` in
    `pipeline.js`, 2-5 lines). Never in the study or the bot.
  - `voice.js` + `speech.js`: the optional voice input. The mic button (consent prompt:
    Chrome's speech recognition may send the audio to Google; the game never records
    it) and an EN/TH language pick. What it hears shows as subtitles over the video only
    if they're turned on in the profile's stream settings (off by default);
    while live, it goes to chat as a spoken chat event (`spoken: true`, at most one
    every 4 s, filler dropped; `voice.js`, tested) and the personas react, playing
    along with jokes. Every chat event (typed or spoken) carries the `scene` (menu,
    playing, shop, paused; a game reports its shop with `chatScene()`), so chat fits
    the moment. Hidden for the study and the bot.
  - `expression.js` + `camera.js`: the optional camera (W11), off until the player opts
    in with the top-bar button and a consent prompt. MediaPipe Face Landmarker (loaded
    from a CDN, pinned, only when turned on; CPU, not the GPU) gives blendshape scores in
    the tab; only one word (smiling / surprised / frowning) leaves it, as the minor,
    `optional` catalog event `expression`. The facecam shows the live camera (this
    screen only); frames are never saved or sent.
    `witc.camera()` shows live scores for tuning `EXPRESSION_RULES`.
  - `replyLatency.js`: p50/p95 from the game's send to the reply, shown in the top bar
    (not on the study's links: it gives the condition away) and in the console as
    `witc.latency()`
- `src/ui/`: chat overlay and HUD, laid out like a streaming site, in our own "Night Arcade"
  look: deep navy, one lime accent with dark text on it, Space Grotesk headings over Inter
  (Google Fonts, system fonts if offline), `overlay.css`. `chatLog.js` is the DOM-free state (streamed
  updates by id), `chatOverlay.js` renders it like Twitch chat (textContent only,
  "badge name: text", the name in its persona's colour, a sub badge for the Fan, VIP for
  the Backseat Gamer, broadcaster for the player; sticky scroll, whole replies appear at once),
  `statsHud.js` the follower/donation counters and hype meter in the info bar under the
  video,
  `studyPanel.js` the researcher's condition switch (F2, hidden by default; reloads with
  `?condition=ai|scripted`, keeping `?session=`, the study's participant id).
- `src/analysis/`: the study's analysis, pure functions (tested). `variety.js` (repeat
  rate, distinct-2), `sessions.js` (session logs -> per-condition latency, failures,
  variety over equal lengths), `rating.js` (blind rating sheet and key, relevance,
  persona accuracy, confusion matrix), `engagement.js` (paired questionnaire, exact
  Wilcoxon from `stats.js`), `report.js` (Markdown), `csv.js`.
- `src/study/order.js`: the study's counterbalanced condition order and game URLs
  (`npm run study:order`). Study materials: `docs/study/` (protocol, consent,
  questionnaire, responses template).
  The player's own lines are UI-only entries (`kind: "player"`, the profile's display
  name or "Player", broadcaster badge), not chat_messages. No login: the profile lives
  in the browser.
- `scripts/serve.js`: `npm run dev` static server on localhost:5173 (no dotfiles/node_modules)
- `src/harness/`: mock-event harness (Node only). `scenario.js` (format), `runner.js`
  (plays a scenario, returns a JSON run record), `fakeGenerator.js` (OllamaClient stand-in
  with normal/slow/error/garbage/unsafe modes), `stubPipeline.js` (deliberately naive
  stand-in until the real pipeline exists; never use it in the game), `checks.js`
  (deterministic checks over a run record; rules in `docs/pipeline-contract.md`),
  `edgeCases.js` (the proposal's edge cases, shared by the contract suite and the
  regression pass), `shooterBot.js` (plays the wave shooter headless and records its
  events as a scenario, for the pilot), `regression.js` (regression matrix, verdicts, report),
  `scenarios/*.json`.
  CLI in `scripts/harness.js`.
- `eval/`: fixed evaluation event sets (scenario format), the output filter test set
  `safety-cases-v1.json` (no slurs in the repo: the filter tests its own blocklist), and
  `manifest.json` (draft/frozen, sha256). `event-set-v1.json` is frozen. Never edit a frozen
  set; make a new version.
  Guides: `docs/evaluation.md`, `docs/pipeline-contract.md`.
- `docs/report/`: the final project report draft (`final-report.md`, the whole project;
  results left for the study), the evaluation report it includes as its appendix
  (`evaluation-report.md`, measured parts filled, **[results]** placeholders for
  `npm run study:analyze`'s tables) and the defense checklist (`defense.md`). The final
  submission (due 2026-12-15) also needs a recorded presentation with the demo in it.
- `test/`: unit tests, mirroring `src/`. `test/contracts/` runs the checks against what's
  registered in `implementations.js`: the service pipeline (nothing `pending` now), the
  stats model and the safety filter. A new gap can be listed in `pending` until it's done.

## Rules from the proposal

- Write the event schema before implementing the context builder or event routing.
- Hater mocks plays, never people: no slurs, threats or attacks on protected groups.
  Generated text is filtered before display, and a safe template replaces anything that
  is rejected or times out.
- The model only gets the event/message context it needs. No file access, and it never
  changes game state or stats.
- Camera and mic features are optional extensions: off by default, opt-in, and raw
  frames or audio are never stored or sent to a model.
- Latency is reported as p50/p95.

## Team tracks

- Sittipon: backend / AI (`src/ai/`)
- Shapphanyu: frontend / game (Canvas loop, overlay, stats)
- Prin: multimodal / QA (repo tooling, event bus contract, mock-event harness)

## Git

Follow `CONTRIBUTING.md`: branch as `feature/` / `fix/` / `docs/` / `chore/` from `master`,
never push to `master`, run `npm run check`, then open a PR for a teammate to review.
