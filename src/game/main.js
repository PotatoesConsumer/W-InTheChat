/**
 * main.js
 *
 * Browser entry point (loaded by stream.html). Wires the canvas, game loop, input,
 * event bus, stats, chat overlay, the chat service and the game hub together.
 *
 * Every event goes on the local bus first: the stats, the HUD and the streamer's face
 * react to it here, and it is sent to the chat service (`npm run service`), whose
 * replies come back over SSE into the overlay. The service URL can be changed with
 * `?service=http://localhost:8787`.
 *
 * The baseline switch: `?condition=ai` or `?condition=scripted` sets the service's
 * condition before a game starts. F2 opens the study panel, which reloads the page
 * with the other condition. Without the parameter the service's own condition is used.
 *
 * The stream opens on the game hub (hub.js, games list in games.js). Each game reads its
 * own keymap and sends catalog events; Escape or P pauses it (pause menu: resume,
 * restart, quit to the hub), and so does leaving the window.
 *
 * Live switch and profile: Go live / End stream in the top bar, next to a LIVE pill with
 * the uptime. The page opens offline (the home page's Go live opens it live, `#live`),
 * and leaving the page ends the stream. Offline, the video shows an offline screen, the
 * game stops, the chat box is off and nothing goes to the service.
 * Each stream (Go live to End stream) is saved to the profile page's history, with a
 * summary of its chat (lines per persona, the first reply to each of your messages), and the
 * player's display name (profile page) is sent to the service for the prompts. The
 * study's links (`?session=`) and the bot (`?bot=`) are always live, with no name and no
 * history, and the nav is hidden so a participant can't leave the stream.
 *
 * Optional voice input: the mic button turns on Chrome's speech recognition after a
 * consent prompt (Chrome may send the audio to Google to turn it into text; the game
 * never records it). What it hears shows as subtitles over the video if they're turned
 * on in the profile (off by default), and while live, goes to chat as a spoken chat event (at most one every 4 s, voice.js) that the
 * personas react to. Off by default, and hidden for the study and the bot.
 *
 * Benchmark bot (W09): `?bot=<skill 0-1>` plays Wave Survival by itself (the bot from
 * shooter/bot.js, through the game's normal input path) and types a player message every
 * 25 s; `&seed=` picks its seed and `&minutes=` stops it after that much play and logs
 * `witc.benchmark()`. It never pauses on blur. For measuring the pipeline, not the study.
 */

import { createGameLoop } from "./loop.js";
import { createInput } from "./input.js";
import { stats } from "./stats.js";
import { donationFor } from "./donations.js";
import { createStreamer } from "./streamer.js";
import { createEffects } from "./effects.js";
import { createSound } from "./sound.js";
import { createExpressionTracker } from "./expression.js";
import { startCamera, drawCamera } from "./camera.js";
import { createVoiceBuffer, createSubtitles } from "./voice.js";
import { startSpeech, speechSupported, SPEECH_LANGUAGES } from "./speech.js";
import { createReplyLatency } from "./replyLatency.js";
import { createHub } from "./hub.js";
import { drawHub, drawPause, drawOffline, hubHit, offlineHit } from "./hubView.js";
import { GAMES, STUDY_GAMES } from "./games.js";
import { createEventBus } from "../events/bus.js";
import { createGameEvent, createChatEvent } from "../events/schema.js";
import { connectToService, DEFAULT_SERVICE_URL } from "../service/client.js";
import { createChatOverlay } from "../ui/chatOverlay.js";
import { createStatsHud } from "../ui/statsHud.js";
import {
  createStudyPanel,
  conditionFromUrl,
  sessionFromUrl,
  showsLatency,
} from "../ui/studyPanel.js";
import {
  createProfileStore,
  DEFAULT_PROFILE,
  avatarLetter,
  channelName,
  formatDuration,
  formatUptime,
  tallyChat,
  carryOverMemory,
  tallyStream,
} from "../ui/profile.js";
import { showChannel } from "../ui/channel.js";
import { createBot, createBotInput, BOT_CHAT } from "./shooter/bot.js";
import { HUD_HEIGHT } from "./shooter/view.js";
import { seededRandom } from "./random.js";
import { createQuietTimer } from "./quiet.js";
import { createProgressStore, memoryProgressStore, ghostStats, HOUSE_LEVELS } from "./progress.js";

