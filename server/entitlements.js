import { maxCodeExpiresAt } from "./max-codes.js";
import Stripe from "stripe";
import { readCookie, verifyToken } from "./security.js";

export function stripeClient(env) {
  return new Stripe(env.STRIPE_SECRET_KEY, {
    timeout: 8000,
    maxNetworkRetries: 1,
  });
}

export async function billingCustomer(request, account, env, stripe, store) {
  const hint = await verifyToken(
    "stripe-customer",
    readCookie(request, "cramly_billing"),
    env,
  );
  const retrieve = async (id) => {
    try {
      return await stripe.customers.retrieve(id);
    } catch (error) {
      if (error.code === "resource_missing") return { id, deleted: true };
      throw error;
    }
  };
  const hinted = hint?.account === account && (await retrieve(hint.customer));
  if (hinted && !hinted.deleted) return hinted;
  const [customer] = (
    await stripe.customers.search({
      query: "metadata['cramly_account']:'" + account + "'",
      limit: 1,
    })
  ).data;
  if (customer) return customer;
  if (store) {
    const { billingCustomerId } = await store.read(account);
    if (billingCustomerId && billingCustomerId !== hinted?.id)
      return retrieve(billingCustomerId);
  }
  return hinted;
}

function itemPlan(item, metadata, env) {
  const id = item.price?.id;
  if (!id) return null;
  if (
    id !== env.STRIPE_PRICE_ID &&
    (id === env.STRIPE_MAX_PRICE_ID || id === metadata?.cramly_max_price)
  )
    return "max";
  if (id === env.STRIPE_PRICE_ID || id === metadata?.cramly_pro_price)
    return "pro";
  return null;
}

export async function subscriptionState(
  customer,
  stripe,
  env,
  now = Date.now(),
) {
  const subs =
    customer && !customer.deleted
      ? (
          await stripe.subscriptions.list({
            customer: customer.id,
            status: "all",
            limit: 100,
          })
        ).data
      : [];
  const periods = { max: 0, pro: 0 };
  let managed = false;
  const renewable = [];
  for (const sub of subs) {
    if (["canceled", "incomplete_expired"].includes(sub.status)) continue;
    let matchedItems = 0;
    for (const item of sub.items.data) {
      const plan = itemPlan(item, sub.metadata, env);
      if (!plan) continue;
      managed = true;
      matchedItems++;
      const end = (sub.status === "trialing" ? sub.trial_end : item.current_period_end) * 1000;
      if (["active", "trialing"].includes(sub.status) && !sub.pause_collection && end > now)
        periods[plan] = Math.max(periods[plan], end);
    }
    if (
      matchedItems > 0 &&
      matchedItems === sub.items.data.length &&
      !sub.items.has_more &&
      ["active", "trialing", "past_due", "unpaid", "paused"].includes(sub.status)
    )
      renewable.push(sub);
  }
  const plan = periods.max ? "max" : periods.pro ? "pro" : "free";
  return {
    subs,
    renewable,
    status: {
      managed, plan, expiresAt: periods[plan] ?? 0,
      ...(renewable.length === 1 && renewable[0].cancel_at_period_end && { cancelScheduled: true }),
    },
  };
}

export async function verifiedPlan(request, account, env, stripe, store) {
  if (await maxCodeExpiresAt(env, account).catch(() => 0)) return "max";
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_PRICE_ID) return "free";
  const client = stripe ?? stripeClient(env);
  const customer = await billingCustomer(request, account, env, client, store);
  return (await subscriptionState(customer, client, env)).status.plan;
}
