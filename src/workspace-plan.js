export function workspacePlanLabel({
  demo = false, paidPlan = null, codeAccess = false, preview = false,
  billingLoading = false, billingError = false, maxCodeAccess = false,
} = {}) {
  if (demo) return "Demo · Free plan";
  if (paidPlan === "max") return "Max plan";
  if (maxCodeAccess) return "Max · access code";
  if (paidPlan === "pro") return "Pro subscription";
  if (codeAccess) return "Pro · this browser";
  if (preview) return "Pro preview";
  if (billingLoading) return "Checking plan…";
  if (billingError) return "Plan not verified";
  return "Free plan";
}

export function proAccessCodeStatus({
  codeExpiresAt,
  managed,
  billingLoading,
  billingError,
}) {
  if (codeExpiresAt === null || managed) return null;
  if (billingLoading || billingError) return "Active via access code";
  return "Active via access code; no subscription";
}
