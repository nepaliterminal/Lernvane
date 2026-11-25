import { handleStudyGroups } from "../server/study-groups.js";
export default { fetch: (request) => handleStudyGroups(request) };
