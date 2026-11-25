import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import {
  billingLimiter,
  firebaseAccount,
  handleBilling,
} from "../server/billing.js";
import { signToken } from "../server/security.js";
import { protect } from "../server/gate.js";

const origin = "https://study.example";
const env = {
  CRAMLY_SITE_PASSWORD: "test-only-visitor-password",
  CRAMLY_ADMIN_PASSWORD: "test-only-admin-password",
  CRAMLY_SESSION_SECRET: "test-only-signing-key-not-for-deployment-12345",
  STRIPE_SECRET_KEY: "test-fixture",
  STRIPE_PRICE_ID: "price_fixture",
  VITE_FIREBASE_PROJECT_ID: "test-project",
};
const site =
  "cramly_site=" + (await signToken("site", {}, Date.now() + 60000, env));
const account = "fixture-account";

function fixture() {
  const allowRequest = billingLimiter();
  const f = {
    customers: [],
    subs: [],
    last: [],
    creates: [],
    portals: [],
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
      list: async (args) => {
        assert.equal(args.customer, "cus_fixture");
        assert.equal(args.price, undefined);
        return { data: f.subs };
      },
    },
    prices: { retrieve: async () => price },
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
        allowRequest,
        verify: async (t) => {
          assert.equal(t, "fixture");
          return account;
        },
      },
    );
  }
  return { f, call, price };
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

test("verifies a signed Google account token for this Firebase project", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const token = await new SignJWT({
    firebase: { sign_in_provider: "google.com" },
    auth_time: Math.floor(Date.now() / 1000),
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .setSubject("fixture-user")
    .setAudience("project")
    .setIssuer("https://securetoken.google.com/project")
    .sign(privateKey);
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

test("hosted checkout uses the server price, a reusable session and account-bound return lookup", async () => {
  const { f, call, price } = fixture();
  const result = await call("checkout");
  assert.equal(result.status, 200);
  const hint = result.headers.get("set-cookie");
  assert.match(hint, /HttpOnly; SameSite=Strict; Secure/);
  const [{ params, options }] = f.creates;
  assert.deepEqual(params.line_items, [{ price: price.id, quantity: 1 }]);
  assert.equal(params.subscription_data.metadata.cramly_pro_price, price.id);
  assert.equal(params.mode, "subscription");
  assert.equal(params.customer, "cus_fixture");
  assert.equal(params.success_url, origin + "/billing/return");
  assert.ok(options.idempotencyKey);
  assert.deepEqual(
    await (
      await call("status", { cookie: site + "; " + hint.split(";")[0] })
    ).json(),
    { managed: false, expiresAt: 0 },
  );
  assert.equal(f.searches, 1);
  f.last = [
    {
      status: "open",
      metadata: { cramly_price: price.id },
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
    managed: true,
  });
  item.current_period_end = ++periodEnd;
  assert.equal(
    (await (await call("status")).json()).expiresAt,
    periodEnd * 1000,
  );
  for (const status of ["past_due", "incomplete", "unpaid", "paused"]) {
    sub.status = status;
    assert.deepEqual(await (await call("status")).json(), {
      expiresAt: 0,
      managed: true,
    });
    assert.equal((await call("checkout")).status, 409);
  }
  assert.equal((await call("portal")).status, 200);
  assert.equal(f.portals[0].customer, "cus_fixture");
  sub.status = "canceled";
  assert.deepEqual(await (await call("status")).json(), {
    expiresAt: 0,
    managed: false,
  });
  assert.equal((await call("checkout")).status, 200);
});

test("an active code blocks an accidental purchase, and a return link alone grants nothing", async () => {
  const { call, f } = fixture();
  const codeGrant = await signToken(
    "pro",
    { days: 1 },
    Date.now() + 60000,
    env,
  );
  assert.equal(
    (await call("checkout", { cookie: site + "; cramly_pro=" + codeGrant }))
      .status,
    409,
  );
  assert.equal(f.creates.length, 0);
  const page = await protect(new Request(origin + "/billing/return"), env);
  assert.match(await page.text(), /Continue to Cramly Plans/);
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
    managed: true,
  });
  assert.equal((await call("portal")).status, 200);
  assert.equal((await call("checkout")).status, 409);
  sub.status = "canceled";
  assert.equal((await call("checkout")).status, 200);
});
