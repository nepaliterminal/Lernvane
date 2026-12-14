import { maxCodesEnabled } from "./max-codes.js";
import { firebaseAccount } from "./billing.js";
import { verifiedPlan } from "./entitlements.js";
import { walletStore } from "./cram-store.js";
import { sharedLimiter } from "./rate-limit.js";
import { configuration, privateHeaders, sessions } from "./security.js";

const allow = sharedLimiter({ prefix: "max", limit: 20, windowMs: 60_000 });
const deny = (error, status) => ({
  response: Response.json({ error }, { status, headers: privateHeaders() }),
});

export async function requireMax(request, env = process.env, deps = {}) {
  if (
    !configuration(env).ready ||
    !env.VITE_FIREBASE_PROJECT_ID ||
    (!env.STRIPE_SECRET_KEY && !maxCodesEnabled(env))
  )
    return deny("Max verification is unavailable.", 503);
  if (request.method !== "POST") return deny("POST required.", 405);
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return deny("Use Lernvane to access Max tools.", 403);
  if (!(await sessions(request, env)).site)
    return deny("Website sign-in required.", 401);
  let account;
  try {
    const token = request.headers
      .get("authorization")
      ?.match(/^Bearer (\S{1,8192})$/)?.[1];
    if (!token) throw Error();
    account = await (deps.verify ?? firebaseAccount)(
      token,
      env.VITE_FIREBASE_PROJECT_ID,
    );
  } catch {
    return deny("Sign in with Google to use Max tools.", 401);
  }
  const allowed = deps.allow
    ? await deps.allow(account)
    : await allow(account, env);
  if (!allowed)
    return deny("Too many requests. Try again shortly.", 429);
  try {
    const store = env.CRAMLY_DATABASE_URL && (deps.store ?? walletStore(env));
    if (
      (await verifiedPlan(request, account, env, deps.stripe, store)) === "max"
    )
      return { account };
    return deny("Active Lernvane Max access is required.", 403);
  } catch {
    return deny("Could not verify Max access. Try again shortly.", 503);
  }
}
