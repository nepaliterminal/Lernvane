import { handleAI } from "../server/ai.js";
export const maxDuration = 60;
export default { fetch: (request) => handleAI(request) };