/** Logical scene size. The canvas is scaled to fit, keeping 16:9. */
const WORLD = { width: 960, height: 540 };
const FACECAM_MARGIN = 16;
/**
 * The facecam on the scene's corner. Not solid (the W10 pilot read a wall there as a
 * bug): the player can go under it, and it fades while anything is behind it.
 */
const FACECAM = {
  x: WORLD.width - 200 - FACECAM_MARGIN,
  y: WORLD.height - 150 - FACECAM_MARGIN,
  width: 200,
  height: 150,
};
const FACECAM_FADED = 0.3;

/** Whether the player or an enemy is under the facecam (it's in the bottom-right corner). */
function behindFacecam(state) {
  const things = [state?.player, ...(state?.enemies ?? [])];
  return things.some((t) => t && t.x + t.r > FACECAM.x && t.y + t.r > FACECAM.y);
}

/** Keys for the hub and the pause menu. Each game has its own keymap. */
const MENU_BINDINGS = Object.freeze({
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  Space: "select",
  Escape: "back",
  KeyP: "pause",
});

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const bus = createEventBus({ onError: (err, event) => console.error(err, event) });
const overlay = createChatOverlay(document.getElementById("chat"), { onSend: sendChat });

/** Where the player is, for chat events: the hub is the game menu. */
function currentScene() {
  if (hub.screen === "playing" && hub.current.instance.chatScene?.() === "shop") return "shop";
  return { hub: "menu", playing: "playing", paused: "paused" }[hub.screen];
}

/** A message from the player (typed, or the benchmark bot's). */
function sendChat(text) {
  const result = bus.publish(createChatEvent(text, { scene: currentScene() }));
  if (result.ok) {
    overlay.pushPlayer(result.event, profile.name);
    playerLines.set(result.event.id, result.event.text); // for the stream's chat summary
  } else console.warn("Chat message rejected:", result.errors);
}

const params = new URLSearchParams(location.search);
const bot = params.has("bot")
  ? {
      skill: Math.min(1, Math.max(0, Number(params.get("bot")) || 0.6)),
      seed: Number(params.get("seed")) || 1,
      stopAfterMs: (Number(params.get("minutes")) || Infinity) * 60_000,
      chatEveryMs: 25_000,
      playedMs: 0,
      chatAt: 12_500,
      chats: 0,
      done: false,
      input: null,
    }
  : null;

// The profile and the live switch. Locked (study, bot): always live, nothing saved.
const locked = bot !== null || params.has("session");
if (locked) document.body.dataset.locked = "";
const store = createProfileStore();
// What carries between games (the Just Chatting base). Study and bot runs keep nothing.
const progress = locked ? memoryProgressStore() : createProgressStore();
const hasGhost = () => !locked && store.badges().includes("ghost");
const profile = locked ? DEFAULT_PROFILE : store.profile();
if (!locked) store.recover(); // a stream left open by a closed tab ends where it stopped
const goLiveNow = location.hash === "#live"; // the home page's Go live button
if (goLiveNow) history.replaceState(null, "", location.pathname + location.search);
let live = locked || goLiveNow; // otherwise it opens offline: going live is your call
let liveSince = 0;
let streamRecord = null;
let lastStream = null;
/** The player's messages this stream, by event id, so replies to them can be summed up. */
const playerLines = new Map();

