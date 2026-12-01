import { isIP } from "node:net";
import { database } from "./database.js";

export function adminClientIp(request, clientIp) {
  const value = clientIp ?? request.headers.get("x-vercel-forwarded-for");
  return value && isIP(value) ? value : "unknown";
}

export function recordAdminAction(db, email, ip, action, target = null) {
  return db.query(
    "INSERT INTO cramly_admin_audit (actor_email, ip, action, target) VALUES ($1, $2, $3, $4)",
    [email, ip, action, target],
  );
}

export function adminStore(env) {
  const db = database(env);
  return {
    async login({ email, ip, steps }) {
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        const keys = email ? ["email:" + email, "ip:" + ip] : ["ip:" + ip];
        for (const key of keys) {
          const { rows } = await client.query(
            `INSERT INTO cramly_admin_attempts (bucket) VALUES ($1)
             ON CONFLICT (bucket) DO UPDATE SET bucket = EXCLUDED.bucket
             RETURNING expires_at > clock_timestamp() AS blocked`,
            [key],
          );
          if (rows[0].blocked) {
            await client.query("ROLLBACK");
            return "lockout";
          }
        }

        let success = false;
        let blocked = false;
        if (email && steps.length) {
          const { rowCount } = await client.query(
            `INSERT INTO cramly_admin_totp (singleton, last_step) VALUES (true, $1)
             ON CONFLICT (singleton) DO UPDATE SET last_step = EXCLUDED.last_step
             WHERE cramly_admin_totp.last_step < $2`,
            [Math.max(...steps), Math.min(...steps)],
          );
          success = rowCount === 1;
        }
        if (!success) {
          const { rows } = await client.query(
            `UPDATE cramly_admin_attempts AS attempts SET
               failure_times = recent.failure_times,
               expires_at = CASE WHEN cardinality(recent.failure_times) >= 5
                 THEN statement_timestamp() + interval '15 minutes' ELSE '-infinity' END
             FROM (
               SELECT bucket, array_append(ARRAY(
                 SELECT failed_at FROM unnest(failure_times) AS failed_at
                 WHERE failed_at > statement_timestamp() - interval '15 minutes'
               ), statement_timestamp()) AS failure_times
               FROM cramly_admin_attempts WHERE bucket = ANY($1::text[])
             ) AS recent WHERE attempts.bucket = recent.bucket
             RETURNING cardinality(attempts.failure_times) >= 5 AS blocked`,
            [keys],
          );
          blocked = rows.some((row) => row.blocked);
        }
        const outcome = success ? "success" : blocked ? "lockout" : "failure";
        await recordAdminAction(client, email, ip, "login_" + outcome, null);
        await client.query("COMMIT");
        return outcome;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
    record: (email, ip, action, target) =>
      recordAdminAction(db, email, ip, action, target),
    async history() {
      const { rows } = await db.query(
        "SELECT id, actor_email, ip, action, target, created_at FROM cramly_admin_audit ORDER BY id DESC LIMIT 100",
      );
      return rows;
    },
  };
}
