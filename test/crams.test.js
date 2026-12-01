import test from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { emptyWallet, mutateWallet, summary } from "../server/cram-economy.js";
import {
  idleTimer,
  toggleTimer,
  finishTimer,
  withoutTimer,
} from "../src/focus-timer.js";
import { localDay } from "../src/learning.js";
import { fulfill, handleCrams, handleCramsWebhook } from "../server/crams.js";
import { protect } from "../server/gate.js";
import { signToken } from "../server/security.js";
import { extraAI } from "../src/cramUsage.js";
import {
  chargeStudyResult,
  clearPaidResults,
  whenPurchasesIdle,
  resultKey,
} from "../src/paidStudy.js";

const DAY = 86400000;
const account = "a".repeat(64);
const other = "b".repeat(64);

test("paid output is recoverable by the original account after navigation, sign-out or a lost debit response", async () => {
  for (const output of [
    { kind: "tutor", question: "why?", reply: "because" },
    { kind: "quiz", quiz: { title: "Review", questions: [{}] } },
  ]) {
    const records = new Map();
    const storage = { setItem: (k, v) => records.set(k, JSON.parse(v)) };
    const id = "one";
    await assert.rejects(
      chargeStudyResult(
        storage,
        account,
        id,
        output,
        async () => {
          assert.deepEqual(records.get(resultKey(account, id)).output, output);
          throw Error("Account changed after server debit");
        },
        () => {},
      ),
    );
    assert.equal(records.get(resultKey(account, id)).paid, false);
    assert.equal(records.has(resultKey(other, id)), false);
    let debits = 0;
    await assert.rejects(
      chargeStudyResult(
        {
          setItem() {
            throw Error("full");
          },
        },
        account,
        id,
        output,
        async () => debits++,
        () => {},
      ),
    );
    assert.equal(debits, 0);
  }
});

test("workspace reset refuses an in-flight debit and clears only its own results after delivery", async () => {
  const records = new Map([
    [resultKey(other, "keep"), "keep"],
    [resultKey(account, "old"), "old"],
  ]);
  const storage = {
    get length() {
      return records.size;
    },
    key: (i) =>
      (records.size % 2 ? [...records.keys()].reverse() : [...records.keys()])[
        i
      ],
    getItem: (k) => records.get(k) ?? null,
    setItem: (k, v) => records.set(k, v),
    removeItem: (k) => records.delete(k),
  };
  await chargeStudyResult(
    storage,
    account,
    "pending",
    { kind: "tutor" },
    async () => {
      await assert.rejects(
        async () =>
          whenPurchasesIdle(account, () => clearPaidResults(storage, account)),
        /Wait/,
      );
    },
    () => {},
  );
  assert.equal(
    JSON.parse(storage.getItem(resultKey(account, "pending"))).paid,
    true,
  );
  await whenPurchasesIdle(account, () => clearPaidResults(storage, account));
  assert.deepEqual([...records], [[resultKey(other, "keep"), "keep"]]);
});
test("extra AI asks before spending and never debits failed, local, or empty quiz output", async () => {
  const debits = [];
  const debit = (args) => debits.push(args);
  assert.equal(
    extraAI("essay", 500, () => true, debit),
    null,
  );
  assert.throws(() => extraAI("tutor", 4, () => true, debit), /need 5/);
  assert.throws(() => extraAI("quiz", 500, () => false, debit), /Canceled/);
  const settle = extraAI(
    "quiz",
    10,
    (text) => {
      assert.match(text, /10 crams/);
      return true;
    },
    debit,
  );
  await settle(false);
  await settle(true, false);
  assert.equal(debits.length, 0);
  await settle(true);
  await settle(true);
  assert.equal(debits[0].item, "quiz");
  assert.equal(debits[0].id, debits[1].id);
});
const origin = "https://study.example";
const env = {
  CRAMLY_SITE_PASSWORD: "test-only-visitor-password",
  CRAMLY_ADMIN_PASSWORD: "test-only-admin-password",
  CRAMLY_SESSION_SECRET: "test-only-signing-key-not-for-deployment-12345",
  STRIPE_SECRET_KEY: "test-fixture",
  CRAMLY_TOPUPS_ENABLED: "true",
  STRIPE_CRAMS_WEBHOOK_SECRET: "fixture-signing-secret",
  CRAMLY_DATABASE_URL: "fixture",
  VITE_FIREBASE_PROJECT_ID: "fixture",
};
const cookie =
  "cramly_site=" + (await signToken("site", {}, Date.now() + 60000, env));
