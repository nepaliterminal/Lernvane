import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { schemaProblems } from "../scripts/check-deploy-schema.mjs";

const script = fileURLToPath(
  new URL("../scripts/check-deploy-schema.mjs", import.meta.url),
);
const run = (connectionString) =>
  spawnSync(process.execPath, [script], {
    env: { ...process.env, CRAMLY_DATABASE_URL: connectionString },
    encoding: "utf8",
    timeout: 15_000,
  });

test("the deploy preflight fails with an actionable message without a database URL", () => {
  const result = run("");
  assert.equal(result.status, 1, result.stderr);
  assert.match(
    result.stderr,
    /set CRAMLY_DATABASE_URL in the build environment/,
  );
});

test(
  "the deploy preflight rejects legacy invite columns and missing rate limits, then passes after both migrations",
  { skip: !process.env.CRAMLY_TEST_DATABASE_URL },
  async (t) => {
    const connectionString = process.env.CRAMLY_TEST_DATABASE_URL;
    const admin = new pg.Pool({ connectionString });
    const schema = "deploy_test_" + randomUUID().replaceAll("-", "");
    const url = new URL(connectionString);
    url.searchParams.set("options", "-c search_path=" + schema);
    const db = new pg.Pool({ connectionString: url.href });
    t.after(async () => {
      await db.end();
      await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      await admin.end();
    });
    await admin.query("CREATE SCHEMA " + schema);
    assert.deepEqual(await schemaProblems(db), [
      "Missing table class_pacing (scripts/class-pacing.sql).",
      "Missing table class_pacing_members (scripts/class-pacing.sql).",
      "Missing table cramly_rate_limits (scripts/rate-limits.sql).",
    ]);
    const pacing = await readFile(
      new URL("../scripts/class-pacing.sql", import.meta.url),
      "utf8",
    );
    const inviteMigration = pacing.indexOf("ALTER TABLE class_pacing");
    assert.ok(inviteMigration > 0);
    await db.query(pacing.slice(0, inviteMigration));
    const legacy = run(url.href);
    assert.equal(legacy.status, 1, legacy.stderr);
    for (const issue of [
      "class_pacing.invite must be nullable",
      "Missing column class_pacing.invite_expires_at",
      "Missing column class_pacing_members.member_id",
      "Missing table cramly_rate_limits",
    ])
      assert.ok(legacy.stderr.includes(issue), legacy.stderr);

    await db.query(pacing);
    assert.deepEqual(await schemaProblems(db), [
      "Missing table cramly_rate_limits (scripts/rate-limits.sql).",
    ]);
    await db.query(
      await readFile(
        new URL("../scripts/rate-limits.sql", import.meta.url),
        "utf8",
      ),
    );
    const migrated = run(url.href);
    assert.equal(migrated.status, 0, migrated.stderr);
    assert.match(migrated.stdout, /Database schema check passed/);
  },
);
