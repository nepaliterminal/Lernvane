import { isTrialLink, trialCampaign } from "./trial-link.js";
export async function billingRequest(action, user, plan = "pro") {
  if (!user) throw Error("Sign in with Google to manage your subscription.");
  const response = await fetch("/api/billing?" + new URLSearchParams({action, plan, ...(action === "checkout" && isTrialLink() ? {promo_campaign: trialCampaign} : {})}), {
    method: "POST",
    headers: { Authorization: "Bearer " + await user.getIdToken() },
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || "Billing is unavailable. Try again shortly.");
  return data;
}