// Stats: a pure reducer over the bus, so chat replies can never change them.
let streamStats = stats.initial();
const hud = createStatsHud(document.getElementById("stats"), streamStats);
const streamer = createStreamer();
// The chime plays when a donation's alert appears, not when it's queued behind another.
const effects = createEffects({ onAlert: () => sound.play("donation") });
const sound = createSound();
bus.subscribe("*", (event) => {
  if (event.name === "escaped" && !locked) {
    store.earnBadge("ghost");
    const level = HOUSE_LEVELS[(event.data.level ?? 1) - 1] ?? HOUSE_LEVELS[0];
    progress.add({ darkMatter: level.reward });
  }
  streamStats = stats.reduce(streamStats, event);
  hud.set(streamStats);
  streamer.react(event);
  effects.react(event);
  if (event.kind === "game") sound.play(event.name);
  // The same donation the stats just added (same event, same hype), shown in chat.
  const gift = donationFor(event, streamStats.hype);
  if (gift) {
    overlay.pushDonation({ id: `donation-${event.id}`, ts: event.ts, ...gift });
    effects.donation(gift);
  }
  if (streamRecord) {
    const now = { followers: streamStats.followers, donated: gift?.amount ?? 0 };
    now.game = hub.current?.game.title;
    streamRecord = store.saveStream(tallyStream(streamRecord, event, now), Date.now());
  }
});

// Quiet moments: after 20-40 s with nothing happening, chat talks among itself (the
// `quiet` event). Never in the study or the bot: their events stay as they were.
const quiet = createQuietTimer();
bus.subscribe("*", () => quiet.heard(Date.now()));

// Chat service: every event goes out, chat_message updates come back.
const latency = createReplyLatency();
const statusEl = document.getElementById("service-status");
const serviceUrl = params.get("service") ?? DEFAULT_SERVICE_URL;
const service = connectToService({
  url: serviceUrl,
  onMessage(message) {
    if (!live) return; // replies still on their way when the stream ended
    quiet.heard(Date.now()); // chat just said something
    overlay.push(message);
    if (streamRecord && message.done) {
      const you = playerLines.get(message.eventId);
      streamRecord = store.saveStream(tallyChat(streamRecord, message, you), Date.now());
    }
    const row = latency.message(message);
    if (row) showLatency();
  },
  onStatus: showStatus,
});
bus.subscribe("*", async (event) => {
  if (!live) return; // offline: nothing reaches chat
  latency.sent(event.id);
  const result = await service.send(event);
  if (!result.ok) {
    latency.dropped(event.id);
    console.warn("Chat service refused the event:", result.errors);
  }
});

// Baseline switch (W07): the researcher picks the condition in the study panel (F2).
// `?session=P07` labels the participant's session in the service's log (the study
// protocol, docs/study/protocol.md); the panel's reload keeps it.
const wantedCondition = conditionFromUrl(location.search);
const session = sessionFromUrl(location.search);
let condition = null;
const study = createStudyPanel(document.getElementById("study"), {
  onPick(next) {
    const url = new URL(location.href);
    url.searchParams.set("condition", next);
    location.assign(url);
  },
});

/**
 * Makes sure the service runs the condition in the URL (if any) and learns which one
 * it runs. On every (re)connect, since a restarted service is back on its default.
 * @returns {Promise<boolean>} false if the wanted condition couldn't be set
 */
/**
 * Chat remembers the last stream: its first exchanges, saved in this browser, go to the
 * service once per stream (docs/service.md, "Memory"). Never in the study or the bot.
 */
let carriedOver = false;
async function carryOver() {
  if (locked || !live || carriedOver) return;
  const result = await service.setMemory(carryOverMemory(store.streams()));
  carriedOver = result.ok === true;
}

async function syncCondition() {
  const running = wantedCondition ? null : await service.getCondition();
  const result =
    running && !running.ok
      ? running
      : await service.setCondition(wantedCondition ?? running.condition, session, profile.name);
  condition = result.condition ?? null;
  study.setCondition(condition);
  if (result.ok) {
    study.setError(null);
    await carryOver(); // a stream already live when the page opened (#live)
    return true;
  }
  const why = result.error ?? result.errors?.[0]?.message ?? "unknown error";
  study.setError(`Couldn't switch to ${wantedCondition ?? "the service's condition"}: ${why}`);
  study.show();
  console.warn("Condition switch failed:", result);
  return false;
}

