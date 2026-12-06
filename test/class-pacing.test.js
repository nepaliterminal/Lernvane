import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { handleClassPacing, pacingBodyLimit } from "../server/class-pacing.js";
import { handleUsage } from "../server/usage.js";
import { usageWeek } from "../docs/usage.js";
import { classWeek, unitWeeks, validStartDate } from "../src/class-pacing.js";

const origin = "https://study.example";
const env = {
  VITE_FIREBASE_PROJECT_ID: "pacing-test",
  VITE_FIREBASE_API_KEY: "pacing-test-public-key",
};
const deps = {
  sessions: async () => ({ site: true }),
  verify: async (token) => token,
};
const unavailable = {
  code: "class_pacing_unavailable",
  error: "Class pacing isn't set up yet.",
};
const post = (body, headers = {}) =>
  new Request(origin + "/api/class-pacing", {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      authorization: "Bearer owner",
      ...headers,
    },
    body: JSON.stringify(body),
  });

test("class weeks turn over at midnight UTC and unit ranges follow teaching order", () => {
  assert.equal(validStartDate("2024-02-29"), true);
  assert.equal(validStartDate("2025-02-29"), false);
  assert.equal(validStartDate("2025-02-01T00:00:00Z"), false);
  const start = "2025-03-03";
  assert.equal(classWeek(start, Date.parse("2025-03-02T23:59:59Z")), 0);
  assert.equal(classWeek(start, Date.parse("2025-03-03T00:00:00Z")), 1);
  assert.equal(classWeek(start, Date.parse("2025-03-09T23:59:59Z")), 1);
  assert.equal(classWeek(start, Date.parse("2025-03-10T00:00:00Z")), 2);
  assert.deepEqual(unitWeeks([{ weeks: 2 }, { weeks: 1 }]), [
    { weeks: 2, startWeek: 1, endWeek: 2 },
    { weeks: 1, startWeek: 3, endWeek: 3 },
  ]);
});

test("class pacing rejects cross-origin, unsigned and oversized requests before storage", async () => {
  let storageRead = false;
  const noStorage = {
    ...deps,
    get db() {
      storageRead = true;
      throw Error("Unexpected database access");
    },
  };
  assert.equal(
    (
      await handleClassPacing(
        post({}, { origin: "https://elsewhere.example" }),
        env,
        noStorage,
      )
    ).status,
    403,
  );
  assert.equal(
    (await handleClassPacing(post({}, { authorization: "" }), env, noStorage))
      .status,
    401,
  );
  assert.equal(
    (
      await handleClassPacing(post({}), env, {
        ...deps,
        sessions: async () => ({ site: false }),
      })
    ).status,
    401,
  );
  assert.equal(
    (await handleClassPacing(post("x".repeat(pacingBodyLimit)), env, noStorage))
      .status,
    413,
  );
  assert.equal(
    (await handleClassPacing(post(null), env, noStorage)).status,
    400,
  );
  assert.equal(storageRead, false);
});

test("class pacing is unavailable without a database or when storage cannot connect", async () => {
  for (const overrides of [
    {},
    {
      db: {
        query: async () => {
          throw Object.assign(Error("Connection refused"), {
            code: "ECONNREFUSED",
          });
        },
      },
    },
  ]) {
    const response = await handleClassPacing(post({ action: "list" }), env, {
      ...deps,
      ...overrides,
    });
    assert.equal(response.status, 503);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.deepEqual(await response.json(), unavailable);
  }
});

