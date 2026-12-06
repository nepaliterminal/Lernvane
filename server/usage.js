import { database } from "./database.js";
import { firebaseAccount, firebaseSignupEmail } from "./firebase-account.js";
import { sharedLimiter } from "./rate-limit.js";
import { privateHeaders, readCookie, sessions } from "./security.js";
import { usageWeek } from "../docs/usage.js";

const reportedCookie = "cramly_usage_week";
const signupCookie = "cramly_usage_signup";
const signupWindowSeconds = 10 * 60;
const tabIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const json = (body, status = 200, headers) =>
  Response.json(body, { status, headers: privateHeaders(headers) });
const unavailable = () => json({ error: "Usage counts are unavailable." }, 503);

const allowReport = sharedLimiter({
  prefix: "usage",
  limit: 60,
  windowMs: 60_000,
});
const allowHeartbeat = sharedLimiter({
  prefix: "usage",
  limit: 600,
  windowMs: 60_000,
});

async function recentlyCreated(token, apiKey, now, request) {
  if (!apiKey) throw Error("Firebase API key is not configured");
  const url = new URL(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup",
  );
  url.searchParams.set("key", apiKey);
  const response = await request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: token }),
    redirect: "error",
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw Error("Could not verify signup");
  const { users } = await response.json();
  const createdAt = users?.[0]?.createdAt;
  if (typeof createdAt !== "string" || !/^\d{1,16}$/.test(createdAt))
    return null;
  const age = now.getTime() - Number(createdAt);
  return age >= 0 && age < signupWindowSeconds * 1000 ? new Date(Number(createdAt)) : null;
}

