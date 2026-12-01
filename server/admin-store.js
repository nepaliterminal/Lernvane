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
             RETURNING failures >= 5 AND expires_at > clock_timestamp() AS blocked`,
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
        if (success) {
          await client.query(
            "UPDATE cramly_admin_attempts SET failures = 0, expires_at = '-infinity' WHERE bucket = ANY($1::text[])",
            [keys],
          );
        } else {
          const { rows } = await client.query(
            `UPDATE cramly_admin_attempts SET
               failures = CASE WHEN expires_at > statement_timestamp() THEN failures + 1 ELSE 1 END,
               expires_at = CASE WHEN failures = 4 OR expires_at <= statement_timestamp()
                 THEN statement_timestamp() + interval '15 minutes' ELSE expires_at END
             WHERE bucket = ANY($1::text[]) RETURNING failures`,
            [keys],
          );
          blocked = rows.some(({ failures }) => failures >= 5);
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