const session = {
  id: "cs_test_example",
  status: "complete",
  mode: "payment",
  payment_status: "paid",
  client_reference_id: account,
  metadata: { cramly_kind: "crams", cramly_pack: "pocket" },
  currency: "usd",
  amount_total: 199,
};

function fixture() {
  const wallets = new Map(),
    orders = new Map(),
    receipts = new Set(),
    created = [];
  const store = {
    async read(id) {
      return structuredClone(
        wallets.get(id) ?? { ...emptyWallet(), version: 0 },
      );
    },
    async change(id, event, apply) {
      const w = await this.read(id);
      if (!(event && receipts.has(id + event)) && apply(w)) {
        w.version++;
        wallets.set(id, w);
        if (event) receipts.add(id + event);
      }
      return w;
    },
    async recordOrder(id, account, pack, { units, cents }) {
      orders.set(id, { account, pack, units, cents });
    },
    async order(id) {
      return orders.get(id);
    },
  };
  const deps = {
    store,
    allow: () => true,
    verify: async (t) => {
      assert.equal(t, "student");
      return account;
    },
    stripe: {
      checkout: {
        sessions: {
          create: async (params, opts) => {
            created.push({ params, opts });
            return { id: session.id, url: "https://checkout.stripe.com/test" };
          },
          retrieve: async (id) => {
            assert.equal(id, session.id);
            return session;
          },
        },
      },
    },
  };
  function call(body, headers = {}, config = env) {
    return handleCrams(
      new Request(origin + "/api/crams", {
        method: "POST",
        headers: {
          origin,
          cookie,
          authorization: "Bearer student",
          ...headers,
        },
        body: JSON.stringify(body),
      }),
      config,
      deps,
    );
  }
  const act = (body, now = DAY) => mutateWallet(store, account, body, now);
  return { store, created, deps, call, act };
}
test("top-up requires site + Google auth, same origin and configured fulfillment", async () => {
  const { call, created } = fixture();
  const body = { action: "checkout", pack: "pocket", id: "one" };
  for (const [headers, status] of [
    [{ cookie: "" }, 401],
    [{ authorization: "" }, 401],
    [{ origin: "https://other.example" }, 403],
  ]) {
    assert.equal((await call(body, headers)).status, status);
  }
  for (const key of [
    "CRAMLY_DATABASE_URL",
    "STRIPE_SECRET_KEY",
    "STRIPE_CRAMS_WEBHOOK_SECRET",
    "CRAMLY_TOPUPS_ENABLED",
  ]) {
    assert.equal((await call(body, {}, { ...env, [key]: "" })).status, 503);
  }
  assert.equal((await call({ ...body, pack: "bogus" })).status, 400);
  assert.equal(created.length, 0);
});

test("staging the database and webhook leaves checkout off until explicitly enabled", async () => {
  const { call, created } = fixture();
  for (const value of [undefined, "false", "1", "TRUE"]) {
    const staged = { ...env, CRAMLY_TOPUPS_ENABLED: value };
    const status = await call({ action: "status" }, {}, staged);
    assert.equal(status.status, 200);
    assert.equal((await status.json()).topUps, false);
    assert.equal(
      (
        await call(
          { action: "checkout", pack: "pocket", id: "before-launch" },
          {},
          staged,
        )
      ).status,
      503,
    );
  }
  assert.equal(created.length, 0);
});

