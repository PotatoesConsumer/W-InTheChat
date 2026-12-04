import { test } from "node:test";
import assert from "node:assert/strict";
import { createQuietTimer, QUIET } from "../../src/game/quiet.js";
import { GAME_EVENTS, IMPORTANCE, createGameEvent } from "../../src/events/schema.js";

test("quiet comes after 20-40 s of nothing, then again after another wait", () => {
  const timer = createQuietTimer({ random: () => 0.5 }); // waits 30 s
  assert.equal(timer.due(0), false, "starts counting");
  assert.equal(timer.due(29_999), false);
  assert.equal(timer.due(30_000), true);
  assert.equal(timer.due(30_001), false, "once per silence");
  assert.equal(timer.due(60_000), true, "a long silence gets another one");
  assert.deepEqual(QUIET, { minMs: 20_000, maxMs: 40_000 });
});

test("anything happening starts the silence again; offline or paused doesn't count", () => {
  const timer = createQuietTimer({ random: () => 0 }); // waits 20 s
  timer.heard(0);
  timer.heard(15_000); // an event, a message or a chat line
  assert.equal(timer.due(30_000), false);
  assert.equal(timer.due(35_000), true);

  timer.heard(40_000);
  assert.equal(timer.due(100_000, false), false, "paused for a minute");
  assert.equal(timer.due(110_000), false, "counts from when it's allowed again");
  assert.equal(timer.due(120_000), true);
});

test("the quiet event: valid, major, optional, no stats", () => {
  assert.equal(GAME_EVENTS.quiet.importance, IMPORTANCE.MAJOR);
  assert.equal(GAME_EVENTS.quiet.optional, true, "never in the evaluation set");
  assert.equal(createGameEvent("quiet", { scene: "playing" }).name, "quiet");
});
