import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import pg from "pg";
import { protect } from "../server/gate.js";
import {
  handlePacketTransfer,
  handlePacketUpload,
  packetPageBytes,
} from "../server/packet-transfer.js";

const origin = "https://study.example";
const env = {
  VITE_FIREBASE_PROJECT_ID: "test-project",
  CRAMLY_SITE_PASSWORD: "test-only-visitor-password",
  CRAMLY_SESSION_SECRET: "test-only-signing-key-not-for-deployment-12345",
};
const post = (path, token, headers = {}, body) =>
  new Request(origin + path, {
    method: "POST",
    headers: { origin, authorization: "Bearer " + token, ...headers },
    body,
  });
const desktop = (query, token = "owner") =>
  post("/api/packet-transfer?" + query, token);
const phone = (query, token, sender, body) =>
  post(
    "/api/packet-upload?" + query,
    token,
    {
      "x-packet-sender": sender,
      ...(body ? { "content-type": "application/octet-stream" } : {}),
    },
    body,
  );

test("site gate opens only the phone UI and expiring write endpoint", async () => {
  const html = await protect(new Request(origin + "/packet-upload"), env);
  assert.equal(html.status, 200);
  assert.match(html.headers.get("cache-control"), /no-store/);
  assert.equal(html.headers.get("referrer-policy"), "no-referrer");
  assert.match(
    html.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.match(await html.text(), /capture="environment"/);
  assert.equal(
    await protect(new Request(origin + "/workspace/packet-phone.js"), env),
    null,
  );
  assert.equal(await protect(phone("action=check", "", ""), env), null);
  for (const path of [
    "/api/packet-upload",
    "/api/packet-transfer",
    "/workspace/packet-other.js",
  ])
    assert.equal((await protect(new Request(origin + path), env)).status, 401);
  assert.equal((await protect(desktop("action=create"), env)).status, 401);
});

test("relay rejects cross-origin, unsigned or malformed requests", async () => {
  const never = {
    get db() {
      assert.fail("unauthorized request accessed the database");
    },
  };
  assert.equal(
    (await handlePacketTransfer(desktop("action=create"), env, never)).status,
    401,
  );
  assert.equal(
    (await handlePacketUpload(phone("action=check", "invalid", ""), env, never))
      .status,
    410,
  );
  assert.equal(
    (
      await handlePacketUpload(
        post("/api/packet-upload", "token", {
          origin: "https://elsewhere.example",
        }),
        env,
        never,
      )
    ).status,
    403,
  );
  const token = randomBytes(32).toString("base64url");
  const sender = randomUUID();
  const deps = {
    db: { query: () => assert.fail("invalid upload executed a query") },
  };
  assert.equal(
    (
      await handlePacketUpload(
        phone("action=page&page=13", token, sender, Buffer.alloc(40)),
        env,
        deps,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await handlePacketUpload(
        phone(
          "action=page&page=1",
          token,
          sender,
          Buffer.alloc(packetPageBytes + 1),
        ),
        env,
        deps,
      )
    ).status,
    413,
  );
});

const connectionString = process.env.CRAMLY_TEST_DATABASE_URL;
test(
  "Postgres relay isolates users and senders, delivers ordered ciphertext and removes closed or expired transfers",
  { skip: !connectionString },
  async () => {
    const schema = "packet_" + randomUUID().replaceAll("-", "");
    const root = new pg.Pool({ connectionString });
    const db = new pg.Pool({
      connectionString,
      options: "-c search_path=" + schema,
    });
    const deps = {
      db,
      sessions: async () => ({ site: true }),
      verify: async (token) => token,
    };
    const send = (query, token, sender, body) =>
      handlePacketUpload(phone(query, token, sender, body), env, deps);
    const receive = (query, token) =>
      handlePacketTransfer(desktop(query, token), env, deps);
    const create = async (token) => {
      const response = await receive("action=create", token);
      assert.equal(response.status, 201, await response.clone().text());
      return response.json();
    };
    try {
      await root.query("CREATE SCHEMA " + schema);
      await db.query(
        await readFile(
          new URL("../scripts/packet-transfer.sql", import.meta.url),
          "utf8",
        ),
      );
      const { id, token } = await create();
      const sender = randomUUID();
      const other = randomUUID();
      const page = (n, owner = "owner") =>
        receive("action=page&id=" + id + "&page=" + n, owner);
      const status = (owner) => receive("action=status&id=" + id, owner);
      const first = randomBytes(128);
      const second = randomBytes(128);
      assert.deepEqual(
        await (await send("action=check", token, sender)).json(),
        { ready: false },
      );
      assert.equal((await status("another-account")).status, 410);
      assert.equal(
        (await receive("action=close&id=" + id, "another-account")).status,
        200,
      );
      assert.equal(
        (await send("action=page&page=2", token, sender, second)).status,
        410,
      );
      assert.equal(
        (await send("action=page&page=1", token, sender, first)).status,
        200,
      );
      assert.equal(
        (await send("action=page&page=1", token, other, second)).status,
        410,
      );
      assert.equal(
        (await send("action=page&page=1", token, sender, first)).status,
        200,
      );
      assert.equal(
        (await send("action=page&page=2", token, sender, second)).status,
        200,
      );
      assert.deepEqual(await (await status()).json(), {
        ready: false,
        count: 2,
      });
      assert.equal((await page(1)).status, 410);
      assert.equal(
        (await send("action=finish&count=2", token, other)).status,
        410,
      );
      assert.equal(
        (await send("action=finish&count=2", token, sender)).status,
        200,
      );
      assert.equal(
        (await send("action=page&page=2", token, sender, first)).status,
        410,
      );
      assert.deepEqual(await (await status()).json(), {
        ready: true,
        count: 2,
      });
      assert.equal((await page(1, "another-account")).status, 410);
      assert.deepEqual(Buffer.from(await (await page(1)).arrayBuffer()), first);
      assert.deepEqual(
        Buffer.from(await (await page(2)).arrayBuffer()),
        second,
      );
      const stored = (
        await db.query("SELECT upload_hash FROM packet_transfers")
      ).rows[0];
      assert.notEqual(stored.upload_hash, token);
      await receive("action=close&id=" + id);
      assert.equal((await status()).status, 410);
      assert.equal((await send("action=check", token, sender)).status, 410);
      assert.equal(
        (await db.query("SELECT * FROM packet_transfer_pages")).rowCount,
        0,
      );

      const stale = await create();
      assert.equal(
        (await send("action=page&page=1", stale.token, sender, first)).status,
        200,
      );
      await db.query(
        "UPDATE packet_transfers SET expires_at = now() WHERE id = $1",
        [stale.id],
      );
      assert.equal(
        (await send("action=check", stale.token, sender)).status,
        410,
      );
      await create("another-account");
      assert.equal(
        (await db.query("SELECT * FROM packet_transfer_pages")).rowCount,
        0,
      );
      const replacements = await Promise.all([create(), create()]);
      const checks = await Promise.all(
        replacements.map(({ token }) => send("action=check", token, sender)),
      );
      assert.deepEqual(
        checks.map((response) => response.status).sort(),
        [200, 410],
      );
    } finally {
      await db.end();
      await root.query("DROP SCHEMA " + schema + " CASCADE");
      await root.end();
    }
  },
);
