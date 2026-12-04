/**
 * quiet.js
 *
 * When to send the `quiet` event: after a random 20-40 s with nothing happening (no game
 * event, nothing said, no chat line), so chat talks among itself instead of going silent
 * (docs/service.md, "Quiet moments"). Plain state, no DOM, no timers of its own: the game
 * loop asks `due(now)` and tells it whenever something happens with `heard(now)`.
 *
 * The game decides this, not the service: the service never routes on timing, so the
 * same events still give the same chat. Never in the study or the bot (main.js).
 */

export const QUIET = Object.freeze({ minMs: 20_000, maxMs: 40_000 });

/**
 * @param {object} [opts]
 * @param {() => number} [opts.random] - In [0, 1); picks each wait.
 * @param {number} [opts.minMs]
 * @param {number} [opts.maxMs]
 */
export function createQuietTimer({
  random = Math.random,
  minMs = QUIET.minMs,
  maxMs = QUIET.maxMs,
} = {}) {
  let since = null; // when the silence started
  let wait = 0;

  const restart = (now) => {
    since = now;
    wait = minMs + random() * (maxMs - minMs);
  };

  return {
    /** Something happened (an event, a message, a chat line): the silence starts again. */
    heard(now) {
      restart(now);
    },
    /**
     * Whether to send `quiet` now. True at most once per silence: the wait starts again,
     * so a long silence gets a conversation every 20-40 s, not one every frame.
     * @param {number} now
     * @param {boolean} [allowed] - False while it shouldn't (offline, paused): the
     *   silence only counts from when it's allowed again.
     */
    due(now, allowed = true) {
      if (!allowed || since === null) {
        restart(now);
        return false;
      }
      if (now - since < wait) return false;
      restart(now);
      return true;
    },
  };
}
