export async function billingRequest(action, user) {
  if (!user) throw Error("Sign in with Google to manage your subscription.");
  const response = await fetch("/api/billing?action=" + action, {
    method: "POST",
    headers: { Authorization: "Bearer " + await user.getIdToken() },
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || "Billing is unavailable. Try again shortly.");
  return data;
}
