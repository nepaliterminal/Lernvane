import { createHash } from "node:crypto";
import { database } from "./database.js";

function hasPostgresUrl(env) {
  return (
    typeof env?.CRAMLY_DATABASE_URL === "string" &&
    /^postgres(?:ql)?:\/\//i.test(env.CRAMLY_DATABASE_URL)
  );
}

export function hashRateLimitKey(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export function localLimiter({ limit, windowMs, maxEntries = 10000 }) {
  const entries = new Map();
  return (key, now = Date.now()) => {
    const nowMs = now instanceof Date ? now.getTime() : now;
    const existing = entries.get(key);
    if (existing && existing.until > nowMs) {
      existing.count += 1;
      return existing.count <= limit;
    }
    if (existing) entries.delete(key);
    if (entries.size >= maxEntries) {
      for (const [id, value] of entries) {
        if (value.until <= nowMs) entries.delete(id);
      }
      if (entries.size >= maxEntries) return false;
    }
    entries.set(key, { count: 1, until: nowMs + windowMs });
    return 1 <= limit;
  };
}

export function sharedLimiter({ prefix, limit, windowMs, maxEntries = 10000 }) {
  const fallback = localLimiter({ limit, windowMs, maxEntries });
  return async function allow(key, env = process.env, options = {}) {
    const nowValue = options.now;
    const nowMs =
      nowValue === undefined
        ? Date.now()
        : nowValue instanceof Date
          ? nowValue.getTime()
          : nowValue;
    const db = options.db ?? (hasPostgresUrl(env) ? database(env) : null);
    if (!db) return fallback(key, nowMs);
    const nowIso =
      nowValue === undefined ? null : new Date(nowMs).toISOString();
    try {
      const { rows } = await db.query(
        `WITH ts AS (SELECT COALESCE($2::timestamptz, clock_timestamp()) AS now)
         INSERT INTO cramly_rate_limits (bucket, count, reset_at)
         SELECT $1, 1, ts.now + $3::bigint * interval '1 millisecond' FROM ts
         ON CONFLICT (bucket) DO UPDATE SET
           count = CASE
             WHEN cramly_rate_limits.reset_at <= (SELECT now FROM ts) THEN 1
             ELSE LEAST(cramly_rate_limits.count + 1, $4::integer + 1)
           END,
           reset_at = CASE
             WHEN cramly_rate_limits.reset_at <= (SELECT now FROM ts)
               THEN (SELECT now FROM ts) + $3::bigint * interval '1 millisecond'
             ELSE cramly_rate_limits.reset_at
           END
         RETURNING count <= $4::integer AS allowed`,
        [`${prefix}:${key}`, nowIso, windowMs, limit],
      );
      if (Math.random() < 0.02) {
        await db
          .query(
            `DELETE FROM cramly_rate_limits
             WHERE bucket IN (
               SELECT bucket FROM cramly_rate_limits
               WHERE reset_at <= COALESCE($1::timestamptz, clock_timestamp())
               LIMIT 100
               FOR UPDATE SKIP LOCKED
             )
             AND reset_at <= COALESCE($1::timestamptz, clock_timestamp())`,
            [nowIso],
          )
          .catch(() => {});
      }
      return Boolean(rows[0]?.allowed);
    } catch {
      return fallback(key, nowMs);
    }
  };
}
