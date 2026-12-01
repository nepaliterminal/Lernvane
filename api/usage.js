import { handleUsage } from "../server/usage.js";

export default { fetch: (request) => handleUsage(request) };
