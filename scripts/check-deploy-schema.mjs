import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import pg from "pg";

const pacingFile = "class-pacing.sql";
const rateLimitFile = "rate-limits.sql";
const readMigration = (file) =>
  readFile(new URL(file, import.meta.url), "utf8");

async function requirements() {
  const [pacing, rateLimits] = await Promise.all([
    readMigration(pacingFile),
    readMigration(rateLimitFile),
  ]);
  const tables = new Map();
  for (const [, table, clauses] of pacing.matchAll(
    /^ALTER TABLE (\w+)\s+([^;]+);/gm,
  )) {
    const columns = [];
    for (const [, relaxed, added, definition] of clauses.matchAll(
      /^\s*(?:ALTER COLUMN (\w+) DROP NOT NULL|ADD COLUMN IF NOT EXISTS (\w+) ([^,\n]+))/gm,
    )) {
      columns.push({
        column: relaxed ?? added,
        nullable: relaxed || !/\bNOT NULL\b/.test(definition) ? "YES" : "NO",
      });
    }
    if (columns.length) tables.set(table, { file: pacingFile, columns });
  }
  const rateTables = [
    ...rateLimits.matchAll(/^CREATE TABLE IF NOT EXISTS (\w+)\s*\(/gm),
  ];
  if (!tables.size || !rateTables.length)
    throw Error("Schema requirements could not be read from the migrations.");
  for (const [, table] of rateTables)
    tables.set(table, { file: rateLimitFile, columns: [] });
  return tables;
}

export async function schemaProblems(db) {
  const required = await requirements();
  const { rows } = await db.query(
    `WITH resolved AS (
       SELECT DISTINCT ON (table_name) table_catalog, table_schema, table_name, table_type
       FROM information_schema.tables
       WHERE table_schema::name = ANY(current_schemas(false))
         AND table_name = ANY($1::text[])
       ORDER BY table_name, array_position(current_schemas(false), table_schema::name)
     )
     SELECT t.table_name, c.column_name, c.is_nullable
     FROM resolved t
     LEFT JOIN information_schema.columns c USING (table_catalog, table_schema, table_name)
     WHERE t.table_type = 'BASE TABLE'`,
    [[...required.keys()]],
  );
  const actual = new Map();
  for (const { table_name, column_name, is_nullable } of rows) {
    if (!actual.has(table_name)) actual.set(table_name, new Map());
    actual.get(table_name).set(column_name, is_nullable);
  }
  const problems = [];
  for (const [table, { file, columns }] of required) {
    const found = actual.get(table);
    const migration = `(scripts/${file})`;
    if (!found) {
      problems.push(`Missing table ${table} ${migration}.`);
      continue;
    }
    for (const { column, nullable } of columns) {
      if (!found.has(column))
        problems.push(`Missing column ${table}.${column} ${migration}.`);
      else if (found.get(column) !== nullable)
        problems.push(
          `${table}.${column} must be ${nullable === "YES" ? "nullable" : "NOT NULL"} ${migration}.`,
        );
    }
  }
  return problems;
}

async function main() {
  const strict =
    process.env.VERCEL_ENV === "production" ||
    process.env.DB_CHECK_STRICT === "1";
  function report(...messages) {
    const log = strict ? console.error : console.warn;
    log(
      strict
        ? "Database schema check failed:"
        : "WARNING: Database schema check did not pass:",
    );
    for (const message of messages) log(`- ${message}`);
    return strict ? 1 : 0;
  }
  const connectionString = process.env.CRAMLY_DATABASE_URL;
  if (!connectionString?.trim()) {
    return report("Set CRAMLY_DATABASE_URL in the build environment.");
  }
  let db;
  try {
    db = new pg.Pool({
      connectionString,
      connectionTimeoutMillis: 5_000,
      query_timeout: 5_000,
      max: 1,
    });
    const problems = await schemaProblems(db);
    if (problems.length) return report(...problems);
    console.log(
      "Database schema check passed (Class Pacing invites and shared rate limits).",
    );
    return 0;
  } catch {
    return report(
      "Could not check the database. Verify database connectivity and that the migration files are present.",
    );
  } finally {
    await db?.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = await main();
