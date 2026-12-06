import { test } from "node:test";
import assert from "node:assert/strict";
import { typeInDelay, TYPE_IN, NO_TYPING } from "../../src/ui/chatOverlay.js";

test("whole replies pop in at once by default", () => {
  assert.equal(typeInDelay("that wave clear was CLEAN", NO_TYPING), 0);
});

test("typed in, if turned on: long replies faster so they never drag", () => {
  assert.equal(typeInDelay("gg", TYPE_IN), TYPE_IN.msPerChar);
  const long = "x".repeat(200);
  assert.equal(typeInDelay(long, TYPE_IN) * long.length, TYPE_IN.maxMs);
  assert.equal(typeInDelay("", TYPE_IN), 0);
  assert.equal(typeInDelay("gg", { msPerChar: 0, maxMs: 1000 }), 0, "0 turns typing off");
});
