import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { withRequestDatabase } from "../server/database.js";
import { handleSecurity, signToken } from "../server/security.js";
import { verifiedPlan } from "../server/entitlements.js";
import { requireMax } from "../server/max.js";

const env = {
  VITE_FIREBASE_PROJECT_ID: "test-project",
  CRAMLY_SITE_PASSWORD: "test-only-site-password",
  CRAMLY_ADMIN_PASSWORD: "test-only-admin-password",
  CRAMLY_ADMIN_EMAILS: "owner@example.test",
  CRAMLY_ADMIN_TOTP_SECRET: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
  CRAMLY_SESSION_SECRET: "test-only-signing-key-not-for-deployment-12345",
  CRAMLY_DATABASE_URL: "test-only",
  CRAMLY_MAX_CODES_ENABLED: "true",
};
const origin = "https://study.example";
const issue = { action: "generate", plan: "max", count: 2, days: 14, redeemDays: 7 };
const redeem = (code) => ({ action: "redeem", code });
const verify = async (token) => token;
const signed = async (kind, account) =>
  "cramly_" + kind + "=" + await signToken(kind, {
    account, ...(kind === "admin" && { email: env.CRAMLY_ADMIN_EMAILS }),
  }, Date.now() + 60_000, env);
const request = (body, cookie = "", token = "") => new Request(origin + "/api/security", {
  method: body ? "POST" : "GET",
  headers: {
    Origin: origin, Cookie: cookie, "Content-Type": "application/json",
    ...(token && { Authorization: "Bearer " + token }),
  },
  ...(body && { body: JSON.stringify(body) }),
});

test("Max code routes require the owner or the matching signed-in account", async () => {
  const forbiddenDB = () => assert.fail("database must not be reached");
  const call = (req, e = env) => withRequestDatabase(
    e, (scoped) => handleSecurity(req, scoped, undefined, verify), forbiddenDB,
  );
  const owner = await signed("admin", "owner");
  const user = await signed("site", "person");
  assert.equal((await call(request(issue, user))).status, 403);
  assert.equal((await call(request({ action: "revoke-max-code", id: randomUUID() }, user))).status, 403);
  assert.equal((await call(request(issue, owner, ""), { ...env, CRAMLY_MAX_CODES_ENABLED: "" })).status, 503);
  assert.equal((await call(request({ ...issue, days: 0 }, owner))).status, 400);
  const code = "LERNVANE-MAX-" + "a".repeat(48);
  assert.equal((await call(request(redeem(code)))).status, 401);
  assert.equal((await call(request(redeem(code), user, "different-account"))).status, 401);
  assert.equal((await call(request(redeem(code), user))).status, 401);
  assert.equal((await call(request(null, user, "different-account"))).status, 200);
});

test("a Max code is redeemable once, follows only its account, expires, and can be revoked", {
  skip: !process.env.CRAMLY_TEST_DATABASE_URL,
}, async () => {
  const config = { connectionString: process.env.CRAMLY_TEST_DATABASE_URL };
  const schema = "max_codes_" + randomUUID().replaceAll("-", "");
  const admin = new pg.Pool(config);
  const db = new pg.Pool({ ...config, options: "-c search_path=" + schema });
  const run = (fn) => withRequestDatabase(env, fn, () => ({
    query: (...args) => db.query(...args),
    connect: () => db.connect(),
    end: async () => {},
  }));
  const call = (req) => run((scoped) => handleSecurity(req, scoped, undefined, verify));
  const max = (req, account) => run((scoped) => verifiedPlan(req, account, scoped));
  try {
    await admin.query("CREATE SCHEMA " + schema);
    for (const file of ["admin-security.sql", "max-access-codes.sql"])
      await db.query(await readFile(new URL("../scripts/" + file, import.meta.url), "utf8"));
    const owner = await signed("admin", "owner");
    const alice = await signed("site", "alice");
    const bob = await signed("site", "bob");
    const generated = await call(request(issue, owner));
    assert.equal(generated.status, 200);
    const { codes: [a, b] } = await generated.json();
    assert.notEqual(a.code, b.code);
    assert.match(a.code, /^LERNVANE-MAX-[0-9a-f]{48}$/);
    const audit = await db.query("SELECT action, target FROM cramly_admin_audit");
    assert.deepEqual(audit.rows, [{ action: "generate_max_codes", target: a.id + ", " + b.id }]);
    const race = await Promise.all([call(request(redeem(a.code), alice, "alice")), call(request(redeem(a.code), bob, "bob"))]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 400]);
    const [winner, loser, winnerCookie, losingCookie] = race[0].ok
      ? ["alice", "bob", alice, bob] : ["bob", "alice", bob, alice];
    assert.equal(await max(request(null, winnerCookie), winner), "max");
    assert.equal(await max(request(null, losingCookie), loser), "free");
    const tools = () => run((scoped) => requireMax(request({}, winnerCookie, winner), scoped, { allow: async () => true, verify }));
    assert.equal((await tools()).account, winner);
    const grant = await (await call(request(null, await signed("site", winner), winner))).json();
    assert.ok(grant.maxCodeExpiresAt > Date.now());
    assert.equal((await (await call(request(null, winnerCookie, loser))).json()).maxCodeExpiresAt, undefined);
    const revoked = await call(request({ action: "revoke-max-code", id: a.id }, owner));
    assert.equal(revoked.status, 200);
    assert.equal((await tools()).response.status, 403);
    await db.query("UPDATE cramly_max_access_codes SET redeem_before = statement_timestamp() - interval '1 second' WHERE id = $1", [b.id]);
    assert.equal((await call(request(redeem(b.code), alice, "alice"))).status, 400);
    await db.query("UPDATE cramly_max_access_codes SET redeem_before = statement_timestamp() + interval '1 hour' WHERE id = $1", [b.id]);
    assert.equal((await call(request(redeem(b.code), alice, "alice"))).status, 200);
    await db.query("UPDATE cramly_max_access_codes SET access_until = statement_timestamp() - interval '1 second' WHERE id = $1", [b.id]);
    assert.equal(await max(request(null, alice), "alice"), "free");
    const legacy = await call(request({ ...issue, plan: "pro" }, owner));
    assert.match((await legacy.json()).codes[0].code, /^LERNVANE-PRO-/);
  } finally {
    await db.end();
    await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
    await admin.end();
  }
});
