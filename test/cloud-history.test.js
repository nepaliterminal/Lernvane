import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { grade, finished, chooseAnswer } from "../src/max/mock-exams/exam.ts";
import { initialState } from "../src/model.ts";
import {
  studySnapshot,
  BACKUP_REQUEST_BYTES,
} from "../src/max/cloud-history/snapshot.js";
import { handleCloudHistory } from "../server/cloud-history.js";
import { studyEvents, postgresCloudStore } from "../server/cloud-store.js";

import {
  scheduleBackup,
  scheduleExpiry,
} from "../src/max/cloud-history/expiry.js";
import { withSessionIds } from "../src/session-history.js";
import { withoutTimer } from "../src/focus-timer.js";

const call = (body, deps, headers) =>
  handleCloudHistory(
    new Request("https://example.test/api/cloud-history", {
      method: "POST",
      headers: { "x-archive-epoch": "0", ...headers },
      body: JSON.stringify(body),
    }),
    {},
    deps,
  );
const state = () => ({
  ...initialState(),
  notes: [
    {
      id: "n",
      subject: "s",
      title: "A note",
      body: "study text",
      updated: "2026-11-24",
    },
  ],
  attempts: [
    {
      id: "a",
      subject: "s",
      quiz: "q",
      correct: 1,
      total: 1,
      date: "2026-11-24",
      topics: [],
    },
  ],
  sessions: [
    { id: "one", date: "2026-11-24", minutes: 25 },
    { id: "two", date: "2026-11-24", minutes: 25 },
  ],
});

const submittedExam = {
  id: "paper",
  label: "Biology",
  deadline: 4102444800000,
  submitted: true,
  questions: [
    {
      prompt: "First?",
      options: ["A", "B"],
      answer: 1,
      explanation: "Because B.",
    },
    { prompt: "Second?", options: ["A", "B"], answer: 0 },
  ],
  answers: [1, null],
};

