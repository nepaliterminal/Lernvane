import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPair, SignJWT } from "jose";
import { signToken } from "../server/security.js";
import { firebaseSignupEmail } from "../server/firebase-account.js";
import { handleUsage } from "../server/usage.js";
import { usageWeek } from "../docs/usage.js";

const origin = "https://study.example";
const env = {
  CRAMLY_ADMIN_PASSWORD: "usage-test-admin",
  CRAMLY_ADMIN_EMAILS: "admin@example.test",
  CRAMLY_ADMIN_TOTP_SECRET: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
  CRAMLY_DATABASE_URL: "test-only",
  CRAMLY_SESSION_SECRET: "usage-test-only-secret-not-real-token",
  VITE_FIREBASE_PROJECT_ID: "usage-test",
  VITE_FIREBASE_API_KEY: "usage-test-public-key",
};
const signed = async (kind) =>
  "cramly_" +
  kind +
  "=" +
  (await signToken(
    kind,
    kind === "admin" ? { account: "owner-fixture", email: env.CRAMLY_ADMIN_EMAILS } : {},
    Date.now() + 60_000,
    env,
  ));
const post = (event, cookie, extra = {}) =>
  new Request(origin + "/api/usage?event=" + event, {
    method: "POST",
    headers: { origin, cookie, authorization: "Bearer fixture", ...extra },
  });
const read = (cookie, view) =>
  new Request(origin + "/api/usage" + (view ? "?view=" + view : ""), { headers: { cookie } });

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
  const response = await handleUsage(read(await signed("admin")), env, {
    db: { query: async () => { throw Error("Database unavailable"); } },
  });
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
  assert.deepEqual(writes, [["active", "2026-01-05"]]);
});

test("a signup needs a recently created Firebase account and only counts once in a browser", async () => {
  const now = new Date("2026-01-05T01:00:00Z");
  const writes = [];
  let lookups = 0;
  let createdAt = String(now.getTime() - 600_000);
  const deps = {
    now: () => now,
    verifySignup: async () => "new-signup@example.test",
    fetch: async (url, options) => {
      assert.equal(
        url.origin + url.pathname,
        "https://identitytoolkit.googleapis.com/v1/accounts:lookup",
      );
      assert.equal(url.searchParams.get("key"), env.VITE_FIREBASE_API_KEY);
      assert.equal(options.method, "POST");
      assert.deepEqual(JSON.parse(options.body), { idToken: "fixture" });
      lookups++;
      return Response.json({ users: [{ createdAt }] });
    },
    db: { query: async (_sql, values) => writes.push(values) },
  };
  const site = await signed("site");
  assert.equal(
    (await handleUsage(post("signups", site), env, deps)).status,
    403,
  );
  createdAt = String(now.getTime() + 1);
  assert.equal(
    (await handleUsage(post("signups", site), env, deps)).status,
    403,
  );
  createdAt = undefined;
  assert.equal(
    (await handleUsage(post("signups", site), env, deps)).status,
    403,
  );
  assert.deepEqual(writes, []);
  createdAt = String(now.getTime() - 30_000);
  const response = await handleUsage(post("signups", site), env, deps);
  assert.equal(response.status, 200);
  const marker = response.headers.get("set-cookie");
  assert.match(
    marker,
    /^cramly_usage_signup=1; Max-Age=600; .*HttpOnly; SameSite=Strict; Secure$/,
  );
  assert.equal(
    (
      await handleUsage(
        post("signups", site + "; " + marker.split(";")[0]),
        env,
        deps,
      )
    ).status,
    200,
  );
  assert.equal(lookups, 4);
  assert.deepEqual(writes, [
    ["signups", "2026-01-05"],
    ["new-signup@example.test", new Date(now.getTime() - 30_000)],
  ]);
  const withoutEmailTable = await handleUsage(post("signups", site), env, {
    ...deps,
    db: { query: async (sql) => {
      if (sql.includes("usage_signup_emails")) throw Error("Table not migrated");
    } },
  });
  assert.equal(withoutEmailTable.status, 200);
  const unavailable = await handleUsage(post("signups", site), env, {
    ...deps,
    fetch: async () => Response.json({}, { status: 500 }),
  });
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get("set-cookie"), null);
  assert.equal(writes.length, 2);
});

test("signup email comes from a project-verified Firebase token and supports password sign-ups", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const token = await new SignJWT({
    email: "Signup@EXAMPLE.test",
    firebase: { sign_in_provider: "password" },
    auth_time: Math.floor(Date.now() / 1000),
  }).setProtectedHeader({ alg: "RS256" }).setIssuedAt().setExpirationTime("5m")
    .setSubject("fixture").setAudience("usage-test")
    .setIssuer("https://securetoken.google.com/usage-test").sign(privateKey);
  assert.equal(await firebaseSignupEmail(token, "usage-test", publicKey), "signup@example.test");
  await assert.rejects(firebaseSignupEmail(token, "other-project", publicKey));
});

test("live reads reject ordinary site sessions and keep admin responses private", async () => {
  const readError = { db: { query: async () => { throw Error("Missing table"); } } };
  for (const view of ["online", "signup-emails"]) {
    assert.equal((await handleUsage(read(await signed("site"), view), env, readError)).status, 403);
    const response = await handleUsage(read(await signed("admin"), view), env, readError);
    assert.equal(response.status, 503);
    assert.match(response.headers.get("cache-control"), /private, no-store/);
  }
});

test("heartbeats require a same-origin signed-in request, valid UUID and rate capacity", async () => {
  const writes = [];
  const deps = {
    verify: async (token) => assert.equal(token, "fixture"),
    db: { query: async (_sql, values) => writes.push(values) },
  };
  const site = await signed("site");
  const tabId = "8e17a9a9-5649-4f77-9cec-7bd7475db4c7";
  const headers = { "x-cramly-tab": tabId };
  for (const [request, status] of [
    [post("heartbeat", site, { ...headers, origin: "https://elsewhere.example" }), 403],
    [post("heartbeat", "", headers), 401],
    [post("heartbeat", site, { ...headers, authorization: "Bearer invalid" }), 401],
    [post("heartbeat", site), 400],
  ]) {
    assert.equal((await handleUsage(request, env, deps)).status, status);
  }
  assert.equal((await handleUsage(post("heartbeat", site, headers), env, {
    ...deps, allowReport: () => false,
  })).status, 429);
  assert.deepEqual(writes, []);
  assert.equal((await handleUsage(post("heartbeat", site, headers), env, deps)).status, 204);
  assert.deepEqual(writes, [[tabId], undefined]);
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
