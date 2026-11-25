import { handleBilling } from "../server/billing.js";
export default { fetch: (request) => handleBilling(request) };
