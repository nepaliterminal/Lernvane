import { randomUUID } from "node:crypto";
import { database } from "./database.js";
import { AI_LIMITS } from "../docs/ai-policy.js";

function periods(now) {
  const day = now.toISOString().slice(0, 10);
  return {
    day: day + "T00:00:00Z",
    month: day.slice(0, 7) + "-01T00:00:00Z",
    minute: new Date(now.getTime() - 60000),
  };
}

export function aiUsageStore(env, db = database(env)) {
  return {
    async remaining(account, plan, now = new Date()) {
      const { rows } = await db.query(
        `SELECT bucket, count(*)::int AS used
         FROM cramly_ai_usage
         WHERE account=$1 AND started_at >= $2 AND
           (state='success' OR (state='pending' AND started_at >= $3))
         GROUP BY bucket`,
        [account, periods(now).day, periods(now).minute],
      );
      const used = Object.fromEntries(rows.map(({ bucket, used }) => [bucket, used]));
      return Object.fromEntries(Object.entries(AI_LIMITS[plan]).map(
        ([bucket, limit]) => [bucket, limit === null ? null : Math.max(0, limit - (used[bucket] ?? 0))],
      ));
    },

    async reserve(account, bucket, limit, tokens, budget) {
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        // Serialize the quota check and reservation across all function instances.
        await client.query("SELECT pg_advisory_xact_lock(84390217)");
        const now = new Date();
        const { day, month, minute } = periods(now);
        const { rows: [usage] } = await client.query(
          `SELECT COALESCE(sum(tokens) FILTER (WHERE started_at >= $5), 0)::int AS tokens,
            count(*) FILTER (WHERE started_at >= $4)::int AS burst,
            count(*) FILTER (WHERE started_at >= $4 AND account=$1 AND state <> 'failed')::int AS account_burst,
            count(*) FILTER (WHERE started_at >= $4 AND account=$1)::int AS account_total_burst,
            count(*) FILTER (WHERE account=$1 AND bucket=$2 AND started_at >= $3
              AND (state='success' OR (state='pending' AND started_at >= $4)))::int AS daily
           FROM cramly_ai_usage WHERE started_at >= LEAST($4::timestamptz, $5::timestamptz)`,
          [account, bucket, day, minute, month],
        );
        let result;
        if (limit !== null && usage.daily >= limit) result = { reason: "daily" };
        else if (usage.burst >= 30 || usage.account_burst >= 8 || usage.account_total_burst >= 15) result = { reason: "burst" };
        else if (usage.tokens + tokens > budget) result = { reason: "budget" };
        else {
          const id = randomUUID();
          await client.query(
            "INSERT INTO cramly_ai_usage VALUES ($1, $2, $3, $4, $5, 'pending')",
            [id, account, bucket, now, tokens],
          );
          result = { id };
        }
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },

    async settle(id, success, tokens) {
      await db.query(
        `UPDATE cramly_ai_usage SET state=$2, tokens=COALESCE($3, tokens)
         WHERE id=$1 AND state='pending'`,
        [id, success ? "success" : "failed", tokens],
      );
    },
  };
}
