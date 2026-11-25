import { handleCrams } from "../server/crams.js";
export default { fetch: (request) => handleCrams(request) };
