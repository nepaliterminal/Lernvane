import {
  billingCustomer,
  stripeClient,
  subscriptionState,
} from "./entitlements.js";
import { createHash } from "node:crypto";
import { walletStore } from "./cram-store.js";
import { jwtVerify, createRemoteJWKSet } from "jose";
import {
  configuration,
  sessions,
  privateHeaders,
  signToken,
} from "./security.js";

const googleKeys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);

export async function firebaseAccount(token, project, keys = googleKeys) {
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ["RS256"],
    issuer: "https://securetoken.google.com/" + project,
    audience: project,
    requiredClaims: ["exp", "iat", "sub", "auth_time"],
  });
  const now = Math.floor(Date.now() / 1000);
  if (
    typeof payload.sub !== "string" ||
    !payload.sub ||
    payload.sub.length > 128 ||
    payload.iat > now ||
    !Number.isInteger(payload.auth_time) ||
    payload.auth_time > now ||
    payload.firebase?.sign_in_provider !== "google.com"
  )
    throw Error("Invalid account");
  return createHash("sha256")
    .update(project + ":" + payload.sub)
    .digest("hex");
}

const json = (value, status = 200) =>
  Response.json(value, { status, headers: privateHeaders() });

export function billingLimiter() {
  const accounts = new Map();
  let resetAt = 0;
  return (account, now = Date.now()) => {
    if (now >= resetAt) {
      accounts.clear();
      resetAt = now + 60000;
    }
    const count = accounts.get(account) ?? 0;
    if (count >= 20 || (!count && accounts.size >= 10000)) return false;
    accounts.set(account, count + 1);
    return true;
  };
}
const allowRequest = billingLimiter();