// A game can start once chat can see it in the right condition, so the first replies
// aren't sent to nobody or answered by the wrong condition. Without a service it can
// start anyway (no chat).
let chatReady = false;
let serviceStatus = "connecting";

async function showStatus(status) {
  serviceStatus = status;
  if (status === "connected") chatReady = await syncCondition();
  else chatReady = false;
  const text = { connected: "chat live", reconnecting: "chat offline", closed: "chat off" };
  statusEl.textContent = text[status] ?? status;
  statusEl.dataset.status = status;
  statusEl.title =
    status === "connected"
      ? `Connected to ${serviceUrl}`
      : `No chat service at ${serviceUrl}. Start it with: npm run service`;
}

document.getElementById("latency").hidden = !showsLatency(location.search);

function showLatency() {
  const { completion } = latency.summary().all;
  const el = document.getElementById("latency");
  el.textContent = `${bot ? "BOT · " : ""}reply p50 ${completion.p50} ms · p95 ${completion.p95} ms (n=${completion.n})`;
}

// For the demo and the bug bash: witc.latency() / witc.rows() / witc.stats() in the console.
window.witc = {
  condition: () => condition,
  latency: () => latency.summary(),
  rows: () => latency.rows(),
  stats: () => streamStats,
  game: () => hub.current?.instance.state ?? null,
  /** Shows a donation alert now (during a game), to see or demo it. Stats and chat don't change. */
  testAlert: (amount = 5, message = "this is a test alert, keep it up!") =>
    effects.donation({ viewer: "test_alert", amount, message }),
  /** The camera's live expression and blendshape scores, for tuning EXPRESSION_RULES. */
  camera: () => ({ on: Boolean(camera), expression: tracker.current, scores: cameraScores }),
  /** The benchmark bot's run so far (null without `?bot=`). */
  benchmark: () =>
    bot && {
      skill: bot.skill,
      seed: bot.seed,
      playedMs: Math.round(bot.playedMs),
      done: bot.done,
      chats: bot.chats,
      wave: hub.current?.instance.state.wave ?? 0,
      bestWave: hub.current?.instance.state.bestWave ?? 0,
      latency: latency.summary(),
    },
};
if (bot) document.title = `[BOT] ${document.title}`;

// The hub and its games. A game's events go on the bus like any other: stats, facecam
// and chat react.
const menuInput = createInput(window, MENU_BINDINGS);
const gameInputs = new Map();
const mouse = { pointer: null, down: false };
let clock = 0;

const hub = createHub({
  games: locked ? STUDY_GAMES : GAMES, // the study and the bot see only Wave Survival
  makeGame(game) {
    gameInputs.set(game.id, createInput(window, game.bindings));
    return game.create({
      world: WORLD,
      stream: { donations: () => streamStats.donations },
      // Badges and the base never apply in the study or the benchmark: everyone plays
      // the same game. shooter() and horror() are null there.
      perks: {
        ghost: hasGhost,
        progress,
        shooter: () => {
          if (locked) return null;
          const p = progress.get();
          return {
            ghost: hasGhost() ? ghostStats(p.ghost) : null,
            boosts: p.boosts,
            outfit: p.clothes.worn,
            drops: true,
          };
        },
        loot: (material) => progress.add({ [material]: 1 }),
        horror: () => (locked ? null : { level: progress.get().play, item: progress.get().carry }),
      },
      sound,
    });
  },
});

function publishGameEvents() {
  const instance = hub.current?.instance;
  if (!instance) return;
  for (const { name, data } of instance.takeEvents()) bus.publish(createGameEvent(name, data));
}

const canPlay = () => chatReady || serviceStatus === "reconnecting" || serviceStatus === "closed";

function hubHint() {
  if (chatReady) return "Chat is live. Pick a game and go!";
  if (serviceStatus === "connected" || serviceStatus === "connecting") return "Connecting to chat…";
  return "Chat is offline (npm run service). You can still play without it.";
}

