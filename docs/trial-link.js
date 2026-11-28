export const trialCampaign = "seven-days-free";
export function isTrialLink() {
  return new URLSearchParams(location.search).get("promo_campaign") === trialCampaign;
}
// Also embedded on the sign-in page. Keep this function self-contained.
export function recordTrialVisit() {
  try {
    const key = "cramly:trial-link-visitor";
    let visitor = localStorage.getItem(key);
    if (!visitor) {
      visitor = crypto.randomUUID();
      localStorage.setItem(key, visitor);
    }
    fetch("/api/trial-campaign", {method:"POST",headers:{"x-cramly-visit":visitor},keepalive:true}).catch(() => {});
  } catch { /* Studying still works with storage disabled. */ }
}
