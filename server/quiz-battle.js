import { randomUUID } from "node:crypto";
import { classWeek, unitWeeks } from "../src/class-pacing.js";
import {
  battleDurationMs,
  battleQuestions,
  battleScore,
  rankRacers,
} from "../src/quiz-battle.js";
import { database } from "./database.js";
import { firebaseAccount } from "./firebase-account.js";
import { privateHeaders, sessions } from "./security.js";

export const battleBodyLimit = 64 * 1024;
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const weekMs = 7 * 86400000;
const json = (value, status = 200) =>
  Response.json(value, { status, headers: privateHeaders() });
const error = (message, status = 400) => json({ error: message }, status);
const unavailable = () => error("Quiz Battle is unavailable right now.", 503);

async function view(query, race, account, now) {
  const rows = await query(
    `SELECT racer, nickname, score, elapsed_ms AS "elapsedMs",
       started_ms AS started, account = $2 AS you
     FROM quiz_battle_racers WHERE battle_id = $1 AND (score IS NOT NULL OR account = $2)`,
    [race.id, account],
  );
  const player = rows.find((row) => row.you);
  const remainingMs = player
    ? Math.max(0, battleDurationMs - (now() - Number(player.started)))
    : 0;
  const phase = !player
    ? "ready"
    : player.score !== null
      ? "finished"
      : remainingMs
        ? "racing"
        : "expired";
  return {
    id: race.id,
    title: race.title,
    questionCount: race.questions.length,
    phase,
    remainingMs: phase === "racing" ? remainingMs : 0,
    questions:
      phase === "racing"
        ? race.questions.map(({ prompt, options }) => ({ prompt, options }))
        : [],
    standings: rankRacers(
      rows.flatMap(({ score, elapsedMs, racer, nickname, you }) =>
        score === null ? [] : [{ score, elapsedMs, racer, nickname, you }],
      ),
    ),
  };
}

