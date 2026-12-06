import { randomBytes, randomUUID } from "node:crypto";
import { database } from "./database.js";
import { firebaseAccount } from "./firebase-account.js";
import { privateHeaders, sessions } from "./security.js";
import {
  classWeek,
  MAX_CLASS_NAME,
  MAX_UNIT_TITLE,
  MAX_UNIT_WEEKS,
  MAX_UNITS,
  validStartDate,
} from "../src/class-pacing.js";

export const pacingBodyLimit = 32 * 1024;
const invitePattern = /^[a-f0-9]{48}$/;
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const json = (value, status = 200) =>
  Response.json(value, { status, headers: privateHeaders() });
const error = (message, status = 400) => json({ error: message }, status);
const missing = () => error("Class schedule not found.", 404);
const unavailable = () =>
  json(
    {
      code: "class_pacing_unavailable",
      error: "Class pacing isn't set up yet.",
    },
    503,
  );
const text = (value, limit) =>
  typeof value === "string" && value.length <= limit && !value.includes("\0")
    ? value.trim()
    : "";
const inviteCode = () => randomBytes(24).toString("hex");

function scheduleInput(body) {
  const name = text(body.name, MAX_CLASS_NAME);
  const { startDate, units } = body;
  if (
    !name ||
    !validStartDate(startDate) ||
    !Array.isArray(units) ||
    !units.length ||
    units.length > MAX_UNITS
  )
    return null;
  const clean = units.map((unit) => ({
    title: text(unit?.title, MAX_UNIT_TITLE),
    weeks: unit?.weeks,
  }));
  if (
    !clean.every(
      ({ title, weeks }) =>
        title &&
        Number.isInteger(weeks) &&
        weeks >= 1 &&
        weeks <= MAX_UNIT_WEEKS,
    )
  )
    return null;
  return [name, startDate, JSON.stringify(clean)];
}

const inviteFields = `CASE WHEN p.owner_account = $1 AND
  (p.invite_expires_at IS NULL OR p.invite_expires_at > clock_timestamp())
  THEN p.invite END AS invite,
  CASE WHEN p.owner_account = $1 THEN p.invite_expires_at END AS "inviteExpiresAt"`;
const fields = `p.id, p.name, to_char(p.start_date, 'YYYY-MM-DD') AS "startDate",
  p.units, p.revision, p.owner_account = $1 AS owner,
  ${inviteFields}`;
const schedule = (row) => ({
  ...row,
  week: classWeek(row.startDate),
});