function update(dt) {
  clock += dt;
  flushVoice();
  if (!live) {
    effects.update(dt);
    menuInput.endFrame();
    for (const input of gameInputs.values()) input.endFrame();
    return;
  }
  const pressed = (action) => menuInput.wasPressed(action);
  const step =
    (pressed("right") || pressed("down") ? 1 : 0) - (pressed("left") || pressed("up") ? 1 : 0);

  if (bot && !bot.done && hub.screen === "hub" && chatReady) {
    hub.confirm({ canPlay: true }); // Wave Survival is the first game
  } else if (hub.screen === "hub") {
    if (step) hub.move(step);
    if (pressed("select")) hub.confirm({ canPlay: canPlay() });
  } else if (hub.screen === "paused") {
    // Up/down choose a row; left/right change a game's setting row (or move, elsewhere).
    const across = (pressed("right") ? 1 : 0) - (pressed("left") ? 1 : 0);
    const down = (pressed("down") ? 1 : 0) - (pressed("up") ? 1 : 0);
    if (down) hub.move(down);
    if (across && !hub.adjust(across)) hub.move(across);
    if (pressed("select")) hub.confirm({ canPlay: true });
    else if (pressed("back") || pressed("pause")) hub.resume();
  } else if (pressed("back")) {
    hub.back();
  } else if (pressed("pause")) {
    hub.pause();
  } else if (bot && !bot.done) {
    playBot(dt);
  } else {
    const { game, instance } = hub.current;
    instance.update(dt, { input: gameInputs.get(game.id), mouse });
  }
  playShotSound();
  publishGameEvents();
  if (quiet.due(Date.now(), live && !locked && hub.screen !== "paused")) {
    bus.publish(createGameEvent("quiet", { scene: currentScene() }));
  }
  streamer.update(dt);
  effects.update(dt);

  // Every keymap sees every key; presses not used this step are dropped, so a key that
  // opened a screen doesn't also act in it.
  menuInput.endFrame();
  for (const input of gameInputs.values()) input.endFrame();
}

// Firing isn't a catalog event (chat doesn't need it), so the sound reads the shot count.
let lastShots = 0;
function playShotSound() {
  const shots = hub.current?.instance.state?.player?.shots ?? 0;
  if (shots > lastShots) sound.play("shot");
  lastShots = shots; // drops back to 0 on a new run
}

/** One step of the benchmark bot: it plays, chats on a timer, and stops when time's up. */
function playBot(dt) {
  const { instance } = hub.current;
  bot.input ??= createBotInput(
    createBot({
      arena: { x: 0, y: HUD_HEIGHT, width: WORLD.width, height: WORLD.height - HUD_HEIGHT },
      skill: bot.skill,
      random: seededRandom(bot.seed),
    }),
  );
  instance.update(dt, bot.input(instance.state, dt));
  bot.playedMs += dt;
  if (bot.playedMs >= bot.chatAt) {
    sendChat(BOT_CHAT[bot.chats++ % BOT_CHAT.length]);
    bot.chatAt += bot.chatEveryMs;
  }
  if (bot.playedMs >= bot.stopAfterMs) {
    bot.done = true;
    hub.pause();
    console.log("Benchmark done:", JSON.stringify(window.witc.benchmark()));
  }
}

function render(alpha) {
  const scale = canvas.width / WORLD.width;
  const shake = effects.shake();
  ctx.setTransform(scale, 0, 0, scale, shake.x * scale, shake.y * scale);

  if (!live) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawOffline(ctx, {
      world: WORLD,
      name: channelName(profile),
      letter: avatarLetter(profile),
      color: profile.color,
      last: lastStream,
    });
    return;
  }
  if (hub.screen === "hub") {
    drawHub(ctx, hub, { world: WORLD, clock, hint: hubHint() });
  } else {
    const paused = hub.screen === "paused";
    hub.current.instance.render(ctx, {
      alpha: paused ? 1 : alpha,
      pointer: paused ? null : mouse.pointer,
      clock,
    });
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    effects.draw(ctx, {
      world: WORLD,
      top: HUD_HEIGHT + 14,
    });
    if (paused) drawPause(ctx, hub, { world: WORLD });
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  const playing = hub.screen === "playing" ? hub.current.instance.state : null;
  if (behindFacecam(playing)) ctx.globalAlpha = FACECAM_FADED;
  // With the optional camera on, the facecam shows the player instead of the avatar.
  if (camera) drawCamera(ctx, camera.video, FACECAM, tracker.current);
  else streamer.draw(ctx, { ...FACECAM, hype: streamStats.hype });
  ctx.globalAlpha = 1;
}