test("one-time checkout snapshots the server's exact pack; return and webhook share a receipt", async () => {
  const { call, created, store } = fixture();
  for (const [pack, cents] of [
    ["stack", 499],
    ["pocket", 199],
  ]) {
    const response = await call({
      action: "checkout",
      id: "click",
      pack,
      amount: 1,
      units: 80000,
      account: other,
    });
    assert.equal(response.status, 200);
    const { params, opts } = created.at(-1);
    assert.equal(params.mode, "payment");
    assert.equal(params.client_reference_id, account);
    assert.equal(params.line_items[0].price_data.unit_amount, cents);
    assert.match(params.success_url, /\{CHECKOUT_SESSION_ID\}/);
    assert.ok(opts.idempotencyKey);
    assert.equal(params.subscription_data, undefined);
  }
  assert.equal((await store.read(account)).balance, 0);
  assert.equal(
    (await (await call({ action: "confirm", id: session.id })).json()).balance,
    500,
  );
  assert.equal((await fulfill(store, session)).balance, 500);
  assert.equal((await store.read(other)).balance, 0);
});
test("rejects unrelated, cross-account, unpaid, altered or missing orders", async () => {
  const { store } = fixture();
  await store.recordOrder(session.id, account, "pocket", {
    cents: 199,
    units: 500,
  });
  await assert.rejects(fulfill(store, session, other));
  for (const change of [
    { id: "cs_test_unknown" },
    { metadata: {} },
    { status: "open" },
    { payment_status: "unpaid" },
    { amount_total: 1 },
    { currency: "eur" },
    { mode: "subscription" },
    { client_reference_id: other },
  ]) {
    await assert.rejects(fulfill(store, { ...session, ...change }));
  }
  assert.equal((await store.read(account)).balance, 0);
});
test("public webhook requires the raw Stripe signature and ignores other Checkouts", async () => {
  const { store } = fixture();
  const stripe = new Stripe("test-fixture");
  await store.recordOrder(session.id, account, "pocket", {
    cents: 199,
    units: 500,
  });
  async function send(
    object,
    valid = true,
    type = "checkout.session.completed",
  ) {
    const body = JSON.stringify({ type, data: { object } });
    const sig = stripe.webhooks.generateTestHeaderString({
      payload: body,
      secret: env.STRIPE_CRAMS_WEBHOOK_SECRET,
    });
    const req = new Request(origin + "/api/crams-webhook", {
      method: "POST",
      headers: { "stripe-signature": valid ? sig : "bad" },
      body,
    });
    assert.equal(await protect(req, env), null);
    return handleCramsWebhook(
      req,
      { ...env, CRAMLY_TOPUPS_ENABLED: "false" },
      { store, stripe },
    );
  }
  assert.equal((await send(session, false)).status, 400);
  assert.equal(
    (await send({ ...session, mode: "subscription", metadata: {} })).status,
    200,
  );
  assert.equal(
    (await send({ ...session, payment_status: "unpaid" })).status,
    200,
  );
  assert.equal((await store.read(account)).balance, 0);
  assert.equal((await send(session)).status, 200);
  assert.equal(
    (await send(session, true, "checkout.session.async_payment_succeeded"))
      .status,
    200,
  );
  assert.equal((await store.read(account)).balance, 500);
});
test("Stripe return is public and allows only opaque session IDs, never direct credit", async () => {
  const html = async (id) =>
    (
      await protect(
        new Request(
          origin + "/crams/return?session_id=" + encodeURIComponent(id),
        ),
        env,
      )
    ).text();
  assert.match(await html(session.id), /\/\?crams=cs_test_example/);
  assert.doesNotMatch(await html("https://evil.example"), /evil.example/);
});
async function completeQuiz(act, id, now = DAY) {
  const start = await act({ action: "quiz-start", id }, now);
  if (!start.attempt || start.bonus.status !== "question") return start;
  return act(
    {
      action: "quiz-finished",
      id,
      token: start.bonus.token,
      answer: start.attempt.answer,
    },
    now,
  );
}

test("quiz credit requires a live account-bound bonus question and a correct answer", async () => {
  const { act, store, call } = fixture();
  const id = "q";
  await assert.rejects(act({ action: "quiz-finished", id }));
  const start = await act({ action: "quiz-start", id });
  const finish = {
    action: "quiz-finished",
    id,
    token: start.bonus.token,
    answer: start.attempt.answer,
  };
  await assert.rejects(mutateWallet(store, other, finish, DAY));
  await assert.rejects(act({ ...finish, id: "different" }));
  await assert.rejects(act(finish, DAY + 600000));
  assert.equal((await act({ ...finish, answer: -1 })).balance, 0);
  await assert.rejects(act(finish));
  assert.equal((await store.read(account)).lastDay, null);
  const issued = await (await call({ action: "quiz-start", id })).json();
  assert.deepEqual(Object.keys(issued.bonus).sort(), [
    "prompt",
    "status",
    "token",
  ]);
  assert.equal(issued.attempt, undefined);
  assert.equal(
    (await (await call({ action: "status" })).json()).bonus,
    undefined,
  );
});
test("quiz rewards are bounded by account and UTC day; consecutive study earns one bonus", async () => {
  const { act, store } = fixture();
  for (const id of ["q1", "q1", "q2", "q3", "q4"]) await completeQuiz(act, id);
  assert.equal((await store.read(account)).balance, 15);
  await completeQuiz(act, "q1", 2 * DAY);
  assert.equal((await store.read(account)).balance, 25);
  assert.equal((await store.read(account)).streak, 2);
  assert.equal((await store.read(other)).balance, 0);
});
test("a 10-minute lazy mode focus earns its minutes", async () => {
  const { act } = fixture();
  await act({ action: "focus-start", id: "lazy", minutes: 10 });
  const finish = (t) =>
    act({ action: "focus-finished", id: "lazy" }, DAY + t * 60000);
  await assert.rejects(finish(9));
  assert.equal((await finish(10)).balance, 10);
});
test("focus rewards require elapsed server time, only the active timer, and cap daily minutes", async () => {
  const { act } = fixture();
  await act({ action: "focus-start", id: "old", minutes: 15 });
  await assert.rejects(
    act({ action: "focus-start", id: "bad", minutes: 100000 }),
  );
  await act({ action: "focus-start", id: "first", minutes: 50 });
  const finish = (id, t) =>
    act({ action: "focus-finished", id }, DAY + t * 60000);
  await assert.rejects(finish("first", 49));
  assert.equal((await finish("old", 50)).balance, 0);
  assert.equal((await finish("first", 50)).balance, 50);
  assert.equal((await finish("first", 50)).balance, 50);
  await act(
    { action: "focus-start", id: "next", minutes: 25 },
    DAY + 50 * 60000,
  );
  assert.equal((await finish("next", 75)).balance, 60);
});