test(
  "a classmate joins by invite and sees reordered units without gaining edit access",
  { skip: !process.env.CRAMLY_TEST_DATABASE_URL },
  async () => {
    const config = { connectionString: process.env.CRAMLY_TEST_DATABASE_URL };
    const schema = "pacing_test_" + randomUUID().replaceAll("-", "");
    const admin = new pg.Pool(config);
    const db = new pg.Pool({ ...config, options: "-c search_path=" + schema });
    const call = async (account, body, status = 200) => {
      const response = await handleClassPacing(
        post(body, { authorization: "Bearer " + account }),
        env,
        { ...deps, db },
      );
      const result = await response.json();
      assert.equal(response.status, status, JSON.stringify(result));
      assert.match(response.headers.get("cache-control"), /no-store/);
      return result;
    };
    try {
      await admin.query("CREATE SCHEMA " + schema);
      assert.deepEqual(
        await call("owner", { action: "list" }, 503),
        unavailable,
      );
      const {
        rows: [beforeMigration],
      } = await db.query(
        "SELECT to_regclass('class_pacing') AS pacing, to_regclass('class_pacing_members') AS members",
      );
      assert.deepEqual(beforeMigration, { pacing: null, members: null });
      const migration = await readFile(
        new URL("../scripts/class-pacing.sql", import.meta.url),
        "utf8",
      );
      await db.query(migration);
      await db.query(migration);
      const units = [
        { title: "Cells", weeks: 2 },
        { title: "Genetics", weeks: 1 },
      ];
      const draft = {
        name: "Biology",
        startDate: new Date().toISOString().slice(0, 10),
        units,
      };
      await call(
        "owner",
        { action: "create", ...draft, startDate: "2025-02-30" },
        400,
      );
      await call(
        "owner",
        { action: "create", ...draft, units: [{ title: "Cells", weeks: 0 }] },
        400,
      );
      const { id, invite, revision, week } = await call(
        "owner",
        { action: "create", ...draft },
        201,
      );
      assert.match(invite, /^[a-f0-9]{48}$/);
      assert.equal(week, 1);
      assert.deepEqual((await call("owner", { action: "list" })).classes, [
        { id, name: "Biology", owner: true },
      ]);
      await call("member", { action: "get", id, account: "owner" }, 404);
      await call("member", { action: "join", invite: "f".repeat(48) }, 404);
      await Promise.all([
        call("member", { action: "join", invite }),
        call("member", { action: "join", invite }),
      ]);
      await call("owner", { action: "join", invite });
      const weekStart = usageWeek();
      const usageDeps = {
        db,
        now: () => new Date(weekStart + "T12:00:00Z"),
        sessions: async () => ({ admin: true, site: true }),
        verify: async (token) => token,
        verifySignup: async () => "joined@example.test",
        fetch: async () => Response.json({
          users: [{ createdAt: String(Date.parse(weekStart + "T12:00:00Z")) }],
        }),
      };
      for (const event of ["active", "signups"]) {
        assert.equal(
          (await handleUsage(new Request(origin + "/api/usage?event=" + event, {
            method: "POST",
            headers: { origin, authorization: "Bearer member" },
          }), env, usageDeps)).status,
          200,
        );
      }
      const report = await handleUsage(new Request(origin + "/api/usage"), env, usageDeps);
      assert.equal(report.status, 200);
      assert.deepEqual(await report.json(), {
        trackingSince: weekStart,
        signups: "1",
        invitesAccepted: "1",
        currentMemberships: "1",
        weeks: [{ week: weekStart, active: "1", signups: "1", invitesAccepted: "1" }],
      });
      const getView = (view) => handleUsage(new Request(origin + "/api/usage?view=" + view), env, usageDeps);
      const signup = (email = "joined@example.test") => handleUsage(
        new Request(origin + "/api/usage?event=signups", {
          method: "POST",
          headers: { origin, authorization: "Bearer member", cookie: "cramly_usage_signup=1" },
        }),
        env,
        { ...usageDeps, verifySignup: async () => email },
      );
      const signups = await Promise.all([signup(), signup("another@example.test"), signup("another@example.test")]);
      assert.ok(signups.every((response) => response.status === 200));
      assert.deepEqual(await (await getView("signup-emails")).json(), {
        total: "2",
        entries: ["another@example.test", "joined@example.test"].map((email) => ({
          email, created_at: weekStart + "T12:00:00+00:00",
        })),
      });
      assert.equal((await (await handleUsage(new Request(origin + "/api/usage"), env, usageDeps)).json()).signups, "2");
      const tab = "8e17a9a9-5649-4f77-9cec-7bd7475db4c7";
      const heartbeat = (account = "member", claimed = tab) => handleUsage(new Request(origin + "/api/usage?event=heartbeat", {
        method: "POST", headers: { origin, authorization: "Bearer " + account, "x-cramly-tab": claimed },
      }), env, usageDeps);
      assert.equal((await heartbeat("member", "spoofed")).status, 204);
      assert.equal((await heartbeat()).status, 204);
      assert.deepEqual(await (await getView("online")).json(), { online: "1" });
      assert.equal((await heartbeat("another")).status, 204);
      assert.deepEqual(await (await getView("online")).json(), { online: "2" });
      await db.query("UPDATE usage_account_presence SET last_seen = now() - interval '3 minutes'");
      assert.deepEqual(await (await getView("online")).json(), { online: "0" });
      await db.query("UPDATE usage_account_presence SET last_seen = now() - interval '6 minutes'");
      assert.equal((await heartbeat()).status, 204);
      assert.deepEqual((await db.query("SELECT account FROM usage_account_presence")).rows, [{ account: "member" }]);
      await db.query("DROP TABLE usage_account_presence, usage_signup_emails");
      assert.equal((await heartbeat()).status, 503);
      assert.equal((await getView("signup-emails")).status, 503);
      assert.equal((await signup()).status, 503);
      assert.equal((await handleUsage(new Request(origin + "/api/usage"), env, usageDeps)).status, 200);
      assert.deepEqual((await call("member", { action: "list" })).classes, [
        { id, name: "Biology", owner: false },
      ]);
      const first = await call("member", { action: "get", id });
      assert.equal(first.invite, null);
      assert.equal(first.week, week);
      assert.deepEqual(first.units, units);
      const update = {
        action: "update",
        id,
        revision,
        ...draft,
        units: [...units].reverse(),
      };
      await call("member", update, 404);
      const saved = await call("owner", update);
      assert.equal(saved.invite, invite);
      assert.equal(saved.revision, revision + 1);
      const later = await call("member", { action: "get", id });
      assert.deepEqual(later.units, update.units);
      assert.equal(later.week, first.week);
      await call("owner", update, 409);
      await call("outsider", { action: "get", id }, 404);
      await db.query("DROP TABLE usage_counts");
      assert.equal(
        (await handleUsage(new Request(origin + "/api/usage"), env, usageDeps)).status,
        503,
      );
      const missingUsage = await handleUsage(
        new Request(origin + "/api/usage?event=active", {
          method: "POST",
          headers: { origin, authorization: "Bearer member" },
        }),
        env,
        usageDeps,
      );
      assert.equal(missingUsage.status, 503);
      assert.equal(missingUsage.headers.get("set-cookie"), null);
      await call("outsider", { action: "join", invite });
      assert.equal((await call("outsider", { action: "list" })).classes.length, 1);
    } finally {
      await db.end();
      await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      await admin.end();
    }
  },
);