/** Pointer position in world coordinates. */
function toWorld(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * WORLD.width) / rect.width,
    y: ((event.clientY - rect.top) * WORLD.height) / rect.height,
  };
}

canvas.addEventListener("pointermove", (event) => {
  mouse.pointer = toWorld(event);
  const index = hubHit(hub, mouse.pointer.x, mouse.pointer.y);
  if (index >= 0) hub.point(index);
});
// Right-click goes to the game (Just Chatting moves furniture with it), not the browser.
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
canvas.addEventListener("pointerdown", (event) => {
  if (event.button === 2 && live && hub.screen === "playing") {
    hub.current.instance.pointerDown(toWorld(event), { button: 2 });
    return;
  }
  if (event.button !== 0) return;
  sound.unlock();
  // Clicking the game takes the keyboard back from the chat box.
  if (document.activeElement?.tagName === "INPUT") document.activeElement.blur();
  mouse.pointer = toWorld(event);
  if (!live) {
    if (offlineHit(WORLD, mouse.pointer.x, mouse.pointer.y)) goLive();
    return;
  }
  canvas.setPointerCapture(event.pointerId);
  if (hub.screen === "playing") {
    mouse.down = true;
    hub.current.instance.pointerDown(mouse.pointer);
  } else {
    const index = hubHit(hub, mouse.pointer.x, mouse.pointer.y);
    if (index >= 0) {
      hub.point(index);
      // A setting row: the left half lowers it, the right half raises it.
      const left = mouse.pointer.x < WORLD.width / 2;
      if (!hub.adjust(left ? -1 : 1)) hub.confirm({ canPlay: canPlay() });
    }
  }
  publishGameEvents();
});
for (const type of ["pointerup", "pointercancel"]) {
  canvas.addEventListener(type, () => (mouse.down = false));
}
canvas.addEventListener("pointerleave", () => {
  if (!mouse.down) mouse.pointer = null;
});
// Leaving the window pauses the game, so nothing happens while nobody is looking.
window.addEventListener("blur", () => {
  mouse.down = false;
  if (!bot) hub.pause();
});

/** Match the canvas's pixel size to its CSS size, so it stays sharp on HiDPI screens. */
function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const width = Math.round(canvas.clientWidth * dpr);
  canvas.width = width;
  canvas.height = Math.round((width * WORLD.height) / WORLD.width);
}

new ResizeObserver(resizeCanvas).observe(canvas);
resizeCanvas();

// Optional camera (W11): off until the player opts in. Only an expression word leaves
// the tab: it moves the facecam and, at most every 8 s, goes to chat as an event.
const cameraButton = document.getElementById("camera");
const tracker = createExpressionTracker();
let camera = null; // {stop} while on
let cameraStarting = false;
let cameraScores = null;
const CONSENT =
  "Turn on the camera?\n\n" +
  "You'll show in the facecam corner on this screen, and your face is read in this " +
  "browser tab to tell whether you're smiling, surprised or frowning. The video is never " +
  "saved or sent anywhere: only that one word goes to the chat.\n\n" +
  "Turn it off any time with the same button.";

function showCamera(text) {
  cameraButton.textContent = text;
  cameraButton.setAttribute("aria-pressed", String(Boolean(camera)));
}

function onScores(scores) {
  cameraScores = scores;
  const change = tracker.push(scores, performance.now());
  if (!change) return;
  showCamera(`camera on · ${change.expression}`);
  const event = createGameEvent("expression", { expression: change.expression });
  if (change.emit && live) bus.publish(event);
  else streamer.react(event); // the face still follows, without a chat line
}

