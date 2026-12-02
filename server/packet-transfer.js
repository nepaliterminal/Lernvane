import { createHash, randomBytes, randomUUID } from "node:crypto";
import { database } from "./database.js";
import { firebaseAccount } from "./firebase-account.js";
import { privateHeaders, sessions } from "./security.js";

export const packetPageBytes = 1024 * 1024;
export const packetPhonePages = 12;
const expiresMinutes = 15;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const hash = (token) => createHash("sha256").update(token).digest("hex");
const json = (body, status = 200) =>
  Response.json(body, { status, headers: privateHeaders() });
const error = (message, status) => json({ error: message }, status);
const gone = () =>
  error(
    "This link has expired or been closed. Start a new transfer on your computer.",
    410,
  );
const unavailable = () =>
  error(
    "Phone uploads aren’t available right now. You can still choose files on this device.",
    503,
  );
const sameOrigin = (request, url) =>
  request.headers.get("origin") === url.origin &&
  request.headers.get("sec-fetch-site") !== "cross-site";
const number = (value) =>
  /^(?:[1-9]|1[0-2])$/.test(value ?? "") ? Number(value) : null;
const bearer = (request) =>
  request.headers.get("authorization")?.match(/^Bearer (\S{1,8192})$/)?.[1];

async function create(db, account) {
  const id = randomUUID();
  const token = randomBytes(32).toString("base64url");
  await db.query("DELETE FROM packet_transfers WHERE expires_at <= now()");
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    // Serialize simultaneous starts for this account, including when it has no row yet.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1), 93617)", [
      account,
    ]);
    await client.query("DELETE FROM packet_transfers WHERE account = $1", [
      account,
    ]);
    const { rows } = await client.query(
      `INSERT INTO packet_transfers (id, account, upload_hash, expires_at)
       VALUES ($1, $2, $3, now() + $4::integer * interval '1 minute')
       RETURNING expires_at AS expires`,
      [id, account, hash(token), expiresMinutes],
    );
    await client.query("COMMIT");
    return json({ id, token, expires: rows[0].expires }, 201);
  } catch (cause) {
    await client.query("ROLLBACK");
    throw cause;
  } finally {
    client.release();
  }
}

export async function handlePacketTransfer(
  request,
  env = process.env,
  deps = {},
) {
  const url = new URL(request.url);
  if (request.method !== "POST") return error("POST required.", 405);
  if (!sameOrigin(request, url))
    return error("Open Lernvane to receive photos.", 403);
  const token = bearer(request);
  if (!env.VITE_FIREBASE_PROJECT_ID) return unavailable();
  let account;
  try {
    if (!token || !(await (deps.sessions ?? sessions)(request, env)).site)
      return error("Sign in to receive phone photos.", 401);
    account = await (deps.verify ?? firebaseAccount)(
      token,
      env.VITE_FIREBASE_PROJECT_ID,
    );
  } catch {
    return error("Sign in to receive phone photos.", 401);
  }
  const action = url.searchParams.get("action");
  const id = url.searchParams.get("id");
  if (action !== "create" && !idPattern.test(id ?? "")) return gone();
  try {
    const db = deps.db ?? database(env);
    if (action === "create") return await create(db, account);
    if (action === "close") {
      await db.query(
        "DELETE FROM packet_transfers WHERE id = $1 AND account = $2",
        [id, account],
      );
      return json({});
    }
    if (action === "status") {
      const { rows } = await db.query(
        `SELECT ready, page_count AS count FROM packet_transfers
         WHERE id = $1 AND account = $2 AND expires_at > now()`,
        [id, account],
      );
      return rows[0] ? json(rows[0]) : gone();
    }
    const page = number(url.searchParams.get("page"));
    if (action !== "page" || page === null)
      return error("Invalid page request.", 400);
    const { rows } = await db.query(
      `SELECT p.ciphertext FROM packet_transfers t
       JOIN packet_transfer_pages p ON p.transfer_id = t.id AND p.page = $3
       WHERE t.id = $1 AND t.account = $2 AND t.expires_at > now()
       AND t.ready AND $3 <= t.page_count`,
      [id, account, page],
    );
    return rows[0]
      ? new Response(new Uint8Array(rows[0].ciphertext), {
          headers: privateHeaders({
            "Content-Type": "application/octet-stream",
          }),
        })
      : gone();
  } catch {
    return unavailable();
  }
}

async function readPage(body) {
  const chunks = [];
  let size = 0;
  for await (const chunk of body ?? []) {
    size += chunk.byteLength;
    if (size > packetPageBytes) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

export async function handlePacketUpload(
  request,
  env = process.env,
  deps = {},
) {
  const url = new URL(request.url);
  if (request.method !== "POST") return error("POST required.", 405);
  if (!sameOrigin(request, url))
    return error("Open the QR link to send photos.", 403);
  const uploadToken = bearer(request);
  if (!tokenPattern.test(uploadToken ?? "")) return gone();
  const uploadHash = hash(uploadToken);
  const action = url.searchParams.get("action");
  const active = "upload_hash = $1 AND expires_at > now()";
  try {
    const db = deps.db ?? database(env);
    if (action === "check") {
      const { rows } = await db.query(
        `SELECT ready FROM packet_transfers WHERE ${active}`,
        [uploadHash],
      );
      return rows[0] ? json(rows[0]) : gone();
    }
    const sender = request.headers.get("x-packet-sender");
    if (!idPattern.test(sender ?? ""))
      return error("Invalid phone session.", 400);
    if (action === "finish") {
      const count = number(url.searchParams.get("count"));
      if (count === null) return error("Choose photos first.", 400);
      const { rowCount } = await db.query(
        `UPDATE packet_transfers SET ready = true, page_count = $2 WHERE ${active}
         AND sender = $3 AND page_count >= $2 AND (NOT ready OR page_count = $2)`,
        [uploadHash, count, sender],
      );
      return rowCount ? json({}) : gone();
    }
    const page = number(url.searchParams.get("page"));
    if (action !== "page" || page === null)
      return error("Invalid page request.", 400);
    if (request.headers.get("content-type") !== "application/octet-stream")
      return error("Invalid upload format.", 415);
    const bytes = await readPage(request.body);
    if (!bytes) return error("This photo is too large.", 413);
    if (bytes.length < 32) return error("This photo is empty.", 400);
    const { rowCount } = await db.query(
      `WITH accepted AS (
         UPDATE packet_transfers SET page_count = GREATEST(page_count, $2), sender = $4
         WHERE ${active} AND (sender IS NULL OR sender = $4)
         AND NOT ready AND $2 <= page_count + 1 RETURNING id
       )
       INSERT INTO packet_transfer_pages (transfer_id, page, ciphertext)
       SELECT id, $2, $3 FROM accepted
       ON CONFLICT (transfer_id, page) DO UPDATE SET ciphertext = EXCLUDED.ciphertext`,
      [uploadHash, page, bytes, sender],
    );
    return rowCount ? json({}) : gone();
  } catch {
    return unavailable();
  }
}
