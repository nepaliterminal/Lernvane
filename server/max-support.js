import { randomUUID } from "node:crypto";
import { adminClientIp } from "./admin-store.js";
import { SMALL_JSON_BODY_LIMIT, readBoundedText } from "./body-limit.js";
import { database } from "./database.js";
import { requireMax } from "./max.js";
import { privateHeaders, sessions } from "./security.js";

const json = (data, status = 200) =>
  Response.json(data, { status, headers: privateHeaders() });
const invalid = () => json({ error: "Invalid support request." }, 400);
const fields = "id, message, reply, created_at";
export async function handleSupport(request, env = process.env, deps = {}) {
  if (request.method !== "POST") return json({ error: "POST required." }, 405);
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return json({ error: "Use Lernvane to access support." }, 403);
  if (!env.CRAMLY_DATABASE_URL)
    return json({ error: "Support is unavailable." }, 503);
  const action = new URL(request.url).searchParams.get("action");
  let account;
  let adminEmail;
  if (action === "queue" || action === "reply") {
    const auth = await sessions(request, env);
    if (!auth.admin)
      return json({ error: "Owner sign-in required." }, 403);
    adminEmail = auth.adminEmail;
  } else if (action === "mine" || action === "send") {
    const access = await (deps.requireMax ?? requireMax)(request, env);
    if (access.response) return access.response;
    account = access.account;
  } else return invalid();
  let body;
  if (action === "reply" || action === "send") {
    try {
      const raw = await readBoundedText(request, SMALL_JSON_BODY_LIMIT);
      if (raw === null)
        return json({ error: "Message too large." }, 413);
      body = JSON.parse(raw);
      if (
        typeof body?.message !== "string" ||
        !body.message.trim() ||
        body.message.trim().length > 1000
      )
        return invalid();
      if (
        (action === "reply" || body.id !== undefined) &&
        (typeof body.id !== "string" ||
          !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.id))
      )
        return invalid();
    } catch {
      return invalid();
    }
  }
  try {
    const db = deps.db ?? database(env);
    if (action === "mine")
      return json({
        ticket:
          (
            await db.query(
              "SELECT " + fields + " FROM cramly_max_support WHERE account=$1",
              [account],
            )
          ).rows[0] ?? null,
      });
    if (action === "queue")
      return json({
        tickets: (
          await db.query(
            "SELECT " +
              fields +
              " FROM cramly_max_support WHERE reply IS NULL ORDER BY created_at,id LIMIT 50",
          )
        ).rows,
      });
    const result =
      action === "send"
        ? await db.query(
            "INSERT INTO cramly_max_support (account,id,message) VALUES ($1,$2,$3) ON CONFLICT (account) DO UPDATE SET id=EXCLUDED.id,message=EXCLUDED.message,reply=NULL,created_at=now() WHERE cramly_max_support.reply IS NOT NULL AND cramly_max_support.id=$4 RETURNING " +
              fields,
            [account, randomUUID(), body.message.trim(), body.id ?? null],
          )
        : await db.query(
            `WITH updated AS (
               UPDATE cramly_max_support SET reply=$1 WHERE id=$2 AND reply IS NULL RETURNING ${fields}
             ), recorded AS (
               INSERT INTO cramly_admin_audit (actor_email, ip, action, target)
               SELECT $3, $4, 'support_reply', id::text FROM updated
             )
             SELECT ${fields} FROM updated`,
            [body.message.trim(), body.id, adminEmail, adminClientIp(request, deps.clientIp)],
          );
    return result.rows.length
      ? json({ ticket: result.rows[0] })
      : json(
          { error: "Request changed. Refresh to see the latest status." },
          409,
        );
  } catch {
    return json(
      { error: "Support is unavailable. Please try again later." },
      503,
    );
  }
}
