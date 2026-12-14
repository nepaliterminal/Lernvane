import { createHash, randomBytes, randomUUID } from "node:crypto";
import { recordAdminAction } from "./admin-store.js";
import { database } from "./database.js";

export const maxCodePrefix = "LERNVANE-MAX-";
export const maxCodesEnabled = (env) =>
  env.CRAMLY_MAX_CODES_ENABLED === "true" && !!env.CRAMLY_DATABASE_URL;
const digest = (code) => createHash("sha256").update(code).digest("hex");

async function audited(env, actor, action, change) {
  const client = await database(env).connect();
  try {
    await client.query("BEGIN");
    const [result, ids] = await change(client);
    if (ids.length)
      await recordAdminAction(client, actor.email, actor.ip, action, ids.join(", "));
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export function issueMaxCodes(env, actor, { count, days, redeemDays, label }) {
  return audited(env, actor, "generate_max_codes", async (client) => {
    const codes = [];
    for (let i = 0; i < count; i++) {
      const id = randomUUID();
      const code = maxCodePrefix + randomBytes(24).toString("hex");
      const { rows } = await client.query(
        `INSERT INTO cramly_max_access_codes (id, digest, label, days, redeem_before)
         VALUES ($1, $2, $3, $4, statement_timestamp() + $5::int * interval '24 hours')
         RETURNING redeem_before`,
        [id, digest(code), label, days, redeemDays],
      );
      codes.push({ id, code, label, days, expiresAt: Number(rows[0].redeem_before), plan: "max" });
    }
    return [codes, codes.map(({ id }) => id)];
  });
}

export async function redeemMaxCode(env, account, code) {
  if (!/^LERNVANE-MAX-[a-f0-9]{48}$/.test(code)) return null;
  const { rows } = await database(env).query(
    `UPDATE cramly_max_access_codes
       SET account = $2, access_until = statement_timestamp() + days * interval '24 hours'
     WHERE digest = $1 AND account IS NULL AND revoked_at IS NULL
       AND redeem_before > statement_timestamp()
     RETURNING days, access_until`,
    [digest(code), account],
  );
  return rows[0] ? { days: rows[0].days, expiresAt: Number(rows[0].access_until) } : null;
}

export async function maxCodeExpiresAt(env, account) {
  if (!maxCodesEnabled(env) || !account) return 0;
  const { rows } = await database(env).query(
    `SELECT max(access_until) AS expires_at FROM cramly_max_access_codes
       WHERE account = $1 AND revoked_at IS NULL AND access_until > statement_timestamp()`,
    [account],
  );
  return Number(rows[0]?.expires_at) || 0;
}

export function revokeMaxCode(env, actor, id) {
  return audited(env, actor, "revoke_max_code", async (client) => {
    const { rowCount } = await client.query(
      `UPDATE cramly_max_access_codes SET revoked_at = statement_timestamp()
         WHERE id = $1 AND revoked_at IS NULL`,
      [id],
    );
    return [rowCount === 1, rowCount ? [id] : []];
  });
}
