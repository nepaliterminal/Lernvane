import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import pg from "pg";
import { handleClassPacing } from "../server/class-pacing.js";
import { battleBodyLimit, handleQuizBattle } from "../server/quiz-battle.js";
import {
  battleDurationMs,
  battleQuestions,
  battleScore,
  rankRacers,
} from "../src/quiz-battle.js";

const origin = "https://study.example";
const env = { VITE_FIREBASE_PROJECT_ID: "battle-test" };
const deps = {
  sessions: async () => ({ site: true }),
  verify: async (token) => token,
};
const post = (path, account, body, headers) =>
  new Request(origin + path, {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      authorization: "Bearer " + account,
      ...headers,
    },
    body: JSON.stringify(body),
  });
const questions = [
  {
    prompt:
      "This worksheet uses examples from last week's math class. ".repeat(10) +
      "Which is a fraction?",
    options: ["1/2", "Red"],
    answer: 0,
  },
  { prompt: "What is half of 8?", options: ["4", "8"], answer: 0 },
];

test("battle uses valid multiple-choice quizzes and ranks by score, speed, then shared rank", () => {
  assert.ok(questions[0].prompt.length > 500);
  assert.equal(
    battleQuestions([{ ...questions[0], options: ["4", " 4 "] }]),
    null,
  );
  assert.equal(battleQuestions([{ ...questions[0], answer: 2 }]), null);
  assert.deepEqual(
    battleQuestions(
      questions.map((q) => ({ ...q, explanation: "private note" })),
    ),
    questions,
  );
  assert.equal(battleScore(questions, [0, null]), null);
  assert.equal(battleScore(questions, [0]), null);
  assert.equal(battleScore(questions, [0, 2]), null);
  assert.equal(battleScore(questions, [0, 1]), 1);
  const results = rankRacers([
    { racer: "quick", score: 1, elapsedMs: 900 },
    { racer: "b", score: 2, elapsedMs: 1200 },
    { racer: "slow", score: 2, elapsedMs: 1500 },
    { racer: "a", score: 2, elapsedMs: 1200 },
  ]);
  assert.deepEqual(
    results.map(({ racer, rank }) => [racer, rank]),
    [
      ["a", 1],
      ["b", 1],
      ["slow", 3],
      ["quick", 4],
    ],
  );
});

test("battle rejects cross-origin, unsigned and oversized requests before storage", async () => {
  let storageRead = false;
  const blocked = {
    ...deps,
    get db() {
      storageRead = true;
      throw Error("Unexpected storage call");
    },
  };
  const call = (body, headers) =>
    handleQuizBattle(
      post("/api/quiz-battle", "student", body, headers),
      env,
      blocked,
    );
  assert.equal(
    (await call({}, { origin: "https://outside.example" })).status,
    403,
  );
  assert.equal((await call({}, { authorization: "" })).status, 401);
  assert.equal((await call("x".repeat(battleBodyLimit))).status, 413);
  assert.equal(storageRead, false);
});