async function run(db, account, body, now) {
  const query = async (sql, args) => (await db.query(sql, args)).rows;
  const { action, classId, battleId } = body;
  if (!["view", "publish", "start", "finish"].includes(action))
    return error("Unknown battle action.");
  if (typeof classId !== "string" || !uuidPattern.test(classId))
    return error("Class schedule not found.", 404);
  const [schedule] = await query(
    `SELECT to_char(p.start_date, 'YYYY-MM-DD') AS "startDate",
       p.units, p.revision, p.owner_account = $1 AS owner
     FROM class_pacing p WHERE p.id = $2 AND (p.owner_account = $1 OR EXISTS (
       SELECT 1 FROM class_pacing_members m WHERE m.class_id = p.id AND m.account = $1
     ))`,
    [account, classId],
  );
  if (!schedule) return error("Class schedule not found.", 404);
  const week = classWeek(schedule.startDate, now());
  const current = unitWeeks(schedule.units).find(
    (unit) => week >= unit.startWeek && week <= unit.endWeek,
  );
  if (!current) {
    return action === "view"
      ? json({ topic: null, week, battle: null })
      : error("There is no topic scheduled for this week.", 409);
  }
  const { title: topic } = current;
  if (action === "publish") {
    if (!schedule.owner)
      return error("Only the class owner can post a battle.", 403);
    if (body.week !== week || body.topic !== topic)
      return error(
        "This week's topic changed. Refresh the class and try again.",
        409,
      );
    const questions = battleQuestions(body.questions);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 120 || title.includes("\0") || !questions)
      return error(
        "Choose a quiz with valid multiple-choice questions and a title of at most 120 characters.",
      );
    const [race] = await query(
      `INSERT INTO quiz_battles (id, class_id, week, topic, title, questions)
       SELECT $1, p.id, $3, $4, $5, $6 FROM class_pacing p WHERE p.id = $2 AND p.revision = $7
       ON CONFLICT (class_id, week, topic) DO NOTHING RETURNING id, title, questions`,
      [
        randomUUID(),
        classId,
        week,
        topic,
        title,
        JSON.stringify(questions),
        schedule.revision,
      ],
    );
    if (!race)
      return error(
        "A battle is already posted or the schedule changed. Refresh and try again.",
        409,
      );
    return json(
      { topic, week, battle: await view(query, race, account, now) },
      201,
    );
  }
  const [race] = await query(
    `SELECT id, title, questions FROM quiz_battles WHERE class_id = $1 AND week = $2 AND topic = $3`,
    [classId, week, topic],
  );
  if (action === "view")
    return json({
      topic,
      week,
      battle: race ? await view(query, race, account, now) : null,
    });
  if (!race || battleId !== race.id)
    return error(
      "This week's battle changed. Open the latest battle and try again.",
      409,
    );
  if (schedule.owner)
    return error("The host can watch the leaderboard but can't enter.", 403);
  if (action === "start") {
    const started = now();
    if (
      Date.parse(schedule.startDate) + week * weekMs - started <
      battleDurationMs
    )
      return error(
        "This week's battle is closing. No new races can start.",
        409,
      );
    const nickname =
      typeof body.nickname === "string" ? body.nickname.trim() : "";
    if (!/^[\p{L}\p{N} _-]{1,24}$/u.test(nickname))
      return error(
        "Use a racing nickname of 1–24 letters, numbers, spaces, dashes or underscores.",
      );
    await query(
      `INSERT INTO quiz_battle_racers (battle_id, account, racer, nickname, started_ms)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (battle_id, account) DO NOTHING`,
      [race.id, account, randomUUID(), nickname, started],
    );
  } else {
    const score = battleScore(race.questions, body.picks);
    if (score === null) return error("Pick one answer for each question.");
    const finished = now();
    const updated = await query(
      `UPDATE quiz_battle_racers SET score = $3,
       elapsed_ms = GREATEST($4::bigint - started_ms, 0)
       WHERE battle_id = $1 AND account = $2 AND score IS NULL
       AND $4::bigint - started_ms < $5::bigint RETURNING racer`,
      [race.id, account, score, finished, battleDurationMs],
    );
    if (!updated.length) {
      const result = await view(query, race, account, now);
      if (result.phase !== "finished")
        return error(
          "That race is not running. The timer may have run out.",
          409,
        );
      return json({ topic, week, battle: result });
    }
  }
  return json({ topic, week, battle: await view(query, race, account, now) });
}

export async function handleQuizBattle(request, env = process.env, deps = {}) {
  if (request.method !== "POST") return error("POST required.", 405);
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return error("Open Lernvane to use Quiz Battle.", 403);
  if (!env.VITE_FIREBASE_PROJECT_ID) return unavailable();
  let account;
  try {
    const token = request.headers
      .get("authorization")
      ?.match(/^Bearer (\S{1,8192})$/)?.[1];
    if (!token || !(await (deps.sessions ?? sessions)(request, env)).site)
      return error("Sign in to use Quiz Battle.", 401);
    account = await (deps.verify ?? firebaseAccount)(
      token,
      env.VITE_FIREBASE_PROJECT_ID,
    );
  } catch {
    return error("Sign in to use Quiz Battle.", 401);
  }
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return error("Send a JSON request.", 415);
  let body;
  try {
    let size = 0;
    const chunks = [];
    for await (const chunk of request.body ?? []) {
      size += chunk.byteLength;
      if (size > battleBodyLimit) return error("This quiz is too large.", 413);
      chunks.push(chunk);
    }
    body = JSON.parse(Buffer.concat(chunks, size).toString("utf8"));
    if (!body || typeof body !== "object" || Array.isArray(body))
      return error("Invalid battle request.");
  } catch {
    return error("Invalid battle request.");
  }
  try {
    const db = deps.db ?? (env.CRAMLY_DATABASE_URL ? database(env) : null);
    return db
      ? await run(db, account, body, deps.now ?? Date.now)
      : unavailable();
  } catch (cause) {
    if (cause?.code === "42P01")
      return json(
        {
          code: "quiz_battle_not_set_up",
          error: "Quiz Battle isn't set up yet.",
        },
        503,
      );
    return unavailable();
  }
}