test("reopening a timer credits its finish date locally but claims crams against today's server cap", async () => {
  const { act, store } = fixture();
  const start = Date.UTC(2026, 10, 25, 12);
  const reopen = start + DAY;
  const id = "study-one";
  await act({ action: "focus-start", id, minutes: 25 }, start);
  const timer = toggleTimer({ ...idleTimer(), rewardId: id }, start);
  const recovered = JSON.parse(
    JSON.stringify({ sessions: [], focusTimer: timer }),
  );
  const done = finishTimer(recovered, timer.deadline, reopen);
  assert.deepEqual(done.sessions, [
    { id: "timer:" + timer.deadline, date: localDay(new Date(timer.deadline)), minutes: 25 },
  ]);
  assert.equal(done.pendingFocusReward, id);
  assert.equal(done.focusTimer.rewardId, undefined);
  assert.equal(withoutTimer(done).pendingFocusReward, undefined);
  const serverDay = Math.floor(reopen / DAY);
  await store.change(account, null, (s) => {
    s.lastDay = serverDay;
    s.focusMinutes = 55;
    return true;
  });
  for (const claim of [
    "no-server-start",
    done.pendingFocusReward,
    done.pendingFocusReward,
  ]) {
    await act({ action: "focus-finished", id: claim }, reopen);
  }
  const wallet = await store.read(account);
  assert.equal(wallet.focusMinutes, 60);
  assert.equal(wallet.balance, 5);
  assert.equal(wallet.lastDay, serverDay);
});

test("only a server-verified future Max plan doubles study rewards", async () => {
  const { store } = fixture();
  const act = (plan) => (body, time) =>
    mutateWallet(
      store,
      account,
      { ...body, plan: "max", multiplier: 999 },
      time,
      plan,
    );
  assert.equal((await completeQuiz(act("free"), "quiz")).balance, 5);
  assert.equal((await completeQuiz(act("max"), "quiz", 2 * DAY)).balance, 25);
});
test("purchases reject overdrafts and replays; freeze bridges one day only", async () => {
  const { act, store } = fixture();
  const spend = (item, id) => act({ action: "spend", item, id, cost: 0 });
  await assert.rejects(spend("forest", "none"));
  assert.throws(() => spend("__proto__", "none"));
  await store.change(account, null, (s) => {
    s.balance = 130;
    return true;
  });
  await spend("forest", "1");
  await spend("forest", "2");
  await spend("tutor", "3");
  await spend("tutor", "3");
  await spend("quiz", "4");
  await spend("freeze", "5");
  await spend("freeze", "6");
  assert.equal((await store.read(account)).balance, 5);
  assert.deepEqual((await store.read(account)).themes, ["forest"]);
  await completeQuiz(act, "quiz", DAY);
  const next = await completeQuiz(act, "quiz", 3 * DAY);
  assert.equal(next.freeze, false);
  assert.equal(next.streak, 2);
  assert.equal(summary(next, 5 * DAY).streak, 0);
  assert.equal((await completeQuiz(act, "quiz", 5 * DAY)).streak, 1);
});