export async function handleBilling(request, env = process.env, deps = {}) {
  if (
    !configuration(env).ready ||
    !env.STRIPE_SECRET_KEY ||
    !env.STRIPE_PRICE_ID ||
    !env.VITE_FIREBASE_PROJECT_ID
  )
    return json(
      {
        error:
          "Subscriptions aren’t available yet. You can still use an access code.",
      },
      503,
    );
  if (request.method !== "POST") return json({ error: "POST required." }, 405);
  const origin = new URL(request.url).origin;
  if (
    request.headers.get("origin") !== origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return json({ error: "Use Cramly to manage billing." }, 403);
  const auth = await sessions(request, env);
  if (!auth.site)
    return json({ error: "Enter the website password first." }, 401);
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S{1,8192})$/)?.[1];
  let account;
  try {
    if (!token) throw Error();
    account = await (deps.verify ?? firebaseAccount)(
      token,
      env.VITE_FIREBASE_PROJECT_ID,
    );
  } catch {
    return json(
      { error: "Sign in with Google to manage your subscription." },
      401,
    );
  }
  const params = new URL(request.url).searchParams;
  const action = params.get("action");
  const plan = params.get("plan") ?? "pro";
  if (!["pro", "max"].includes(plan))
    return json({ error: "Unknown subscription plan." }, 400);
  const priceId =
    plan === "max" ? env.STRIPE_MAX_PRICE_ID : env.STRIPE_PRICE_ID;
  if (
    action === "checkout" &&
    (!priceId || (plan === "max" && priceId === env.STRIPE_PRICE_ID))
  )
    return json({ error: "This monthly plan is unavailable." }, 503);
  if (!["status", "checkout", "portal", "cancel"].includes(action))
    return json({ error: "Unknown billing action." }, 400);
  if (!(deps.allowRequest ?? allowRequest)(account))
    return json(
      { error: "Too many billing requests. Try again in a minute." },
      429,
    );
  const stripe = deps.stripe ?? stripeClient(env);
  try {
    // Metadata is written only by this server. Never match customers by an email or ID supplied by the browser.
    const store = env.CRAMLY_DATABASE_URL && (deps.store ?? walletStore(env));
    let customer = await billingCustomer(request, account, env, stripe, store);
    const codeCoversPlan = auth.pro && plan === "pro";
    if (
      (!customer || customer.deleted) &&
      action === "checkout" &&
      !codeCoversPlan
    ) {
      customer = await stripe.customers.create(
        { metadata: { cramly_account: account } },
        {
          idempotencyKey: ["cramly-customer", account, customer?.id]
            .filter(Boolean)
            .join("-"),
        },
      );
    }
    const { subs, renewable, status } = await subscriptionState(customer, stripe, env);
    if (action === "status") return json(status);
    if (action === "cancel") {
      if (renewable.length !== 1)
        return json({ error: "Open Manage subscription to review your Stripe subscriptions." }, 409);
      const [subscription] = renewable;
      if (!subscription.cancel_at_period_end)
        await stripe.subscriptions.update(subscription.id, { cancel_at_period_end: true });
      return json({ cancelScheduled: true });
    }
    const returnUrl = origin + "/billing/return";
    if (action === "portal") {
      if (!customer || !status.managed)
        return json({ error: "No subscription to manage." }, 404);
      const portal = await stripe.billingPortal.sessions.create({
        customer: customer.id,
        return_url: returnUrl,
        configuration: env.STRIPE_PORTAL_CONFIGURATION_ID,
      });
      return json({ url: portal.url });
    }
    if (status.managed || codeCoversPlan)
      return json(
        {
          error:
            "You already have Pro access or an existing subscription. Refresh Plans.",
        },
        409,
      );
    // Persist the trusted ID before returning Checkout: another device can
    // earn a reward before Stripe's customer search index has caught up.
    if (plan === "max" && store)
      await store.change(account, null, (wallet) => {
        if (wallet.billingCustomerId === customer.id) return false;
        wallet.billingCustomerId = customer.id;
        return true;
      });
    const cents = plan === "max" ? 1199 : 599;
    const price = await stripe.prices.retrieve(priceId);
    if (
      !price.active ||
      price.currency !== "usd" ||
      price.unit_amount !== cents ||
      price.recurring?.interval !== "month" ||
      price.recurring.interval_count !== 1 ||
      price.recurring.usage_type !== "licensed" ||
      price.transform_quantity
    )
      return json({ error: "The selected monthly price is unavailable." }, 503);
    const [last] = (
      await stripe.checkout.sessions.list({ customer: customer.id, limit: 1 })
    ).data;
    if (last?.status === "open" && last.metadata?.cramly_price === price.id)
      return json({ url: last.url });
    if (last?.status === "open" && last.metadata?.cramly_price)
      await stripe.checkout.sessions.expire(last.id);
    // A concurrent checkout (including one just completed) must not create a second subscription.
    if (
      last?.status === "complete" &&
      last.metadata?.cramly_price &&
      !subs.some((s) => s.id === last.subscription)
    )
      return json(
        { error: "Your payment is being checked. Refresh Plans shortly." },
        409,
      );
    const checkout = await stripe.checkout.sessions.create(
      {
        mode: "subscription",
        customer: customer.id,
        payment_method_types: ["card"],
        line_items: [{ price: price.id, quantity: 1 }],
        metadata: { cramly_price: price.id },
        subscription_data: {
          metadata: { ["cramly_" + plan + "_price"]: price.id },
        },
        success_url: returnUrl,
        cancel_url: returnUrl,
      },
      {
        idempotencyKey: [
          "cramly-checkout",
          customer.id,
          last?.id ?? "first",
        ].join("-"),
      },
    );
    // Search indexing is asynchronous; remember just this customer's ID for the return from Checkout.
    const token = await signToken(
      "stripe-customer",
      { account, customer: customer.id },
      Date.now() + 86400000,
      env,
    );
    const response = json({ url: checkout.url });
    response.headers.set(
      "Set-Cookie",
      "cramly_billing=" +
        token +
        "; Path=/api; Max-Age=86400; HttpOnly; SameSite=Strict" +
        (origin.startsWith("https:") ? "; Secure" : ""),
    );
    return response;
  } catch {
    return json(
      { error: "Could not reach Stripe billing. Try again shortly." },
      502,
    );
  }
}
