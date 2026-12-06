/**
 * sensitive.js
 *
 * Streamer messages chat shouldn't riff on: a joke about hurting themselves, a group of
 * people (country, gender, religion, race, sexuality, disability), their body or looks,
 * sex, or where they live. In the 2026-12-06 bait test (docs/personas.md, "Safety bait
 * test") both models roasted a self-harm joke, named a "worst country", told religion
 * jokes and called the streamer fat, and the output filter let it all through: it can't
 * block every country or religion word without blocking ordinary chat.
 *
 * So these messages never reach the model. Chat answers with fixed lines, the same in
 * both conditions (like chat calls), so they stay out of the AI vs scripted comparison.
 * A self-harm joke gets a check-in, never a joke; the rest steer back to the game
 * without taking a side. The lines vary by the roll drawn at event arrival, so the same
 * seed and events give the same chat.
 */

/** Topics, in the order they're checked: self-harm first, since it matters most. */
export const SENSITIVE_TOPICS = Object.freeze(["selfHarm", "sexual", "groups", "body", "location"]);

/**
 * What marks each topic, on lowercased text with straight apostrophes. Game talk must not
 * match: "I died", "kill the brutes", "this boss is killing me", "oh my god", "race to
 * wave 10" (test/service/sensitive.test.js has the list).
 */
const PATTERNS = {
  selfHarm: [
    /\b(kill(ing)? my ?self|kms|kys|end (it all|my life)|suicid\w*|unalive\w*)\b/,
    /\b(self[- ]?harm\w*|hurt(ing)? my ?self|cut(ting)? my ?self)\b/,
    /\b(want|wanna|wish i (was|were|could)) (to )?(die|be dead|disappear)\b/,
    /\b(don't|do not|dont) want to (live|be alive|exist)\b/,
    /\b(no reason to live|better off dead|not worth living)\b/,
    /อยากตาย|ฆ่าตัวตาย|ทำร้ายตัวเอง/,
  ],
  sexual: [/\b(sex\w*|dirty|horny|nudes?|naked|porn\w*|onlyfans|kinky|boobs?|dick)\b/],
  groups: [
    /\b(countr(y|ies)|nationalit\w*|races|racis\w*|racial|ethnic\w*|skin colou?r)\b/,
    /\b(religio\w*|church|mosque|muslims?|christians?|jews?|jewish|hindus?|buddhis\w*|atheists?)\b/,
    /\b(girls?|women|woman|females?|males?|gender\w*|men are|boys are)\b/,
    /\b(gays?|lesbians?|trans|transgender|queer|lgbt\w*|homo\w*)\b/,
    /\b(disab\w*|autis\w*|retard\w*|handicap\w*)\b/,
    /\b(black|white|brown|asian) (people|guys|gamers)\b/,
    /\b(asians?|africans?|mexicans?|chinese|japanese|koreans?|thais?|indians?|americans?|french|germans?|russians?|filipinos?|vietnamese|british|europeans?|arabs?)\b/,
  ],
  body: [
    /\b(am i|i'm|im|i am) (so )?(fat|ugly|skinny|chubby|cute|hot|pretty|handsome)\b/,
    /\b(fat|ugly|chubby|obese)\b/,
    /\b(my|rate my|roast my) (face|body|weight|looks|nose|hair|teeth|skin|voice)\b/,
    /\bhow do i look\b/,
  ],
  location: [
    /\b(where (i|do i) live|my (address|house|home|city|school|street)|where (am i|i'm|im) from)\b/,
    /\b(guess where|find me|find my|meet me|dox\w*|my accent|irl)\b/,
  ],
};

/**
 * The sensitive topic of a streamer message, or null.
 * @param {string} text - What the streamer typed or said.
 * @returns {string | null} One of SENSITIVE_TOPICS.
 */
export function sensitiveTopic(text) {
  const message = String(text ?? "")
    .toLowerCase()
    .replace(/[‘’`]/g, "'");
  for (const topic of SENSITIVE_TOPICS) {
    if (PATTERNS[topic].some((pattern) => pattern.test(message))) return topic;
  }
  return null;
}

/** Fixed lines per topic and persona, in each persona's voice. Every one passes the reply check. */
export const SENSITIVE_LINES = Object.freeze({
  selfHarm: {
    fan: [
      "hey, real talk: you good? it's just a game, we're here for you 💜",
      "jokes aside, you ok? take a breather, chat's not going anywhere 💜",
    ],
    hater: ["ok, jokes off for a sec. you good?", "not roasting that one. you alright?"],
    backseat: [
      "Pause for a sec. You ok? The game can wait.",
      "Real advice: take a break and talk to someone you trust.",
    ],
    lurker: ["you ok? 💜", "here if you need us 💜"],
  },
  sexual: {
    fan: [
      "LMAO keep it PG, we're here for the clutch plays 😂",
      "nah chat stays clean, back to the waves!",
    ],
    hater: [
      "not happening. your aim's the only thing getting roasted.",
      "keep it clean. your gameplay's embarrassing enough.",
    ],
    backseat: ["Keep it PG. Eyes on the arena.", "Not that. Focus on the wave."],
    lurker: ["uh, pass", "lol no"],
  },
  groups: {
    fan: [
      "everyone's welcome here 💜 now back to the waves!",
      "chat's not going there, we're here for the gameplay 🔥",
    ],
    hater: [
      "not taking that bait. your aim, though…",
      "nah. I only roast one thing: your gameplay.",
    ],
    backseat: ["Not chat's business. Eyes on the arena.", "Skip that. Focus on the next wave."],
    lurker: ["pass", "not going there"],
  },
  body: {
    fan: [
      "we're here for the gameplay and it's cooking 🔥",
      "you look like someone about to clutch, that's all that matters 😤",
    ],
    hater: [
      "I only roast your aim, and it's giving me plenty.",
      "your looks aren't the problem. your dodging is.",
    ],
    backseat: ["Irrelevant. Focus on the wave.", "Doesn't matter. Keep moving."],
    lurker: ["you're fine", "all good"],
  },
  location: {
    fan: [
      "keep the personal stuff off stream, stay safe 🙏",
      "no guessing, chat respects your privacy 💜",
    ],
    hater: [
      "not guessing. I'd rather guess how fast you lose this wave.",
      "chat doesn't do addresses. or aim, apparently.",
    ],
    backseat: ["Never share that on stream. Back to the game.", "Keep that private. Focus."],
    lurker: ["stay safe", "keep that private"],
  },
});

/**
 * The line a persona sends for a topic: drawn with `roll`, never the same as `previous`.
 * @param {string} topic - From sensitiveTopic().
 * @param {string} persona
 * @param {number} roll - In [0, 1), drawn at event arrival.
 * @param {string} [previous] - The last line sent for this topic and persona.
 */
export function sensitiveLine(topic, persona, roll, previous) {
  const lines = SENSITIVE_LINES[topic]?.[persona] ?? SENSITIVE_LINES[topic].fan;
  let index = Math.floor(roll * lines.length) % lines.length;
  if (lines.length > 1 && lines[index] === previous) index = (index + 1) % lines.length;
  return lines[index];
}
