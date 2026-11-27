import { handleAI } from "../server/ai.js";
export default { fetch: (request) => handleAI(request) };