test(
  "classmates race a snapshot of the current topic once; the server scores and times every finish",
  { skip: !process.env.CRAMLY_TEST_DATABASE_URL },
  async () => {
    const config = { connectionString: process.env.CRAMLY_TEST_DATABASE_URL };
    const schema = "battle_test_" + randomUUID().replaceAll("-", "");
    const admin = new pg.Pool(config);
    const db = new pg.Pool({ ...config, options: "-c search_path=" + schema });
    let now = Date.parse("2026-10-06T12:00:00Z");
    async function call(account, body, status = 200, pacing = false) {
      const path = pacing ? "/api/class-pacing" : "/api/quiz-battle";
      const response = await (pacing ? handleClassPacing : handleQuizBattle)(
        post(path, account, body),
        env,
        { ...deps, db, now: () => now },
      );
      const result = await response.json();
      assert.equal(response.status, status, JSON.stringify(result));
      assert.match(response.headers.get("cache-control"), /no-store/);
      return result;
    }
    try {
      await admin.query("CREATE SCHEMA " + schema);
      const migration = await readFile(
        new URL("../scripts/class-pacing.sql", import.meta.url),
        "utf8",
      );
      const battleSchema = migration.indexOf(
        "CREATE TABLE IF NOT EXISTS quiz_battles",
      );
      assert.ok(battleSchema > 0);
      await db.query(migration.slice(0, battleSchema));
      const schedule = {
        action: "create",
        name: "Math",
        startDate: "2026-09-29",
        units: [
          { title: "Place value", weeks: 1 },
          { title: "Fractions", weeks: 2 },
        ],
      };
      const {
        id: classId,
        invite,
        revision,
      } = await call("owner", schedule, 201, true);
      for (const account of ["first", "second", "expired", "removed"])
        await call(account, { action: "join", invite }, 200, true);
      const publish = {
        action: "publish",
        classId,
        week: 2,
        topic: "Fractions",
        title: "Fraction dash",
        questions,
      };
      const read = { action: "view", classId };
      assert.deepEqual(await call("first", read, 503), {
        code: "quiz_battle_not_set_up",
        error: "Quiz Battle isn't set up yet.",
      });
      assert.equal(
        (await call("first", { action: "get", id: classId }, 200, true)).name,
        "Math",
      );
      await db.query(migration);
      await db.query(migration);
      assert.deepEqual(await call("first", read), {
        topic: "Fractions",
        week: 2,
        battle: null,
      });
      await call("outsider", read, 404);
      await call("first", publish, 403);
      await call("owner", { ...publish, topic: "Place value" }, 409);
      const { battle } = await call("owner", publish, 201);
      await call("owner", publish, 409);
      assert.deepEqual(battle.questions, []);
      assert.deepEqual((await call("second", read)).battle.questions, []);
      const start = {
        action: "start",
        classId,
        battleId: battle.id,
        nickname: "FastFox",
      };
      const finish = {
        action: "finish",
        classId,
        battleId: battle.id,
        picks: [0, 0],
        score: 99,
        elapsedMs: 0,
      };
      await call("outsider", start, 404);
      await call("owner", start, 403);
      await call("first", finish, 409);
      const started = (await call("first", start)).battle;
      assert.equal(started.remainingMs, battleDurationMs);
      assert.deepEqual(
        started.questions,
        questions.map(({ prompt, options }) => ({ prompt, options })),
      );
      assert.deepEqual((await call("second", read)).battle.questions, []);
      now += 4_000;
      assert.equal(
        (await call("first", { ...start, nickname: "AnotherName" })).battle
          .remainingMs,
        battleDurationMs - 4_000,
      );
      await call("first", { ...finish, picks: [1, 99] }, 400);
      await call("first", finish);
      await call("second", { ...start, nickname: "SwiftCat" });
      now += 2_000;
      await call("second", finish);
      const results = (await call("first", { ...finish, picks: [1, 1] }))
        .battle;
      assert.equal(results.phase, "finished");
      assert.deepEqual(results.questions, []);
      assert.deepEqual(
        results.standings.map(({ nickname, score, elapsedMs, you }) => ({
          nickname,
          score,
          elapsedMs,
          you,
        })),
        [
          { nickname: "SwiftCat", score: 2, elapsedMs: 2_000, you: false },
          { nickname: "FastFox", score: 2, elapsedMs: 4_000, you: true },
        ],
      );
      assert.ok(results.standings.every((r) => !("account" in r)));
      assert.equal(
        (await call("removed", { ...start, nickname: "RemovedRacer" })).battle.phase,
        "racing",
      );
      assert.equal((await call("removed", read)).battle.questions.length, questions.length);
      const { memberId } = await call(
        "removed",
        { action: "get", id: classId },
        200,
        true,
      );
      await call("owner", { action: "revoke-invite", id: classId }, 200, true);
      await call("owner", { action: "remove-member", id: classId, memberId }, 200, true);
      await call("removed", { action: "join", invite }, 404, true);
      for (const action of [read, start, finish, publish]) {
        assert.deepEqual(await call("removed", action, 404), {
          error: "Class schedule not found.",
        });
      }
      const { rows } = await db.query(
        "SELECT score FROM quiz_battle_racers WHERE battle_id = $1 AND account = $2",
        [battle.id, "removed"],
      );
      assert.deepEqual(rows, [{ score: null }]);
      assert.deepEqual((await call("first", read)).battle.standings, results.standings);
      assert.equal((await call("owner", read)).battle.id, battle.id);
      await call("expired", { ...start, nickname: "TooSlow" });
      now += battleDurationMs;
      await call("expired", finish, 409);
      assert.equal((await call("expired", read)).battle.phase, "expired");
      now = Date.parse("2026-10-13T00:00:00Z");
      assert.deepEqual(await call("first", read), {
        topic: "Fractions",
        week: 3,
        battle: null,
      });
      await call("owner", { ...publish, week: 3 }, 201);
      await call(
        "owner",
        {
          ...schedule,
          action: "update",
          id: classId,
          revision,
          units: [{ title: "Decimals", weeks: 3 }],
        },
        200,
        true,
      );
      assert.deepEqual(await call("first", read), {
        topic: "Decimals",
        week: 3,
        battle: null,
      });
      await call("first", start, 409);
    } finally {
      await db.end();
      await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      await admin.end();
    }
  },
);
