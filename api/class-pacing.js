import { handleClassPacing } from "../server/class-pacing.js";
export default { fetch: (request) => handleClassPacing(request) };