cameraButton.addEventListener("click", async () => {
  cameraButton.blur(); // so Space goes back to the game
  if (cameraStarting) return;
  if (camera) {
    camera.stop();
    camera = null;
    cameraScores = null;
    showCamera("camera off");
    return;
  }
  if (!window.confirm(CONSENT)) return;
  cameraStarting = true;
  showCamera("camera starting…");
  try {
    camera = await startCamera(onScores, () => {
      camera = null;
      cameraScores = null;
      showCamera("camera lost · click to retry");
      console.warn("The camera disconnected (unplugged, or Iriun dropped).");
    });
    showCamera("camera on · neutral");
  } catch (err) {
    showCamera("camera off");
    console.warn("Camera failed:", err);
    window.alert(`The camera couldn't start: ${err.message}`);
  } finally {
    cameraStarting = false;
  }
});
showCamera("camera off");

// Optional voice input: while live, chat hears what the mic hears; subtitles of it only
// if they're turned on in the profile (off by default).
const micButton = document.getElementById("mic");
const micLang = document.getElementById("mic-lang");
const subtitlesEl = document.getElementById("subtitles");
const voice = createVoiceBuffer();
const subtitles = createSubtitles();
let subtitlesOn = !locked && store.subtitles();
// The profile page in another tab can turn them on or off while the stream runs.
window.addEventListener("storage", () => {
  subtitlesOn = !locked && store.subtitles();
});
let speech = null; // {stop} while on
let shownSubtitles = "";
const MIC_CONSENT =
  "Turn on the microphone?\n\n" +
  "Chrome's speech recognition turns what you say into text, and it may send the audio " +
  "to Google's servers to do that. This game never records or saves your audio: only " +
  "the text is used. While you're live, chat hears it and reacts. Subtitles of it can be " +
  "turned on in your profile.\n\n" +
  "Turn it off any time with the same button.";

function showMic(text) {
  micButton.textContent = text;
  micButton.setAttribute("aria-pressed", String(Boolean(speech)));
}

function readLang() {
  try {
    return localStorage.getItem("witc.micLang") ?? SPEECH_LANGUAGES[0].code;
  } catch {
    return SPEECH_LANGUAGES[0].code;
  }
}

for (const { code, label } of SPEECH_LANGUAGES) micLang.append(new Option(label, code));
micLang.value = readLang();

function startMic() {
  try {
    speech = startSpeech({
      lang: micLang.value,
      onInterim: (text) => subtitles.interim(text, performance.now()),
      onFinal(text) {
        subtitles.final(text, performance.now());
        if (live) voice.push(text);
      },
      onError(err) {
        speech = null;
        showMic("mic off");
        window.alert(err.message);
      },
    });
    showMic("mic on");
  } catch (err) {
    speech = null;
    showMic("mic off");
    window.alert(err.message);
  }
}

function stopMic() {
  speech?.stop();
  speech = null;
  voice.clear();
  subtitles.clear();
  showMic("mic off");
}

micButton.addEventListener("click", () => {
  micButton.blur(); // so Space goes back to the game
  if (speech) return stopMic();
  if (window.confirm(MIC_CONSENT)) startMic();
});
micLang.addEventListener("change", () => {
  micLang.blur();
  try {
    localStorage.setItem("witc.micLang", micLang.value);
  } catch {
    // Not remembered; it still applies now.
  }
  if (speech) {
    speech.stop();
    startMic();
  }
});

/** Each step: a spoken message to chat if one is due, and the subtitles. */
function flushVoice() {
  const now = performance.now();
  const text = live ? voice.take(now) : null;
  if (text) {
    try {
      const result = bus.publish(createChatEvent(text, { spoken: true, scene: currentScene() }));
      if (result.ok) playerLines.set(result.event.id, result.event.text);
    } catch (err) {
      console.warn("Spoken message rejected:", err);
    }
  }
  const shown = subtitlesOn ? subtitles.current(now) : null;
  const key = shown ? `${shown.lines.join("\n")}|${shown.interim}` : "";
  if (key === shownSubtitles) return;
  shownSubtitles = key;
  subtitlesEl.hidden = !shown;
  if (!shown) return subtitlesEl.replaceChildren();
  const parts = shown.lines.map((line) => {
    const el = document.createElement("div");
    el.className = "heard";
    el.textContent = line;
    return el;
  });
  if (shown.interim) {
    const el = document.createElement("div");
    el.className = "hearing";
    el.textContent = shown.interim;
    parts.push(el);
  }
  subtitlesEl.replaceChildren(...parts);
}

