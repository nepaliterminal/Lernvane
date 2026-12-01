import assert from "node:assert/strict";
import test from "node:test";
import { signToken } from "../server/security.js";
import { handleUsage } from "../server/usage.js";
import { usageWeek } from "../src/usage-week.js";

const origin = "https://study.example";
const env = {
  CRAMLY_ADMIN_PASSWORD: "usage-test-admin",
  CRAMLY_SESSION_SECRET: "usage-test-only-secret-not-real-token",
  VITE_FIREBASE_PROJECT_ID: "usage-test",
};
const signed = async (kind) =>
  "cramly_" +
  kind +
  "=" +
  (await signToken(kind, {}, Date.now() + 60_000, env));
const post = (event, cookie, extra = {}) =>
  new Request(origin + "/api/usage?event=" + event, {
    method: "POST",
    headers: { origin, cookie, authorization: "Bearer fixture", ...extra },
  });
const read = (cookie) =>
  new Request(origin + "/api/usage", { headers: { cookie } });

test("usage weeks roll over on Monday UTC, including across New Year's", () => {
  assert.equal(usageWeek(new Date("2026-01-04T23:59:59Z")), "2025-12-29");
  assert.equal(usageWeek(new Date("2026-01-05T00:00:00Z")), "2026-01-05");
});

test("usage reports are owner-only, uncached and fail softly without storage", async () => {
  assert.equal((await handleUsage(read(""), env)).status, 403);
  assert.equal(
    (await handleUsage(read(await signed("site")), env)).status,
    403,
  );
  const response = await handleUsage(read(await signed("admin")), env);
  assert.equal(response.status, 503);
  assert.match(response.headers.get("cache-control"), /private, no-store/);
});

test("usage writes require same-origin Firebase sign-in and only store aggregate parameters", async () => {
  const writes = [];
  const deps = {
    now: () => new Date("2026-01-05T00:00:00Z"),
    verify: async (token) => {
      assert.equal(token, "fixture");
      return "account-identity-never-written";
    },
    db: { query: async (_sql, values) => writes.push(values) },
  };
  const site = await signed("site");
  for (const [request, status] of [
    [post("active", site, { origin: "https://elsewhere.example" }), 403],
    [post("active", ""), 401],
    [post("active", site, { authorization: "" }), 401],
    [post("active", site, { authorization: "Bearer invalid" }), 401],
    [post("invites", site), 400],
  ]) {
    assert.equal((await handleUsage(request, env, deps)).status, status);
  }
  assert.deepEqual(writes, []);
  const response = await handleUsage(post("active", site), env, deps);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { week: "2026-01-05" });
  const marker = response.headers.get("set-cookie");
  assert.match(
    marker,
    /^cramly_usage_week=2026-01-05;.*HttpOnly; SameSite=Strict/,
  );
  assert.equal(
    (
      await handleUsage(
        post("active", site + "; " + marker.split(";")[0]),
        env,
        deps,
      )
    ).status,
    200,
  );
  assert.equal(
    (await handleUsage(post("signups", site), env, deps)).status,
    200,
  );
  assert.deepEqual(writes, [
    ["active", "2026-01-05"],
    ["signups", "2026-01-05"],
  ]);
});

test("usage reports have a per-instance rate limit with no identity storage", async () => {
  const site = await signed("site");
  let writes = 0;
  const deps = {
    now: () => new Date("2026-01-05T14:00:00Z"),
    verify: async () => {},
    db: { query: async () => writes++ },
  };
  for (let i = 0; i < 60; i++) {
    assert.equal(
      (await handleUsage(post("active", site), env, deps)).status,
      200,
    );
  }
  assert.equal(
    (await handleUsage(post("active", site), env, deps)).status,
    429,
  );
  assert.equal(writes, 60);
});
