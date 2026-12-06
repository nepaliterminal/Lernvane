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
const run = (connectionString, { vercelEnv, strict } = {}) =>
  spawnSync(process.execPath, [script], {
    env: {
      ...process.env,
      CRAMLY_DATABASE_URL: connectionString,
      VERCEL_ENV: vercelEnv,
      DB_CHECK_STRICT: strict,
    },
    encoding: "utf8",
    timeout: 15_000,
  });

for (const [name, options, exitCode, prefix] of [
  ["local", {}, 0, /^WARNING:/],
  ["preview", { vercelEnv: "preview" }, 0, /^WARNING:/],
  [
    "production",
    { vercelEnv: "production" },
    1,
    /^Database schema check failed:/,
  ],
  ["strict opt-in", { strict: "1" }, 1, /^Database schema check failed:/],
]) {
  test(`the ${name} preflight reports missing URLs and unreachable databases`, () => {
    for (const [url, diagnostic] of [
      ["", /set CRAMLY_DATABASE_URL in the build environment/i],
      [
        "postgres://postgres@localhost/postgres?host=%2Fdev%2Fnull",
        /verify database connectivity/i,
      ],
    ]) {
      const result = run(url, options);
      assert.ifError(result.error);
      assert.equal(result.status, exitCode, result.stderr);
      assert.match(result.stderr, prefix);
      assert.match(result.stderr, diagnostic);
    }
  });
}

test(
  "the deploy preflight rejects legacy invite columns and missing rate limits, then passes after both migrations",
  { skip: !process.env.CRAMLY_TEST_DATABASE_URL },
  async (t) => {
    const connectionString = process.env.CRAMLY_TEST_DATABASE_URL;
    const admin = new pg.Pool({ connectionString });
    const schema = "deploy_test_" + randomUUID().replaceAll("-", "");
    const earlierSchema = schema + "_earlier";
    const url = new URL(connectionString);
    url.searchParams.set("options", "-c search_path=" + schema);
    const db = new pg.Pool({ connectionString: url.href });
    t.after(async () => {
      await db.end();
      await admin.query(
        `DROP SCHEMA IF EXISTS ${schema}, ${earlierSchema} CASCADE`,
      );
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
    const legacy = run(url.href, { strict: "1" });
    assert.equal(legacy.status, 1, legacy.stderr);
    const preview = run(url.href, { vercelEnv: "preview" });
    assert.equal(preview.status, 0, preview.stderr);
    assert.match(preview.stderr, /^WARNING:/);
    for (const issue of [
      "class_pacing.invite must be nullable",
      "Missing column class_pacing.invite_expires_at",
      "Missing column class_pacing_members.member_id",
      "Missing table cramly_rate_limits",
    ]) {
      assert.ok(legacy.stderr.includes(issue), legacy.stderr);
      assert.ok(preview.stderr.includes(issue), preview.stderr);
    }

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
    const migrated = run(url.href, { vercelEnv: "production" });
    assert.equal(migrated.status, 0, migrated.stderr);
    assert.match(migrated.stdout, /Database schema check passed/);

    await admin.query(`CREATE SCHEMA ${earlierSchema}`);
    url.searchParams.set(
      "options",
      `-c search_path=${earlierSchema},${schema}`,
    );
    const later = run(url.href, { strict: "1" });
    assert.equal(later.status, 0, later.stderr);
    assert.match(later.stdout, /Database schema check passed/);

    await admin.query(
      `CREATE TABLE ${earlierSchema}.class_pacing (invite text NOT NULL)`,
    );
    const shadowed = run(url.href, { strict: "1" });
    assert.equal(shadowed.status, 1, shadowed.stderr);
    assert.match(shadowed.stderr, /class_pacing\.invite must be nullable/);
    assert.match(
      shadowed.stderr,
      /Missing column class_pacing\.invite_expires_at/,
    );
  },
);
