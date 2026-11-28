import { handleTrialCampaign } from "../server/trial-campaign.js";
export default { fetch: request => handleTrialCampaign(request) };