test("submitting then immediately clearing archives the result only with automatic backup on", () => {
  for (const enabled of [true, false]) {
    const saves = [],
      timers = new Map();
    const clock = {
      setTimeout(fn) {
        const id = Symbol();
        timers.set(id, fn);
        return id;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
    };
    const active = { ...submittedExam, submitted: false };
    const render = (previous, exam) =>
      scheduleBackup(
        enabled,
        previous,
        exam,
        () =>
          saves.push(studySnapshot({ ...state(), mockExam: exam }).mockExam),
        8000,
        clock,
      );
    const stopActive = render(undefined, active);
    stopActive?.();
    const stopSubmitted = render(active, submittedExam);
    stopSubmitted?.();
    render(submittedExam, undefined);
    assert.deepEqual(saves, enabled ? [submittedExam] : []);
    for (const fn of timers.values()) fn();
    assert.deepEqual(saves, enabled ? [submittedExam, undefined] : []);
  }
});

test("an untouched mock paper gets an automatic backup at expiry", () => {
  let now = 100,
    pending,
    saves = 0;
  const timers = {
    setTimeout(fn, ms) {
      pending = { fn, ms };
      return 1;
    },
    clearTimeout() {
      pending = undefined;
    },
  };
  const cancel = scheduleExpiry(
    { submitted: false, deadline: 110 },
    () => saves++,
    () => now,
    timers,
  );
  assert.equal(pending.ms, 10);
  now = 110;
  pending.fn();
  assert.equal(saves, 1);
  cancel();
  assert.equal(pending, undefined);
});

test("cloud snapshots preserve completed mock papers but not a running exam or unknown fields", () => {
  const s = state();
  const paper = {
    ...submittedExam,
    privateValue: "omit",
    questions: submittedExam.questions.map((q) => ({
      ...q,
      internalNote: "omit",
    })),
  };
  assert.deepEqual(
    studySnapshot({ ...s, mockExam: paper }).mockExam,
    submittedExam,
  );
  assert.deepEqual(
    studySnapshot({ ...s, mockExam: { ...paper, submitted: false } }),
    s,
  );
  const premature = { ...paper, submitted: false, expired: true };
  assert.deepEqual(studySnapshot({ ...s, mockExam: premature }), s);
  const expired = { ...submittedExam, submitted: false, deadline: 1 };
  assert.deepEqual(studySnapshot({ ...s, mockExam: expired }).mockExam, {
    ...expired,
    expired: true,
  });
  const archived = studySnapshot({ ...s, mockExam: expired }).mockExam;
  assert.equal(finished(archived, 0), true);
  assert.equal(chooseAnswer(archived, 1, 1, 0), archived);
  assert.equal(
    studySnapshot({ ...s, mockExam: premature }, { trustArchivedExpiry: true })
      .mockExam.submitted,
    false,
  );
  assert.throws(
    () => studySnapshot({ ...s, mockExam: { ...paper, answers: [2, null] } }),
    /Invalid workspace/,
  );
});

test("a fast device cannot silently save a backup missing its expired result", async () => {
  const paper = { ...submittedExam, submitted: false, expired: true };
  const deps = {
    requireMax: async () => ({ account: "owner" }),
    store: {
      save() {
        assert.fail("partial backup written");
      },
    },
  };
  const response = await call(
    { action: "save", workspace: { ...state(), mockExam: paper } },
    deps,
  );
  assert.equal(response.status, 409);
  assert.ok((await response.json()).retryAfterMs > 0);
  const stored = [];
  deps.store.save = (_account, s) => {
    stored.push(s);
    return { created: true };
  };
  const elapsed = { ...paper, deadline: 1 };
  assert.equal(
    (
      await call(
        { action: "save", workspace: { ...state(), mockExam: elapsed } },
        deps,
      )
    ).status,
    200,
  );
  assert.deepEqual(stored[0].mockExam, elapsed);
});

test("cloud snapshots are allowlisted and reject invalid imports before writing", async () => {
  const s = state();
  assert.deepEqual(
    studySnapshot({
      ...s,
      focusTimer: {},
      pendingFocusReward: "x",
      settings: {},
      access: {},
      notes: [{ ...s.notes[0], accidental: "private" }],
    }),
    s,
  );
  assert.throws(() => studySnapshot({ ...s, classicCardOffsets: { x: -1 } }));
  assert.throws(() => studySnapshot({ ...s, attempts: [{}] }));
  let touched = false;
  const deps = {
    requireMax: async () => ({ account: "owner" }),
    store: {
      save() {
        touched = true;
      },
    },
  };
  assert.equal(
    (await call({ action: "save", workspace: { ...s, notes: [null] } }, deps))
      .status,
    400,
  );
  assert.equal(
    (
      await call({ action: "save", workspace: s }, deps, {
        "Content-Length": String(BACKUP_REQUEST_BYTES + 1),
      })
    ).status,
    413,
  );
  assert.equal(
    (
      await call(
        {
          action: "save",
          workspace: { ...s, name: "ü".repeat(BACKUP_REQUEST_BYTES / 2) },
        },
        deps,
      )
    ).status,
    413,
  );
  assert.equal(touched, false);
});

test("all actions fail closed or use the authenticated account, never a submitted owner", async () => {
  for (const action of ["save", "backups", "history", "restore", "erase"]) {
    const rejected = await call(
      { action },
      {
        requireMax: async () => ({
          response: new Response(null, { status: 403 }),
        }),
        get store() {
          assert.fail("accessed storage before authorization");
        },
      },
    );
    assert.equal(rejected.status, 403);
  }
  let seen = [];
  const deps = {
    requireMax: async () => ({ account: "actual" }),
    store: {
      save(account, data) {
        seen.push(account);
        assert.deepEqual(data, state());
        return { created: true };
      },
      backups(account) {
        seen.push(account);
        return { rows: [], next: null };
      },
      history(account) {
        seen.push(account);
        return { rows: [], next: null };
      },
      read(account) {
        seen.push(account);
        return undefined;
      },
      erase(account) {
        seen.push(account);
      },
    },
  };
  for (const [request, status] of [
    [{ action: "save", workspace: state() }, 200],
    [{ action: "backups" }, 200],
    [{ action: "history" }, 200],
    [{ action: "restore", id: "7" }, 404],
    [{ action: "erase", confirm: true }, 200],
    [{ action: "erase" }, 400],
    [{ action: "restore", id: "0" }, 400],
    [{ action: "backups", before: "9223372036854775808" }, 400],
    [{ action: "history", before: "wrong" }, 400],
  ]) {
    const response = await call({ ...request, account: "other" }, deps);
    assert.equal(response.status, status);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  assert.deepEqual(seen, Array(5).fill("actual"));
});

test("a long emoji label still produces PostgreSQL-compatible Unicode", () => {
  const s = state();
  s.quizzes = [{ id: "q", title: "a".repeat(159) + "📚" }];
  s.subjects = [{ id: "s", name: "b".repeat(99) + "📚" }];
  const { detail } = studyEvents(s)[0];
  assert.equal(detail.title, "a".repeat(159));
  assert.equal(detail.subject, "b".repeat(99));
});

test("file export on LAN HTTP works without randomUUID or writable storage", (t) => {
  t.mock.method(crypto, "randomUUID", () => {
    throw Error("secure context required");
  });
  const s = { ...state(), sessions: [{ date: "2026-11-24", minutes: 25 }] };
  const blocked = {
    getItem() {
      throw Error("storage blocked");
    },
  };
  const file = withSessionIds(s, "lan-user", blocked);
  assert.match(file.sessions[0].id, /^legacy:[a-f0-9]{32}:/);
  assert.deepEqual(withSessionIds(s, "lan-user", blocked), file);
});

test("history identifiers survive restores and distinguish repeated focus sessions", () => {
  const s = state();
  s.sessions.push(...Array(2).fill({ date: "2026-11-24", minutes: 25 }));
  const device = (id) => ({ getItem: () => id, setItem: () => {} });
  const a = withSessionIds(s, "owner", device("A"));
  const b = withSessionIds(s, "owner", device("B"));
  const events = studyEvents(a);
  assert.equal(new Set(events.map((e) => e.key)).size, 5);
  const file = JSON.stringify(
    withoutTimer(withSessionIds(s, "owner", device("A"))),
  );
  for (const restored of [studySnapshot(a), JSON.parse(file)]) {
    assert.deepEqual(
      studyEvents(withSessionIds(restored, "owner", device("B"))),
      events,
    );
  }
  assert.equal(
    new Set([...events, ...studyEvents(b)].map((e) => e.key)).size,
    7,
  );
});

test(
  "Postgres preserves versions from two devices, deduplicates events, and isolates paged history and erasure",
  { skip: !process.env.CRAMLY_TEST_DATABASE_URL },
  async () => {
    const cfg = { connectionString: process.env.CRAMLY_TEST_DATABASE_URL };
    const admin = new pg.Pool(cfg),
      schema = "cloud_test_" + randomUUID().replaceAll("-", "");
    const db = new pg.Pool({ ...cfg, options: "-c search_path=" + schema });
    try {
      await admin.query("CREATE SCHEMA " + schema);
      const sql = await readFile(
        new URL("../scripts/cloud-history.sql", import.meta.url),
        "utf8",
      );
      await db.query(sql);
      await db.query(sql);
      const store = postgresCloudStore(db);
      const deps = {
        requireMax: async () => ({ account: "exam-owner" }),
        store,
      };
      const deviceA = { ...state(), mockExam: submittedExam };
      assert.equal(
        (await call({ action: "save", workspace: deviceA }, deps)).status,
        200,
      );
      const versions = await (await call({ action: "backups" }, deps)).json();
      const response = await call(
        { action: "restore", id: versions.rows[0].id },
        deps,
      );
      assert.equal(response.status, 200);
      const deviceB = studySnapshot((await response.json()).workspace);
      assert.deepEqual(deviceB.mockExam, deviceA.mockExam);
      assert.deepEqual(grade(deviceB.mockExam), {
        correct: 1,
        skipped: 1,
        percent: 50,
        letter: "F",
      });
      // The older capture finishes last after waiting for the server's exam clock.
      const delayed = { ...deviceA, name: "before newer edits" };
      const epoch = await (await call({ action: "epoch" }, deps)).json();
      const earlierCapture = String(epoch.capturedAt - 60_000);
      const late = await call({ action: "save", workspace: delayed }, deps, {
        "x-archive-captured-at": earlierCapture,
      });
      assert.equal(late.status, 200);
      const ordered = await store.backups("exam-owner", null);
      assert.equal(ordered.rows[0].id, versions.rows[0].id);
      const previous = await store.backups("exam-owner", ordered.rows[0].id);
      assert.equal(previous.rows.length, 1);
      assert.deepEqual(
        await store.read("exam-owner", previous.rows[0].id),
        delayed,
      );
      const original = { ...state(), classicCardOffsets: { larger: 4, x: 8 } };
      assert.deepEqual(await store.save("reordered", original, "0"), {
        created: true,
      });
      const roundTrip = await store.read(
        "reordered",
        (await store.backups("reordered", null)).rows[0].id,
      );
      assert.deepEqual(
        await store.save("reordered", studySnapshot(roundTrip), "0"),
        { created: false },
      );
      const [a, b] = await Promise.all([
        store.save("owner", state(), "0"),
        store.save("owner", state(), "0"),
      ]);
      assert.notEqual(a.created, b.created);
      for (let i = 0; i < 23; i++) {
        const s = state();
        s.attempts[0].id = "quiz-" + i;
        s.name = "device-" + i;
        await store.save("owner", s, "0");
      }
      await store.save("other", state(), "0");
      const newer = await store.backups("owner", null),
        older = await store.backups("owner", newer.next);
      assert.equal(newer.rows.length, 20);
      assert.equal(older.rows.length, 4);
      assert.equal(older.next, null);
      const ids = [...newer.rows, ...older.rows].map((r) => r.id);
      assert.equal(new Set(ids).size, 24);
      assert.equal(await store.read("other", ids[0]), undefined);
      assert.deepEqual(await store.read("owner", ids.at(-1)), state());
      const recent = await store.history("owner", null),
        earlier = await store.history("owner", recent.next);
      assert.equal(
        new Set([...recent.rows, ...earlier.rows].map((e) => e.key)).size,
        26,
      );
      assert.equal(earlier.next, null);
      const oldEpoch = await store.epoch("owner");
      await store.erase("owner");
      assert.notEqual(await store.epoch("owner"), oldEpoch);
      assert.deepEqual(await store.save("owner", state(), oldEpoch), {
        stale: true,
      });
      assert.deepEqual(await store.history("owner", null), {
        rows: [],
        next: null,
      });
      assert.deepEqual(await store.backups("owner", null), {
        rows: [],
        next: null,
      });
      assert.equal((await store.history("other", null)).rows.length, 3);
      assert.equal((await store.backups("other", null)).rows.length, 1);
    } finally {
      await db.end();
      await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      await admin.end();
    }
  },
);
