import { handleCramsWebhook } from "../server/crams.js";
export default { fetch: (request) => handleCramsWebhook(request) };
