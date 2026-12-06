import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import {
  hashRateLimitKey,
  localLimiter,
  sharedLimiter,
} from "../server/rate-limit.js";
import { handleSecurity } from "../server/security.js";
import { withRequestDatabase } from "../server/database.js";

test("localLimiter enforces per-key window limits, resets after expiry, and caps memory", () => {
  const allow = localLimiter({ limit: 2, windowMs: 1000, maxEntries: 2 });
  assert.equal(allow("a", 100), true);
  assert.equal(allow("a", 200), true);
  assert.equal(allow("a", 300), false);
  assert.equal(allow("b", 300), true);
  // Capacity reached (2 active entries): new key rejected until a window expires.
  assert.equal(allow("c", 300), false);
  // After expiry, existing window resets and expired entries are evicted.
  assert.equal(allow("a", 1100), true);
  assert.equal(allow("c", 1400), true);
});

test("sharedLimiter shares state across separate instances and falls back cleanly on DB errors", async () => {
  const rows = new Map();
  const fakeDb = {
    async query(sql, params) {
      if (sql.includes("DELETE FROM cramly_rate_limits")) return { rows: [] };
      const [bucket, nowIso, windowMs, limit] = params;
      const now = nowIso ? Date.parse(nowIso) : Date.now();
      const existing = rows.get(bucket);
      let count;
      let resetAt;
      if (!existing || existing.resetAt <= now) {
        count = 1;
        resetAt = now + windowMs;
      } else {
        count = Math.min(existing.count + 1, limit + 1);
        resetAt = existing.resetAt;
      }
      rows.set(bucket, { count, resetAt });
      return { rows: [{ allowed: count <= limit }] };
    },
  };

  // Two distinct limiter instances simulate two serverless function instances.
  const instanceA = sharedLimiter({ prefix: "test", limit: 3, windowMs: 60_000 });
  const instanceB = sharedLimiter({ prefix: "test", limit: 3, windowMs: 60_000 });
  const t0 = 1_700_000_000_000;
  assert.equal(await instanceA("acct", {}, { db: fakeDb, now: t0 }), true);
  assert.equal(await instanceB("acct", {}, { db: fakeDb, now: t0 + 10 }), true);
  assert.equal(await instanceA("acct", {}, { db: fakeDb, now: t0 + 20 }), true);
  assert.equal(await instanceB("acct", {}, { db: fakeDb, now: t0 + 30 }), false);
  // Resets after the window elapses.
  assert.equal(
    await instanceA("acct", {}, { db: fakeDb, now: t0 + 60_001 }),
    true,
  );

  // Falls back to local limiter if the table is not migrated yet (42P01).
  const failingDb = {
    async query() {
      const error = new Error('relation "cramly_rate_limits" does not exist');
      error.code = "42P01";
      throw error;
    },
  };
  const fallback = sharedLimiter({ prefix: "fb", limit: 2, windowMs: 60_000 });
  assert.equal(await fallback("k", {}, { db: failingDb, now: t0 }), true);
  assert.equal(await fallback("k", {}, { db: failingDb, now: t0 + 1 }), true);
  assert.equal(await fallback("k", {}, { db: failingDb, now: t0 + 2 }), false);
});

const url = process.env.CRAMLY_TEST_DATABASE_URL;
test(
  "PostgreSQL rate-limit store enforces shared limits across instances and hashes site-login IPs",
  {
    skip:
      !url &&
      "set CRAMLY_TEST_DATABASE_URL to a disposable local PostgreSQL database",
  },
  async (t) => {
    assert.ok(
      ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname),
    );
    const schema = "ratelimit_test_" + randomUUID().replaceAll("-", "");
    const root = new pg.Pool({ connectionString: url });
    await root.query("CREATE SCHEMA " + schema);
    const db = new pg.Pool({
      connectionString: url,
      options: "-c search_path=" + schema,
    });
    t.after(async () => {
      await db.end();
      await root.query("DROP SCHEMA " + schema + " CASCADE");
      await root.end();
    });
    await db.query(
      await readFile(
        new URL("../scripts/rate-limits.sql", import.meta.url),
        "utf8",
      ),
    );

    // Concurrent burst across two independent limiter instances honors exact limit.
    const instA = sharedLimiter({ prefix: "burst", limit: 5, windowMs: 60_000 });
    const instB = sharedLimiter({ prefix: "burst", limit: 5, windowMs: 60_000 });
    const t0 = new Date("2026-12-06T00:00:00Z");
    const outcomes = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        (i % 2 === 0 ? instA : instB)("shared-key", {}, { db, now: t0 }),
      ),
    );
    assert.equal(outcomes.filter(Boolean).length, 5);
    assert.equal(outcomes.filter((v) => !v).length, 7);

    // Window expiry resets the shared bucket.
    const afterExpiry = new Date(t0.getTime() + 60_001);
    assert.equal(
      await instB("shared-key", {}, { db, now: afterExpiry }),
      true,
    );

    // Site-login uses Postgres cramly_rate_limits and hashes the IP.
    const secEnv = {
      VITE_FIREBASE_PROJECT_ID: "test-project",
      CRAMLY_ADMIN_PASSWORD: "test-only-owner-password",
      CRAMLY_SESSION_SECRET: "test-only-signing-key-not-for-deployment-12345",
      CRAMLY_DATABASE_URL: url,
    };
    const ip = "203.0.113.42";
    await withRequestDatabase(
      secEnv,
      async (scoped) => {
        for (let i = 0; i < 11; i++) {
          const res = await handleSecurity(
            new Request("https://study.example/api/security", {
              method: "POST",
              headers: {
                Origin: "https://study.example",
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ action: "site-login", idToken: "" }),
            }),
            scoped,
            ip,
          );
          assert.equal(res.status, i < 10 ? 401 : 429);
        }
      },
      () => ({
        query: (...args) => db.query(...args),
        connect: () => db.connect(),
        end: async () => {},
      }),
    );

    const { rows } = await db.query(
      "SELECT bucket, count FROM cramly_rate_limits WHERE bucket LIKE 'site-login:%'",
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].bucket, "site-login:" + hashRateLimitKey(ip));
    assert.ok(!rows[0].bucket.includes(ip));
    assert.equal(rows[0].count, 11);
  },
);
