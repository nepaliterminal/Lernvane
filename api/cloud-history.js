import { handleCloudHistory } from "../server/cloud-history.js";
export default { fetch: (request) => handleCloudHistory(request) };
