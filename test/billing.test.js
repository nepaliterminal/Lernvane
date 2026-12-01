import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import {
  billingLimiter,
  firebaseAccount,
  handleBilling,
} from "../server/billing.js";
import { signToken } from "../server/security.js";
import { requireMax } from "../server/max.js";
import { verifiedPlan } from "../server/entitlements.js";
import { protect } from "../server/gate.js";

const origin = "https://study.example";
const env = {
  CRAMLY_SITE_PASSWORD: "test-only-visitor-password",
  CRAMLY_ADMIN_PASSWORD: "test-only-admin-password",
  CRAMLY_SESSION_SECRET: "test-only-signing-key-not-for-deployment-12345",
  STRIPE_SECRET_KEY: "test-fixture",
  STRIPE_PRICE_ID: "price_fixture",
  STRIPE_MAX_PRICE_ID: "price_max",
  VITE_FIREBASE_PROJECT_ID: "test-project",
};
const account = "fixture-account";
const site =
  "cramly_site=" + (await signToken("site", { account }, Date.now() + 60000, env));

test("Max checkout validates a separate monthly price, never a client price or second subscription", async () => {
  const { f, call, stripe } = fixture();
  const code = await signToken("pro", { days: 1, account }, Date.now() + 60000, env);
  const max = "checkout&plan=max";
  assert.equal((await call("checkout&plan=price_bad")).status, 400);
  assert.equal(
    (await call(max, { config: { ...env, STRIPE_MAX_PRICE_ID: "" } })).status,
    503,
  );
  assert.equal(
    (await call(max, { cookie: site + "; cramly_pro=" + code })).status,
    200,
  );
  const params = f.creates[0].params;
  assert.deepEqual(params.line_items, [
    { price: env.STRIPE_MAX_PRICE_ID, quantity: 1 },
  ]);
  assert.deepEqual(params.subscription_data.metadata, {
    cramly_max_price: env.STRIPE_MAX_PRICE_ID,
  });
  stripe.prices.retrieve = async () => ({
    unit_amount: 599,
    active: true,
    currency: "usd",
  });
  assert.equal((await call(max)).status, 503);
  f.customers.push({ id: "cus_fixture" });
  f.subs.push({
    status: "active",
    items: {
      data: [
        { price: { id: env.STRIPE_PRICE_ID }, current_period_end: 3000000000 },
      ],
    },
  });
  assert.equal((await call(max)).status, 409);
});

test("Max APIs use the verified account and paid period, not a Pro grant, browser plan or return link", async () => {
  const { f, stripe, call } = fixture();
  f.customers.push({ id: "cus_fixture" });
  const item = {
    price: { id: env.STRIPE_MAX_PRICE_ID },
    current_period_end: 3000000000,
  };
  const sub = {
    status: "active",
    items: { data: [item] },
    metadata: { cramly_max_price: item.price.id },
  };
  f.subs.push(sub);
  const check = (headers = {}, config = env) =>
    requireMax(
      new Request(origin + "/api/example?plan=max", {
        method: "POST",
        headers: {
          origin,
          cookie: site,
          authorization: "Bearer fixture",
          ...headers,
        },
      }),
      config,
      { verify: async () => account, stripe },
    );
  assert.deepEqual(await check(), { account });
  assert.equal((await (await call("status")).json()).plan, "max");
  assert.deepEqual(
    await check({}, { ...env, STRIPE_MAX_PRICE_ID: "rotated" }),
    { account },
  );
  assert.equal((await check({ cookie: "" })).response.status, 401);
  assert.equal(
    (await check({ origin: "https://example.net" })).response.status,
    403,
  );
  assert.equal((await check({ authorization: "" })).response.status, 401);
  sub.status = "past_due";
  assert.equal((await check()).response.status, 403);
  sub.status = "active";
  item.current_period_end = 1;
  assert.equal((await check()).response.status, 403);
  item.current_period_end = 3000000000;
  item.price.id = env.STRIPE_PRICE_ID;
  assert.equal((await check()).response.status, 403);
});

