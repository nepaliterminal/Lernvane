import test from "node:test";
import assert from "node:assert/strict";
import { handleSupport } from "../server/max-support.js";
import { signToken } from "../server/security.js";

const env = {
  CRAMLY_DATABASE_URL: "test",
  CRAMLY_SITE_PASSWORD: "visitor-password",
  CRAMLY_ADMIN_PASSWORD: "owner-password",
  CRAMLY_ADMIN_EMAILS: "admin@example.test",
  CRAMLY_ADMIN_TOTP_SECRET: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
  VITE_FIREBASE_PROJECT_ID: "test-project",
  CRAMLY_SESSION_SECRET: "local-test-only-session-secret-long-enough",
};
const origin = "https://study.example";
const run = (action, body, deps = {}, headers = {}) =>
  handleSupport(
    new Request(origin + "/api/max-support?action=" + action, {
      method: "POST",
      headers: { origin, ...headers },
      body: JSON.stringify(body),
    }),
    env,
    deps,
  );
test("priority support only queries the verified account", async () => {
  let params;
  const deps = {
    requireMax: async () => ({ account: "verified-account" }),
    db: {
      query: async (_sql, p) => {
        params = p;
        return { rows: [] };
      },
    },
  };
  assert.equal((await run("mine", { account: "ignored" }, deps)).status, 200);
  assert.deepEqual(params, ["verified-account"]);
  assert.equal((await run("send", { message: "  " }, deps)).status, 400);
  assert.equal(
    (await run("send", { message: "question", account: "ignored" }, deps))
      .status,
    409,
  );
  assert.equal(params[0], "verified-account");
  assert.equal(params[2], "question");
  assert.equal(params[3], null);
  const seen = "00000000-0000-4000-8000-000000000001";
  await run("send", { message: "follow-up", id: seen }, deps);
  assert.equal(params[3], seen);
  assert.equal(
    (
      await run(
        "mine",
        {},
        {
          requireMax: async () => ({
            response: new Response(null, { status: 403 }),
          }),
        },
      )
    ).status,
    403,
  );
});
test("only the signed-in owner can read or answer the support queue", async () => {
  const token = await signToken("admin", { account: "owner-fixture", email: env.CRAMLY_ADMIN_EMAILS }, Date.now() + 60000, env);
  const headers = { Cookie: "cramly_admin=" + token };
  const deps = { db: { query: async () => ({ rows: [] }) } };
  assert.equal((await run("queue", {}, deps)).status, 403);
  assert.equal((await run("reply", { message: "ok" }, deps)).status, 403);
  assert.equal(
    (
      await run("queue", {}, deps, {
        ...headers,
        origin: "https://different.example",
      })
    ).status,
    403,
  );
  assert.deepEqual(await (await run("queue", {}, deps, headers)).json(), {
    tickets: [],
  });
  assert.equal(
    (await run("reply", { id: "invalid", message: "answer" }, deps, headers))
      .status,
    400,
  );
  assert.equal(
    (
      await run(
        "reply",
        { id: "00000000-0000-4000-8000-000000000001", message: "answer" },
        deps,
        headers,
      )
    ).status,
    409,
  );
});