async function run(db, account, body) {
  const rows = async (sql, args) => (await db.query(sql, args)).rows;
  const { action, id, invite } = body;
  if (action === "list") {
    const classes = await rows(
      `SELECT p.id, p.name, p.owner_account = $1 AS owner, p.invite_expires_at
       FROM class_pacing p WHERE p.owner_account = $1 OR EXISTS (
         SELECT m.member_id FROM class_pacing_members m WHERE m.class_id = p.id AND m.account = $1
       ) ORDER BY p.created_at, p.id`,
      [account],
    );
    return json({
      classes: classes.map(({ id, name, owner }) => ({ id, name, owner })),
    });
  }
  if (action === "join") {
    if (typeof invite !== "string" || !invitePattern.test(invite))
      return missing();
    const [row] = await rows(
      `WITH target AS (
         SELECT * FROM class_pacing WHERE invite = $2 FOR SHARE
       ), active AS (
         SELECT * FROM target
         WHERE invite_expires_at IS NULL OR invite_expires_at > clock_timestamp()
       ), joined AS (
         INSERT INTO class_pacing_members (class_id, account)
         SELECT id, $1 FROM active WHERE owner_account <> $1
         ON CONFLICT DO NOTHING
       ) SELECT ${fields} FROM active p`,
      [account, invite],
    );
    return row ? json(schedule(row)) : missing();
  }
  if (
    !["get", "create", "update", "rotate-invite", "revoke-invite", "list-members", "remove-member"].includes(action)
  )
    return error("Unknown pacing action.");
  if (action !== "create" && (typeof id !== "string" || !uuidPattern.test(id)))
    return missing();
  if (action === "rotate-invite" || action === "revoke-invite") {
    const rotate = action === "rotate-invite";
    const expiresAt = rotate ? body.expiresAt ?? null : null;
    if (expiresAt !== null) {
      const expires = typeof expiresAt === "string" ? Date.parse(expiresAt) : NaN;
      if (!(expires > Date.now()) || new Date(expires).toISOString() !== expiresAt)
        return error("Choose a future invite expiry time.");
    }
    const [row] = await rows(
      `UPDATE class_pacing AS p SET invite = $3, invite_expires_at = $4
       WHERE p.owner_account = $1 AND p.id = $2 RETURNING ${fields}`,
      [account, id, rotate ? inviteCode() : null, expiresAt],
    );
    return row ? json(schedule(row)) : missing();
  }
  if (action === "list-members") {
    const members = await rows(
      `SELECT m.member_id AS id FROM class_pacing p
       LEFT JOIN class_pacing_members m ON m.class_id = p.id AND m.account <> p.owner_account
       WHERE p.owner_account = $1 AND p.id = $2 ORDER BY m.member_id`,
      [account, id],
    );
    return members.length
      ? json({ members: members.filter(({ id }) => id !== null) })
      : missing();
  }
  if (action === "remove-member") {
    const { memberId } = body;
    if (typeof memberId !== "string" || !uuidPattern.test(memberId))
      return missing();
    const [removed] = await rows(
      `DELETE FROM class_pacing_members m USING class_pacing p
       WHERE p.owner_account = $1 AND p.id = $2 AND m.class_id = p.id
         AND m.member_id = $3 AND m.account <> p.owner_account RETURNING m.member_id`,
      [account, id, memberId],
    );
    return removed ? json({ removed: true }) : missing();
  }
  if (action === "create" || action === "update") {
    const values = scheduleInput(body);
    if (!values)
      return error(
        "Enter a class name, a valid start date, and 1–40 named units of 1–52 weeks each.",
      );
    if (action === "create") {
      const [row] = await rows(
        `INSERT INTO class_pacing AS p (owner_account, name, start_date, units, id, invite)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${fields}`,
        [account, ...values, randomUUID(), inviteCode()],
      );
      return json(schedule(row), 201);
    }
    if (
      !Number.isInteger(body.revision) ||
      body.revision < 1 ||
      body.revision >= 2147483647
    )
      return error("Invalid schedule revision.");
    const [row] = await rows(
      `UPDATE class_pacing AS p SET name = $2, start_date = $3, units = $4, revision = revision + 1
       WHERE p.owner_account = $1 AND p.id = $5 AND p.revision = $6 RETURNING ${fields}`,
      [account, ...values, id, body.revision],
    );
    if (row) return json(schedule(row));
    const [owned] = await rows(
      "SELECT 1 FROM class_pacing WHERE owner_account = $1 AND id = $2",
      [account, id],
    );
    return owned
      ? error(
          "This schedule changed in another tab. Cancel editing and reopen the latest schedule.",
          409,
        )
      : missing();
  }
  const [row] = await rows(
    `SELECT ${fields}, m.member_id AS "memberId" FROM class_pacing p
     LEFT JOIN class_pacing_members m ON m.class_id = p.id AND m.account = $1
     WHERE p.id = $2 AND (p.owner_account = $1 OR m.account IS NOT NULL)`,
    [account, id],
  );
  return row ? json(schedule(row)) : missing();
}

export async function handleClassPacing(request, env = process.env, deps = {}) {
  if (request.method !== "POST") return error("POST required.", 405);
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return error("Open Lernvane to use class pacing.", 403);
  if (!env.VITE_FIREBASE_PROJECT_ID) return unavailable();
  let account;
  try {
    const token = request.headers
      .get("authorization")
      ?.match(/^Bearer (\S{1,8192})$/)?.[1];
    if (!token || !(await (deps.sessions ?? sessions)(request, env)).site)
      return error("Sign in to use class pacing.", 401);
    account = await (deps.verify ?? firebaseAccount)(
      token,
      env.VITE_FIREBASE_PROJECT_ID,
    );
  } catch {
    return error("Sign in to use class pacing.", 401);
  }
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return error("Send a JSON request.", 415);
  let body;
  try {
    let size = 0;
    const chunks = [];
    for await (const chunk of request.body ?? []) {
      size += chunk.byteLength;
      if (size > pacingBodyLimit)
        return error("This schedule is too large.", 413);
      chunks.push(chunk);
    }
    body = JSON.parse(Buffer.concat(chunks, size).toString("utf8"));
    if (!body || typeof body !== "object" || Array.isArray(body))
      return error("Invalid pacing request.");
  } catch {
    return error("Invalid pacing request.");
  }
  try {
    const db = deps.db ?? (env.CRAMLY_DATABASE_URL ? database(env) : null);
    return db ? await run(db, account, body) : unavailable();
  } catch {
    return unavailable();
  }
}
