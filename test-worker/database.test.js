import assert from "node:assert/strict";
import test from "node:test";
import { openWorkerDatabase } from "../cloudflare/database.js";
import { database, withRequestDatabase } from "../server/database.js";

test("Neon single queries use TLS, bound parameters and pg-style results", async (t) => {
  const env = {
    CRAMLY_DATABASE_URL:
      "postgres://test:test@ep-test.us-east-1.aws.neon.tech/db",
  };
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new URL(url).protocol, "https:");
    assert.equal(options.redirect, "manual");
    assert.deepEqual(JSON.parse(options.body), {
      query: "SELECT $1::text AS label",
      params: ["O'Brien"],
    });
    return Response.json({
      command: "SELECT",
      rowCount: 1,
      fields: [{ name: "label", dataTypeID: 25 }],
      rows: [["O'Brien"]],
    });
  });
  await withRequestDatabase(
    env,
    async (scoped) => {
      const db = database(scoped);
      assert.equal(database(scoped), db);
      const result = await db.query("SELECT $1::text AS label", ["O'Brien"]);
      assert.equal(result.rowCount, 1);
      assert.deepEqual(result.rows, [{ label: "O'Brien" }]);
    },
    openWorkerDatabase,
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test("each request opens its own database lazily and closes it on error", async () => {
  const env = { CRAMLY_DATABASE_URL: "test" };
  let opens = 0,
    closes = 0;
  const open = () => {
    opens++;
    return {
      end: async () => {
        closes++;
      },
    };
  };
  await withRequestDatabase(env, async () => {}, open);
  assert.equal(opens, 0);
  const first = await withRequestDatabase(
    env,
    (scoped) => database(scoped),
    open,
  );
  await assert.rejects(
    withRequestDatabase(
      env,
      (scoped) => {
        assert.notEqual(database(scoped), first);
        throw Error("deliberate");
      },
      open,
    ),
    /deliberate/,
  );
  assert.equal(opens, 2);
  assert.equal(closes, 2);
});
