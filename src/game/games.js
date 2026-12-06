/**
 * games.js
 *
 * The games in the hub, in the order they're shown. To add a game, write a module with
 * the interface in hub.js (src/game/shooter/index.js is the example), add it here, and
 * add any new events it sends to the catalog (src/events/schema.js).
 */

import { waveSurvival } from "./shooter/index.js";
import { darkHouse } from "./horror/index.js";
import { justChatting } from "./base/index.js";

export const GAMES = Object.freeze([waveSurvival, darkHouse, justChatting]);

/**
 * The hub for the study's links (`?session=`) and the bot: only the game the study
 * measures. The Dark House and Just Chatting are extras outside the study.
 */
export const STUDY_GAMES = Object.freeze([waveSurvival]);