export async function handleUsage(request, env = process.env, deps = {}) {
  const read = request.method === "GET";
  if (!read && request.method !== "POST")
    return json({ error: "Method not allowed." }, 405, { Allow: "GET, POST" });
  const url = new URL(request.url);
  if (
    !read &&
    (request.headers.get("origin") !== url.origin ||
      request.headers.get("sec-fetch-site") === "cross-site")
  )
    return json({ error: "Invalid origin." }, 403);
  const auth = await (deps.sessions ?? sessions)(request, env);
  if (read && !auth.admin)
    return json({ error: "Owner access required." }, 403);
  const now = deps.now?.() ?? new Date();
  const week = usageWeek(now);
  let metric;
  let token;
  let email;
  let tabId;
  if (!read) {
    token = request.headers
      .get("authorization")
      ?.match(/^Bearer (\S{1,8192})$/)?.[1];
    if (!auth.site || !token || !env.VITE_FIREBASE_PROJECT_ID)
      return json({ error: "Account sign-in required." }, 401);
    metric = url.searchParams.get("event");
    if (!["active", "signups", "heartbeat"].includes(metric))
      return json({ error: "Unknown usage event." }, 400);
    if (metric === "heartbeat") {
      tabId = request.headers.get("x-cramly-tab");
      if (!tabIdPattern.test(tabId ?? ""))
        return json({ error: "Invalid tab." }, 400);
    }
    try {
      if (metric === "signups")
        email = await (deps.verifySignup ?? firebaseSignupEmail)(token, env.VITE_FIREBASE_PROJECT_ID);
      else
        await (deps.verify ?? firebaseAccount)(token, env.VITE_FIREBASE_PROJECT_ID);
    } catch {
      return json({ error: "Account sign-in required." }, 401);
    }
    if (
      (metric === "active" && readCookie(request, reportedCookie) === week) ||
      (metric === "signups" && readCookie(request, signupCookie) === "1")
    )
      return json({ week });
    const allowed = deps.allowReport
      ? await deps.allowReport(now)
      : await (metric === "heartbeat" ? allowHeartbeat : allowReport)(
          metric === "heartbeat" ? "heartbeat" : "report",
          env,
          { now: deps.now ? now : undefined },
        );
    if (!allowed)
      return json({ error: "Too many usage reports." }, 429);
  }
  try {
    const db = deps.db ?? database(env);
    if (read) {
      const view = url.searchParams.get("view");
      if (view === "online") {
        const { rows: [online] } = await db.query(
          `SELECT count(*)::text AS online FROM usage_presence
           WHERE last_seen >= now() - interval '2 minutes'`,
        );
        return json(online);
      }
      if (view === "signup-emails") {
        const { rows: [report] } = await db.query(
          `SELECT (SELECT count(*)::text FROM usage_signup_emails) AS total,
             COALESCE(json_agg(entries ORDER BY created_at DESC, email), '[]') AS entries
           FROM (SELECT email, created_at FROM usage_signup_emails
                 ORDER BY created_at DESC, email LIMIT 200) entries`,
        );
        return json(report);
      }
      if (view !== null) return json({ error: "Unknown usage view." }, 400);
      const {
        rows: [report],
      } = await db.query(
        `SELECT min(period_start)::text AS "trackingSince",
           COALESCE(sum(count) FILTER (WHERE metric = 'signups'), 0)::text AS "signups",
           COALESCE(sum(count) FILTER (WHERE metric = 'invites'), 0)::text AS "invitesAccepted",
           (SELECT count(*)::text FROM class_pacing_members) AS "currentMemberships"
         FROM usage_counts`,
      );
      const { rows: weeks } = await db.query(
        `SELECT to_char(week, 'YYYY-MM-DD') AS "week",
           COALESCE(sum(count) FILTER (WHERE metric = 'active'), 0)::text AS "active",
           COALESCE(sum(count) FILTER (WHERE metric = 'signups'), 0)::text AS "signups",
           COALESCE(sum(count) FILTER (WHERE metric = 'invites'), 0)::text AS "invitesAccepted"
         FROM generate_series($1::date - 77, $1::date::timestamp, interval '1 week') AS weeks(week)
         LEFT JOIN usage_counts ON period_start = week::date
         WHERE week::date >= $2::date
         GROUP BY week ORDER BY week DESC`,
        [week, report.trackingSince],
      );
      return json({ ...report, weeks });
    }
    if (metric === "heartbeat") {
      await db.query(
        `INSERT INTO usage_presence (tab_id, last_seen) VALUES ($1, now())
         ON CONFLICT (tab_id) DO UPDATE SET last_seen = EXCLUDED.last_seen`,
        [tabId],
      );
      await db.query("DELETE FROM usage_presence WHERE last_seen < now() - interval '5 minutes'");
      return new Response(null, { status: 204, headers: privateHeaders() });
    }
    let createdAt;
    if (metric === "signups") {
      createdAt = await recentlyCreated(
        token,
        env.VITE_FIREBASE_API_KEY,
        now,
        deps.fetch ?? fetch,
      );
      if (!createdAt) return json({ error: "New account required." }, 403);
    }
    await db.query(
      `INSERT INTO usage_counts (metric, period_start, count) VALUES ($1, $2, 1)
       ON CONFLICT (metric, period_start) DO UPDATE SET count = usage_counts.count + 1`,
      [metric, week],
    );
    if (createdAt && email) {
      try {
        await db.query(
          `INSERT INTO usage_signup_emails (email, created_at) VALUES ($1, $2)
           ON CONFLICT (email) DO NOTHING`,
          [email, createdAt],
        );
      } catch {
        // The optional email list should not interrupt the aggregate counter.
      }
    }
    const marker =
      metric === "active"
        ? `${reportedCookie}=${week}; Max-Age=604800`
        : `${signupCookie}=1; Max-Age=${signupWindowSeconds}`;
    const secure = url.protocol === "https:" ? "; Secure" : "";
    return json({ week }, 200, {
      "Set-Cookie": `${marker}; Path=/api/usage; HttpOnly; SameSite=Strict${secure}`,
    });
  } catch {
    return unavailable();
  }
}