micButton.hidden = locked;
micLang.hidden = locked;
if (!speechSupported()) {
  micButton.disabled = true;
  micButton.title = "Voice needs Chrome or Edge (speech recognition)";
  micLang.hidden = true;
}
showMic(speechSupported() ? "mic off" : "mic: needs Chrome");

// Sound: M or the top-bar button mutes (remembered in this browser).
const soundButton = document.getElementById("sound");
function showMute() {
  soundButton.textContent = sound.muted ? "sound off" : "sound on";
  soundButton.setAttribute("aria-pressed", String(!sound.muted));
}
soundButton.addEventListener("click", () => {
  sound.toggleMute();
  showMute();
  soundButton.blur(); // so Space goes back to the game
});
showMute();

// Enter jumps to the chat box; Escape gives the keyboard back to the game; F2 toggles
// the study panel; M mutes.
window.addEventListener("keydown", (event) => {
  sound.unlock();
  if (event.key === "F2") {
    event.preventDefault();
    study.toggle();
    return;
  }
  const typing = document.activeElement?.tagName === "INPUT";
  if (event.code === "KeyM" && !typing) {
    sound.toggleMute();
    showMute();
  } else if (event.key === "Enter" && !typing) {
    event.preventDefault();
    overlay.focusInput();
  } else if (event.key === "Escape" && typing) {
    document.activeElement.blur();
  }
});

// Go live / End stream. Each stream starts with fresh stats and is saved as it goes.
const liveButton = document.getElementById("live-toggle");
const livePill = document.getElementById("live-pill");

function showUptime() {
  livePill.textContent = live ? `LIVE ${formatUptime(Date.now() - liveSince)}` : "OFFLINE";
}
setInterval(() => live && showUptime(), 1000);

function showLive() {
  showChannel(document, profile, { live });
  overlay.setEnabled(live);
  liveButton.hidden = locked;
  livePill.hidden = locked;
  livePill.classList.toggle("on", live);
  showUptime();
  liveButton.textContent = live ? "End stream" : "Go live";
  liveButton.classList.toggle("secondary", live);
  const last = locked ? null : store.streams()[0];
  lastStream = last
    ? `Last stream: ${formatDuration(last.endedAt - last.startedAt)}, ` +
      `best wave ${last.bestWave}, +${last.followers} followers, $${last.donations} donated.`
    : null;
}

function goLive() {
  live = true;
  carriedOver = false;
  quiet.heard(Date.now());
  liveSince = Date.now();
  playerLines.clear();
  streamStats = stats.initial();
  hud.set(streamStats);
  if (!locked) {
    store.setLive(true);
    streamRecord = store.startStream(Date.now());
  }
  showLive();
  carryOver();
}

function endStream() {
  voice.clear(); // what was said after the end stays off chat
  hub.current?.instance.takeEvents(); // a run's last events stay off chat
  hub.quit();
  live = false;
  streamRecord = null;
  store.setLive(false);
  store.endStream(Date.now());
  showLive();
}

liveButton.addEventListener("click", () => {
  liveButton.blur(); // so Space goes back to the game
  if (live) endStream();
  else goLive();
});
if (live) liveSince = Date.now();
if (!locked) {
  store.setLive(live);
  if (live) streamRecord = store.startStream(Date.now());
  // Leaving the page (closing it, the nav, a reload) ends the stream: the game lives here.
  window.addEventListener("pagehide", () => {
    if (live) store.endStream(Date.now());
    store.setLive(false);
  });
}
showLive();

createGameLoop({ update, render }).start();
