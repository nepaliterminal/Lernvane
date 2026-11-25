import { handleSupport } from "../server/max-support.js";
export default { fetch: (request) => handleSupport(request) };
