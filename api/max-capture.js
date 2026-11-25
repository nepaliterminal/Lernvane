import { handleCapture } from "../server/max-capture.js";
export const maxDuration = 120;
export default { fetch: (request) => handleCapture(request) };
