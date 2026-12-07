# W-InTheChat

A web-based streamer simulator with a real-time, AI-powered audience.

Instead of scripted/random chat messages, viewers are driven by a local LLM
(Qwen3 4B Instruct, `qwen3:4b-instruct-2507-q4_K_M`, via [Ollama](https://ollama.com)) that reacts to key in-game events
and to messages the player types, through distinct viewer personas: **Fan**,
**Hater**, **Backseat Gamer**, and **Lurker**. A scripted-chat baseline mode is
included for comparison.

## Status

Early-stage senior project (KMUTT, Computer Science). The spec is the
[proposal](<CS-project-proposal 1.docx>). The
[pitch deck](<StreamerSimPresent 1.pdf>) is from an earlier plan and is out of
date; where it disagrees with the proposal, the proposal wins.

## Requirements

Full setup, with versions, the optional NVIDIA setting and troubleshooting:
[docs/setup.md](docs/setup.md).

- [Ollama](https://ollama.com) installed locally, with the model pulled:
  ```bash
  ollama pull qwen3:4b-instruct-2507-q4_K_M
  ```
  Model weights are not included in this repo (Qwen3 4B Instruct 2507 is Apache 2.0).
- Node.js >= 20
- Google Chrome

## Running

```bash
npm run dev
```

Serves the site on <http://localhost:5173> (open it in Chrome). It opens on the home
page, laid out like a streaming site's front page; **Watch and play** (or **Go live**)
opens the stream page, `stream.html`, on the game hub. The first game is Wave Survival, a top-down wave shooter: Space starts, WASD
moves, arrow keys or the mouse shoot, the shop between waves takes 1–6 (buy) and C (the
coin store, where donations buy coin packs). Esc pauses. Enter focuses the chat box and
Escape leaves it. Controls and events: `docs/demo-m1.md`. The info bar under the game shows followers,
donations and the hype meter; the top bar shows the reply latency.

```bash
npm run service
```

Runs the local chat service on <http://127.0.0.1:8787>, which the game talks to: it posts
events to `/events` and reads replies from `/stream`. Run it next to `npm run dev`; without
it the game still runs but chat stays empty ("chat offline" in the top bar).
`npm run e2e` measures end-to-end latency with the real model. See
[docs/service.md](docs/service.md) and, for the demos, [docs/demo-m1.md](docs/demo-m1.md) and
[docs/demo-m2.md](docs/demo-m2.md).

```bash
npm run regression -- --model
```

The full regression pass: lint, tests, every scenario through the pipeline under every
fake-model failure mode, and the evaluation set through the real model. Writes a report to
`docs/regression/`. Run it before a demo. See [docs/regression/README.md](docs/regression/README.md).

```bash
npm run ai:demo
```

Sends sample events through the Fan persona and prints the replies with p50/p95
latency. Send one request first if the model isn't loaded yet; a cold load can
exceed the client's 15 s timeout.

```bash
npm run ai:personas
```

Runs every persona's prompt on fixed events and player messages, flags each reply for
the known persona weaknesses and prints the counts. See [docs/personas.md](docs/personas.md).

```bash
npm install
npm run check
```

Installs the dev tools, then runs lint, the format check and the unit tests (no Ollama needed).
The event schema is documented in [docs/events.md](docs/events.md). See
[CONTRIBUTING.md](CONTRIBUTING.md) for branch and PR conventions.

## Tech stack

- HTML5 Canvas + JS for the game loop, running in Chrome on localhost
- Ollama REST API (`http://localhost:11434`) for chat generation
- Optional extensions (opt-in, off by default): MediaPipe Face Landmarker for
  expression signals from the webcam, Chrome Web Speech for voice input

## Team

- Sittipon Pimparat (67130500867)
- Shapphanyu Phaniphat (67130500866)
- Prin Phakanon (67130500845)

## License

[MIT](LICENSE). Not covered: the model, pulled separately through Ollama, and the
libraries and fonts the pages load from CDNs (Three.js, MediaPipe, Google Fonts), each
under its own license.