test("first reward on another device gets Max before Stripe search indexes Checkout's customer", async () => {
  const wallet = {};
  const store = {
    read: async () => wallet,
    change: async (key, _event, apply) => {
      assert.equal(key, account);
      apply(wallet);
    },
  };
  const { call, f, stripe } = fixture(store);
  const config = { ...env, CRAMLY_DATABASE_URL: "fixture" };
  assert.equal((await call("checkout&plan=max", { config })).status, 200);
  f.subs = [
    {
      status: "active",
      items: {
        data: [
          {
            price: { id: env.STRIPE_MAX_PRICE_ID },
            current_period_end: 3000000000,
          },
        ],
      },
    },
  ];
  assert.equal(
    await verifiedPlan(new Request(origin), account, config, stripe, store),
    "max",
  );
  assert.equal((await call("checkout", { config })).status, 409);
});

test("a removed wallet customer can resubscribe without reusing the deleted customer creation", async () => {
  const wallet = { billingCustomerId: "cus_removed" };
  const store = {
    read: async () => wallet,
    change: async (_a, _e, apply) => apply(wallet),
  };
  const { stripe, call } = fixture(store);
  stripe.customers.retrieve = async (id) => ({ id, deleted: true });
  stripe.customers.create = async (_params, options) => {
    assert.ok(options.idempotencyKey.endsWith("-cus_removed"));
    return { id: "cus_fixture" };
  };
  const config = { ...env, CRAMLY_DATABASE_URL: "fixture" };
  assert.equal((await (await call("status", { config })).json()).plan, "free");
  assert.equal((await call("checkout&plan=max", { config })).status, 200);
  assert.equal(wallet.billingCustomerId, "cus_fixture");
});

function fixture(store) {
  const allowRequest = billingLimiter();
  const f = {
    customers: [],
    subs: [],
    last: [],
    creates: [],
    portals: [],
    updates: [],
    searches: 0,
  };
  const price = {
    id: env.STRIPE_PRICE_ID,
    active: true,
    currency: "usd",
    unit_amount: 599,
    recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
  };
  const stripe = {
    customers: {
      retrieve: async (id) => ({ id }),
      search: async (args) => {
        assert.equal(
          args.query,
          "metadata['cramly_account']:'" + account + "'",
        );
        f.searches++;
        return { data: f.customers };
      },
      create: async (params, options) => {
        assert.deepEqual(params, { metadata: { cramly_account: account } });
        assert.ok(options.idempotencyKey);
        return { id: "cus_fixture" };
      },
    },
    subscriptions: {
      update: async (id, params) => {
        f.updates.push({ id, params });
        Object.assign(f.subs.find((sub) => sub.id === id), params);
      },
      list: async (args) => {
        assert.equal(args.customer, "cus_fixture");
        assert.equal(args.price, undefined);
        return { data: f.subs };
      },
    },
    prices: {
      retrieve: async (id) =>
        id === env.STRIPE_MAX_PRICE_ID
          ? { ...price, id, unit_amount: 1199 }
          : price,
    },
    checkout: {
      sessions: {
        list: async () => ({ data: f.last }),
        create: async (params, options) => {
          f.creates.push({ params, options });
          return { url: "https://checkout.stripe.com/example" };
        },
      },
    },
    billingPortal: {
      sessions: {
        create: async (params) => {
          f.portals.push(params);
          return { url: "https://billing.stripe.com/example" };
        },
      },
    },
  };
  async function call(
    action,
    { cookie = site, headers = {}, method = "POST", config = env } = {},
  ) {
    return handleBilling(
      new Request(origin + "/api/billing?action=" + action, {
        method,
        headers: {
          origin,
          cookie,
          authorization: "Bearer fixture",
          ...headers,
        },
      }),
      config,
      {
        stripe,
        store,
        allowRequest,
        verify: async (t) => {
          assert.equal(t, "fixture");
          return account;
        },
      },
    );
  }
  return { f, call, price, stripe };
}

test("excess billing requests stop before Stripe and the window resets", async () => {
  const { call, f } = fixture();
  for (let i = 0; i < 20; i++) assert.equal((await call("status")).status, 200);
  assert.equal((await call("status")).status, 429);
  assert.equal(f.searches, 20);
  const allow = billingLimiter();
  for (let i = 0; i < 20; i++) assert.ok(allow("student", 0));
  assert.ok(
    !allow("student", 1) &&
      allow("another student", 1) &&
      allow("student", 60000),
  );
});

