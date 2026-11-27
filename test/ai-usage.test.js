import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { AI_LIMITS, aiBucket } from "../docs/ai-policy.js";

test("AI plan limits share one writing allowance and Max has no daily cap", () => {
  assert.deepEqual(AI_LIMITS, {
    free: { quiz: 3, tutor: 10, writing: 0 },
    pro: { quiz: 10, tutor: 30, writing: 5 },
    max: { quiz: null, tutor: null, writing: null },
  });
  for (const kind of ["guide", "summary", "essay", "teacher-practice"])
    assert.equal(aiBucket(kind), "writing");
  assert.equal(aiBucket("other"), null);
});

const databaseUrl = process.env.CRAMLY_TEST_DATABASE_URL;
test("Postgres reservations enforce concurrent daily and shared monthly limits", {
  skip: !databaseUrl,
}, async () => {
  const { default: pg } = await import("pg");
  const { aiUsageStore } = await import("../server/ai-usage.js");
  const schema = "ai_" + randomUUID().replaceAll("-", "");
  const admin = new pg.Pool({ connectionString: databaseUrl });
  const db = new pg.Pool({ connectionString: databaseUrl, options: "-c search_path=" + schema });
  try {
    await admin.query("CREATE SCHEMA " + schema);
    await db.query(await readFile(new URL("../scripts/ai-usage.sql", import.meta.url), "utf8"));
    const store = aiUsageStore({}, db);
    const requests = await Promise.all(
      Array.from({ length: 4 }, () => store.reserve("student", "quiz", 3, 100, 350)),
    );
    const reserved = requests.filter((request) => request.id);
    assert.equal(reserved.length, 3);
    assert.equal(requests.find((request) => !request.id).reason, "daily");
    assert.deepEqual(await store.reserve("another", "tutor", null, 100, 350), { reason: "budget" });
    await store.settle(reserved[0].id, false, 20);
    await store.settle(reserved[1].id, true, 50);
    assert.equal((await store.remaining("student", "free")).quiz, 1);
    assert.ok((await store.reserve("another", "tutor", null, 100, 350)).id);
    assert.equal((await store.remaining("student", "max")).quiz, null);
  } finally {
    await db.end();
    await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
    await admin.end();
  }
});
