import Stripe from "stripe";
import { PACKS } from "../src/cramCatalog.js";
import {
  CRAMS_BODY_LIMIT,
  CRAMS_WEBHOOK_BODY_LIMIT,
  readBoundedBytes,
  readBoundedText,
} from "./body-limit.js";
import { firebaseAccount } from "./billing.js";
import { sharedLimiter } from "./rate-limit.js";
import { configuration, sessions, privateHeaders } from "./security.js";
import { walletStore } from "./cram-store.js";
import { mutateWallet, summary, WalletError } from "./cram-economy.js";
import { verifiedPlan } from "./entitlements.js";

const allow = sharedLimiter({ prefix: "crams", limit: 20, windowMs: 60_000 });
const json = (value, status = 200) =>
  Response.json(value, { status, headers: privateHeaders() });
const stripeClient = (env) =>
  new Stripe(env.STRIPE_SECRET_KEY, { timeout: 8000, maxNetworkRetries: 1 });
export const sessionId = /^cs_(?:test_|live_)?[A-Za-z0-9]{1,220}$/;
function stripeConfigured(env) {
  return !!(env.STRIPE_SECRET_KEY && env.STRIPE_CRAMS_WEBHOOK_SECRET);
}
export function canTopUp(env) {
  return env.CRAMLY_TOPUPS_ENABLED === "true" && stripeConfigured(env);
}

// Both the authenticated return and signed webhook run this same transaction.
export async function fulfill(store, session, expectedAccount) {
  const { cramly_kind, cramly_pack } = session.metadata ?? {};
  const account = session.client_reference_id;
  if (
    cramly_kind !== "crams" ||
    session.mode !== "payment" ||
    typeof account !== "string" ||
    !/^[a-f0-9]{64}$/.test(account) ||
    (expectedAccount && account !== expectedAccount) ||
    !sessionId.test(session.id)
  )
    throw new WalletError("Not a crams payment for this account.", 403);
  const order = await store.order(session.id);
  if (
    !order ||
    order.account !== account ||
    order.pack !== cramly_pack ||
    session.currency !== "usd" ||
    session.amount_total !== order.cents
  )
    throw new WalletError(
      "Payment does not match the original crams order.",
      409,
    );
  if (session.status !== "complete" || session.payment_status !== "paid")
    throw new WalletError("Payment is not complete. No crams were added.", 409);
  return store.change(account, "stripe:" + session.id, (s) => {
    s.balance += order.units;
    return true;
  });
}

export async function handleCramsWebhook(
  request,
  env = process.env,
  deps = {},
) {
  if (request.method !== "POST") return json({ error: "POST required." }, 405);
  if (!env.CRAMLY_DATABASE_URL || !stripeConfigured(env))
    return json({ error: "Not configured." }, 503);
  const raw = await readBoundedBytes(request, CRAMS_WEBHOOK_BODY_LIMIT);
  if (raw === null) return json({ error: "Request too large." }, 413);
  const stripe = deps.stripe ?? stripeClient(env);
  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      raw,
      request.headers.get("stripe-signature"),
      env.STRIPE_CRAMS_WEBHOOK_SECRET,
    );
  } catch {
    return json({ error: "Invalid Stripe signature." }, 400);
  }
  if (
    ![
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
    ].includes(event.type) ||
    event.data.object.metadata?.cramly_kind !== "crams" ||
    event.data.object.payment_status !== "paid"
  )
    return json({ received: true });
  try {
    await fulfill(deps.store ?? walletStore(env), event.data.object);
    return json({ received: true });
  } catch {
    return json({ error: "Payment could not be credited." }, 503);
  }
}

