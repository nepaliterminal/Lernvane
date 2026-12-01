import { database } from "./database.js";
import { firebaseAccount } from "./firebase-account.js";
import { privateHeaders, readCookie, sessions } from "./security.js";
import { usageWeek } from "../src/usage-week.js";

const reportedCookie = "cramly_usage_week";
const signupCookie = "cramly_usage_signup";
const signupWindowSeconds = 10 * 60;
const json = (body, status = 200, headers) =>
  Response.json(body, { status, headers: privateHeaders(headers) });
const unavailable = () => json({ error: "Usage counts are unavailable." }, 503);

let minute = -1;
let reports = 0;
function allowReport(now) {
  const current = Math.floor(now.getTime() / 60_000);
  if (minute !== current) {
    minute = current;
    reports = 0;
  }
  if (reports >= 60) return false;
  reports++;
  return true;
}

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
    return false;
  const age = now.getTime() - Number(createdAt);
  return age >= 0 && age < signupWindowSeconds * 1000;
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
  if (!read) {
    token = request.headers
      .get("authorization")
      ?.match(/^Bearer (\S{1,8192})$/)?.[1];
    if (!auth.site || !token || !env.VITE_FIREBASE_PROJECT_ID)
      return json({ error: "Account sign-in required." }, 401);
    metric = url.searchParams.get("event");
    if (metric !== "active" && metric !== "signups")
      return json({ error: "Unknown usage event." }, 400);
    try {
      await (deps.verify ?? firebaseAccount)(
        token,
        env.VITE_FIREBASE_PROJECT_ID,
      );
    } catch {
      return json({ error: "Account sign-in required." }, 401);
    }
    if (
      (metric === "active" && readCookie(request, reportedCookie) === week) ||
      (metric === "signups" && readCookie(request, signupCookie) === "1")
    )
      return json({ week });
    if (!(deps.allowReport ?? allowReport)(now))
      return json({ error: "Too many usage reports." }, 429);
  }
  try {
    const db = deps.db ?? database(env);
    if (read) {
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
    if (
      metric === "signups" &&
      !(await recentlyCreated(
        token,
        env.VITE_FIREBASE_API_KEY,
        now,
        deps.fetch ?? fetch,
      ))
    )
      return json({ error: "New account required." }, 403);
    await db.query(
      `INSERT INTO usage_counts (metric, period_start, count) VALUES ($1, $2, 1)
       ON CONFLICT (metric, period_start) DO UPDATE SET count = usage_counts.count + 1`,
      [metric, week],
    );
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
