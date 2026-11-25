import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { postgresWallet } from "../server/cram-store.js";
import { fulfill } from "../server/crams.js";
import { mutateWallet } from "../server/cram-economy.js";

test(
  "Postgres serializes simultaneous fulfillment and spending across independent connections",
  { skip: !process.env.CRAMLY_TEST_DATABASE_URL },
  async () => {
    const config = { connectionString: process.env.CRAMLY_TEST_DATABASE_URL };
    const admin = new pg.Pool(config);
    const schema = "crams_test_" + randomUUID().replaceAll("-", "");
    const db = new pg.Pool({ ...config, options: "-c search_path=" + schema });
    try {
      await admin.query("CREATE SCHEMA " + schema);
      await db.query(
        await readFile(
          new URL("../scripts/crams.sql", import.meta.url),
          "utf8",
        ),
      );
      const store = postgresWallet(db);
      const account = "a".repeat(64);
      const session = {
        id: "cs_test_test",
        client_reference_id: account,
        mode: "payment",
        metadata: { cramly_kind: "crams", cramly_pack: "retired-pack" },
        currency: "usd",
        amount_total: 199,
        status: "complete",
        payment_status: "paid",
      };
      await store.recordOrder(session.id, account, "retired-pack", {
        cents: 199,
        units: 10,
      });
      // A price change cannot alter what the student purchased.
      await store.recordOrder(session.id, account, "retired-pack", {
        cents: 499,
        units: 500,
      });
      await Promise.all(
        Array.from({ length: 10 }, () => fulfill(store, session)),
      );
      assert.equal((await store.read(account)).balance, 10);
      const responses = await Promise.allSettled(
        ["a", "b", "c"].map((id) =>
          mutateWallet(
            store,
            account,
            { action: "spend", id, item: "tutor" },
            Date.now(),
          ),
        ),
      );
      assert.deepEqual(responses.map((x) => x.status).sort(), [
        "fulfilled",
        "fulfilled",
        "rejected",
      ]);
      assert.equal((await store.read(account)).balance, 0);
      const paidId = ["a", "b", "c"][
        responses.findIndex((x) => x.status === "fulfilled")
      ];
      assert.equal(
        await store.hasReceipt(account, "spend:tutor:" + paidId),
        true,
      );
      assert.equal(
        await store.hasReceipt("other", "spend:tutor:" + paidId),
        false,
      );
      assert.equal((await db.query("SELECT * FROM cram_receipts")).rowCount, 3);
    } finally {
      await db.end();
      await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      await admin.end();
    }
  },
);