export async function handleCrams(request, env = process.env, deps = {}) {
  if (
    !configuration(env).ready ||
    !env.CRAMLY_DATABASE_URL ||
    !env.VITE_FIREBASE_PROJECT_ID
  )
    return json({ error: "The crams wallet is not available yet." }, 503);
  const origin = new URL(request.url).origin;
  if (request.method !== "POST") return json({ error: "POST required." }, 405);
  if (
    request.headers.get("origin") !== origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return json({ error: "Use Lernvane to manage crams." }, 403);
  if (!(await sessions(request, env)).site)
    return json({ error: "Website sign-in required." }, 401);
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
    return json({ error: "Sign in with Google to use crams." }, 401);
  }
  const allowed = deps.allow
    ? await deps.allow(account)
    : await allow(account, env);
  if (!allowed)
    return json({ error: "Too many requests. Try again in a minute." }, 429);
  let body;
  try {
    const raw = await readBoundedText(request, CRAMS_BODY_LIMIT);
    if (raw === null) return json({ error: "Request too large." }, 413);
    body = JSON.parse(raw);
    if (!body || typeof body !== "object") throw Error();
  } catch {
    return json({ error: "Invalid wallet request." }, 400);
  }
  try {
    const store = deps.store ?? walletStore(env);
    const now = Date.now();
    if (body.action === "checkout") {
      if (!canTopUp(env))
        throw new WalletError("Top-ups are not available yet.", 503);
      const pack =
        typeof body.pack === "string" &&
        Object.hasOwn(PACKS, body.pack) &&
        PACKS[body.pack];
      if (
        !pack ||
        typeof body.id !== "string" ||
        !/^[\w-]{1,80}$/.test(body.id)
      )
        throw new WalletError("Invalid top-up.");
      // Do not accept payment when the wallet database or schema is unavailable.
      await store.read(account);
      const stripe = deps.stripe ?? stripeClient(env);
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          payment_method_types: ["card"],
          client_reference_id: account,
          line_items: [
            {
              price_data: {
                currency: "usd",
                unit_amount: pack.cents,
                product_data: {
                  name: pack.units.toLocaleString("en-US") + " Lernvane crams",
                },
              },
              quantity: 1,
            },
          ],
          metadata: { cramly_kind: "crams", cramly_pack: body.pack },
          success_url:
            origin + "/crams/return?session_id={CHECKOUT_SESSION_ID}",
          cancel_url: origin + "/crams/return",
        },
        { idempotencyKey: ["crams", account, body.pack, body.id].join("-") },
      );
      await store.recordOrder(session.id, account, body.pack, pack);
      return json({ url: session.url });
    }
    let wallet;
    if (body.action === "receipt") {
      if (
        !["tutor", "quiz"].includes(body.item) ||
        typeof body.id !== "string" ||
        !/^[\w-]{1,80}$/.test(body.id)
      )
        throw new WalletError("Invalid study receipt.");
      return json({
        paid: await store.hasReceipt(
          account,
          "spend:" + body.item + ":" + body.id,
        ),
      });
    }
    if (body.action === "spend" && ["tutor", "quiz"].includes(body.item))
      throw new WalletError("Extra AI requests are no longer sold for crams.");
    if (body.action === "status") wallet = await store.read(account);
    else if (body.action === "confirm") {
      if (
        !env.STRIPE_SECRET_KEY ||
        typeof body.id !== "string" ||
        !sessionId.test(body.id)
      )
        throw new WalletError("Invalid payment reference.");
      const stripe = deps.stripe ?? stripeClient(env);
      wallet = await fulfill(
        store,
        await stripe.checkout.sessions.retrieve(body.id),
        account,
      );
    } else {
      const earns =
        body.action === "quiz-finished" || body.action === "focus-finished";
      const plan = earns
        ? await verifiedPlan(request, account, env, deps.stripe, store)
        : "free";
      wallet = await mutateWallet(store, account, body, now, plan);
    }
    return json({
      ...summary(wallet, now),
      topUps: canTopUp(env),
      ...(wallet.bonus && { bonus: wallet.bonus }),
    });
  } catch (e) {
    if (e instanceof WalletError) return json({ error: e.message }, e.status);
    return json(
      { error: "Could not reach your wallet. Try again shortly." },
      503,
    );
  }
}