test("verifies Google and password accounts for this Firebase project", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const issue = provider => new SignJWT({
    firebase: { sign_in_provider: provider },
    auth_time: Math.floor(Date.now() / 1000),
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .setSubject("fixture-user")
    .setAudience("project")
    .setIssuer("https://securetoken.google.com/project")
    .sign(privateKey);
  const token = await issue("google.com");
  assert.equal(await firebaseAccount(await issue("password"), "project", publicKey), await firebaseAccount(token, "project", publicKey));
  await assert.rejects(firebaseAccount(await issue("anonymous"), "project", publicKey));
  assert.match(
    await firebaseAccount(token, "project", publicKey),
    /^[a-f0-9]{64}$/,
  );
  await assert.rejects(firebaseAccount(token, "other-project", publicKey));
});

test("billing requires configuration, a website session, same-origin POST and a verified ID token", async () => {
  const { f, call } = fixture();
  assert.equal(
    (await call("checkout", { config: { ...env, STRIPE_SECRET_KEY: "" } }))
      .status,
    503,
  );
  assert.equal((await call("checkout", { cookie: "" })).status, 401);
  assert.equal((await call("checkout", { method: "GET" })).status, 405);
  assert.equal(
    (await call("checkout", { headers: { origin: "https://other.example" } }))
      .status,
    403,
  );
  assert.equal(
    (await call("checkout", { headers: { authorization: "" } })).status,
    401,
  );
  assert.equal(f.searches, 0);
});

test("trial campaign attribution belongs to first-time subscription checkouts", async () => {
  const { call, f, price } = fixture();
  const action = "checkout&promo_campaign=seven-days-free";
  assert.equal((await call(action)).status, 200);
  assert.equal(f.creates[0].params.subscription_data.trial_period_days, 7);
  assert.equal(f.creates[0].params.subscription_data.metadata.promo_campaign, "seven-days-free");
  f.subs = [{ id: "sub_previous", status: "canceled", items: { data: [{price}] } }];
  assert.equal((await call(action)).status, 200);
  assert.equal(f.creates.at(-1).params.subscription_data.metadata.promo_campaign, undefined);
});

test("hosted checkout uses the server price, a reusable session and account-bound return lookup", async () => {
  const { f, call, price } = fixture();
  const result = await call("checkout");
  assert.equal(result.status, 200);
  const hint = result.headers.get("set-cookie");
  assert.match(hint, /HttpOnly; SameSite=Strict; Secure/);
  const [{ params, options }] = f.creates;
  assert.deepEqual(params.line_items, [{ price: price.id, quantity: 1 }]);
  assert.equal(params.subscription_data.metadata.cramly_pro_price, price.id);
  assert.equal(params.subscription_data.trial_period_days, undefined);
  assert.equal(params.mode, "subscription");
  assert.equal(params.customer, "cus_fixture");
  assert.equal(params.success_url, origin + "/billing/return");
  assert.ok(options.idempotencyKey);
  assert.deepEqual(
    await (
      await call("status", { cookie: site + "; " + hint.split(";")[0] })
    ).json(),
    { managed: false, expiresAt: 0, plan: "free" },
  );
  assert.equal(f.searches, 1);
  f.last = [
    {
      status: "open",
      metadata: { cramly_price: price.id, cramly_trial_days: "0" },
      url: "https://checkout.stripe.com/resume",
    },
  ];
  assert.match((await (await call("checkout")).json()).url, /resume$/);
  assert.equal(f.creates.length, 1);
  f.last = [];
  price.unit_amount = 600;
  assert.equal((await call("checkout")).status, 503);
  assert.equal(f.creates.length, 1);
});

test("paid access renews and lapses with Stripe, and overdue subscribers can manage but not buy twice", async () => {
  const { f, call, price } = fixture();
  f.customers.push({ id: "cus_fixture" });
  let periodEnd = Math.ceil(Date.now() / 1000) + 3600;
  const item = { price, current_period_end: periodEnd };
  const sub = { id: "sub_fixture", status: "active", items: { data: [item] } };
  f.subs.push(sub);
  assert.deepEqual(await (await call("status")).json(), {
    expiresAt: periodEnd * 1000,
    plan: "pro",
    managed: true,
  });
  sub.status = "trialing";
  sub.trial_end = periodEnd - 30;
  assert.equal((await (await call("status")).json()).expiresAt, sub.trial_end * 1000);
  assert.equal((await (await call("status")).json()).plan, "pro");
  sub.trial_end = 1;
  assert.equal((await (await call("status")).json()).plan, "free");
  sub.status = "active";
  item.current_period_end = ++periodEnd;
  assert.equal(
    (await (await call("status")).json()).expiresAt,
    periodEnd * 1000,
  );
  for (const status of ["past_due", "incomplete", "unpaid", "paused"]) {
    sub.status = status;
    assert.deepEqual(await (await call("status")).json(), {
      expiresAt: 0,
      plan: "free",
      managed: true,
    });
    assert.equal((await call("checkout")).status, 409);
  }
  assert.equal((await call("portal")).status, 200);
  assert.equal(f.portals[0].customer, "cus_fixture");
  sub.status = "canceled";
  assert.deepEqual(await (await call("status")).json(), {
    expiresAt: 0,
    plan: "free",
    managed: false,
  });
  assert.equal((await call("checkout")).status, 200);
  assert.equal(f.creates.at(-1).params.subscription_data.trial_period_days, undefined);
});

test("an active code blocks an accidental purchase, and a return link alone grants nothing", async () => {
  const { call, f } = fixture();
  const codeGrant = await signToken(
    "pro",
    { days: 1, account },
    Date.now() + 60000,
    env,
  );
  assert.equal(
    (await call("checkout", { cookie: site + "; cramly_pro=" + codeGrant }))
      .status,
    409,
  );
  assert.equal(f.creates.length, 0);
  const otherAccountGrant = await signToken(
    "pro",
    { days: 1, account: "other-account" },
    Date.now() + 60000,
    env,
  );
  assert.equal(
    (await call("checkout", { cookie: site + "; cramly_pro=" + otherAccountGrant }))
      .status,
    200,
  );
  assert.equal(f.creates.length, 1);
  const page = await protect(new Request(origin + "/billing/return"), env);
  assert.match(await page.text(), /Continue to Lernvane Plans/);
  assert.equal(page.headers.has("set-cookie"), false);
  assert.equal((await call("portal")).status, 404);
});

test("price rotation preserves existing access and portal while unrelated plans do not grant Pro", async () => {
  const { call, f } = fixture();
  f.customers = [{ id: "cus_fixture" }];
  const sub = {
    id: "sub_old",
    status: "active",
    items: {
      data: [{ price: { id: "price_old" }, current_period_end: 3000000000 }],
    },
  };
  f.subs = [sub];
  assert.deepEqual(await (await call("status")).json(), {
    expiresAt: 0,
    plan: "free",
    managed: false,
  });
  sub.metadata = { cramly_pro_price: "price_old" };
  f.last = [
    {
      status: "complete",
      subscription: sub.id,
      metadata: { cramly_price: "price_old" },
    },
  ];
  assert.deepEqual(await (await call("status")).json(), {
    expiresAt: 3000000000000,
    plan: "pro",
    managed: true,
  });
  assert.equal((await call("portal")).status, 200);
  assert.equal((await call("checkout")).status, 409);
  sub.status = "canceled";
  assert.equal((await call("checkout")).status, 200);
});

test("only a matching Lernvane subscription can be set to end at renewal", async () => {
  const { f, call, price } = fixture();
  f.customers.push({ id: "cus_fixture" });
  assert.equal((await call("cancel")).status, 409);
  const periodEnd = Math.ceil(Date.now() / 1000) + 3600;
  const item = { price, current_period_end: periodEnd };
  const sub = { id: "sub_fixture", status: "active", items: { data: [item] } };
  const unrelated = { ...item, price: { ...price, id: "price_unrelated" } };
  f.subs.push({ ...sub, id: "sub_other", items: { data: [unrelated] } });
  f.subs.push(sub);
  sub.items.data.push(unrelated);
  assert.equal((await call("cancel")).status, 409);
  assert.deepEqual(f.updates, []);
  sub.items.data.pop();

  assert.deepEqual(await (await call("cancel")).json(), { cancelScheduled: true });
  assert.deepEqual(await (await call("cancel")).json(), { cancelScheduled: true });
  assert.deepEqual(f.updates, [
    { id: "sub_fixture", params: { cancel_at_period_end: true } },
  ]);
  assert.deepEqual(await (await call("status")).json(), {
    expiresAt: periodEnd * 1000,
    plan: "pro",
    managed: true,
    cancelScheduled: true,
  });
});
