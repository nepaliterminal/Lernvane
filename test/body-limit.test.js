import test from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import {
  CRAMS_BODY_LIMIT,
  CRAMS_WEBHOOK_BODY_LIMIT,
  SMALL_JSON_BODY_LIMIT,
  readBoundedBytes,
} from "../server/body-limit.js";
import { handleCrams, handleCramsWebhook } from "../server/crams.js";
import { handleSecurity } from "../server/security.js";
import { handleSupport } from "../server/max-support.js";
import { handleCloudHistory } from "../server/cloud-history.js";
import { signToken } from "../server/security.js";
import { BACKUP_REQUEST_BYTES } from "../src/max/cloud-history/snapshot.js";

const origin = "https://study.example";
const env = {
  CRAMLY_SITE_PASSWORD: "test-only-visitor-password",
  CRAMLY_ADMIN_PASSWORD: "test-only-admin-password",
  CRAMLY_SESSION_SECRET: "test-only-signing-key-not-for-deployment-12345",
  STRIPE_SECRET_KEY: "test-fixture",
  STRIPE_CRAMS_WEBHOOK_SECRET: "fixture-signing-secret",
  CRAMLY_DATABASE_URL: "test-only",
  VITE_FIREBASE_PROJECT_ID: "fixture",
};

function chunkedStream(chunkSize, totalChunks) {
  let pulled = 0;
  let canceled = false;
  const chunk = new Uint8Array(chunkSize).fill(0x61);
  const stream = new ReadableStream({
    pull(controller) {
      if (pulled >= totalChunks) {
        controller.close();
        return;
      }
      pulled += 1;
      controller.enqueue(chunk);
    },
    cancel() {
      canceled = true;
    },
  });
  return {
    stream,
    stats: () => ({ pulled, canceled }),
  };
}

test("readBoundedBytes aborts oversized streams early without buffering the full payload", async () => {
  const { stream, stats } = chunkedStream(4096, 100);
  const req = new Request(origin + "/api/security", {
    method: "POST",
    body: stream,
    duplex: "half",
  });
  const result = await readBoundedBytes(req, SMALL_JSON_BODY_LIMIT);
  assert.equal(result, null);
  const { pulled, canceled } = stats();
  assert.ok(pulled <= 5, `expected early abort, pulled ${pulled} chunks`);
  assert.equal(canceled, true);
});

test("readBoundedBytes rejects declared oversized content-length before reading", async () => {
  const { stream, stats } = chunkedStream(1024, 10);
  const req = new Request(origin + "/api/security", {
    method: "POST",
    headers: { "content-length": String(SMALL_JSON_BODY_LIMIT + 1) },
    body: stream,
    duplex: "half",
  });
  const result = await readBoundedBytes(req, SMALL_JSON_BODY_LIMIT);
  assert.equal(result, null);
  assert.equal(stats().pulled, 0);
});

test("handleCramsWebhook enforces streaming cap directly and preserves raw bytes for Stripe signature", async () => {
  const { stream, stats } = chunkedStream(64 * 1024, 20);
  let verifyCalls = 0;
  const oversized = new Request(origin + "/api/crams-webhook", {
    method: "POST",
    headers: { "stripe-signature": "t=1,v1=deadbeef" },
    body: stream,
    duplex: "half",
  });
  const rejected = await handleCramsWebhook(oversized, env, {
    stripe: {
      webhooks: {
        constructEventAsync: async () => {
          verifyCalls += 1;
          return {};
        },
      },
    },
  });
  assert.equal(rejected.status, 413);
  assert.equal(verifyCalls, 0);
  assert.ok(
    stats().pulled <= Math.ceil(CRAMS_WEBHOOK_BODY_LIMIT / (64 * 1024)) + 1,
    `expected early stream abort, pulled ${stats().pulled}`,
  );
  assert.equal(stats().canceled, true);

  // Valid signed payload with multibyte UTF-8 characters preserves exact raw bytes.
  const stripe = new Stripe("sk_test_fixture");
  const payload = JSON.stringify({
    type: "payment_intent.created",
    data: { object: { note: "Lernvane — résumé café ✓" } },
  });
  const sig = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: env.STRIPE_CRAMS_WEBHOOK_SECRET,
  });
  const valid = await handleCramsWebhook(
    new Request(origin + "/api/crams-webhook", {
      method: "POST",
      headers: { "stripe-signature": sig },
      body: payload,
    }),
    env,
    { stripe },
  );
  assert.equal(valid.status, 200);
});

test("small JSON handlers enforce streaming byte caps before buffering", async () => {
  const siteCookie =
    "cramly_site=" +
    (await signToken("site", { account: "a".repeat(64) }, Date.now() + 60000, env));

  // /api/security
  {
    const { stream, stats } = chunkedStream(4096, 50);
    const res = await handleSecurity(
      new Request(origin + "/api/security", {
        method: "POST",
        headers: {
          origin,
          "content-type": "application/json",
        },
        body: stream,
        duplex: "half",
      }),
      env,
    );
    assert.equal(res.status, 413);
    assert.ok(stats().pulled <= 5, `expected early abort, pulled ${stats().pulled}`);
    assert.equal(stats().canceled, true);
  }

  // /api/crams (streaming cap + UTF-8 byte cap, not UTF-16 length)
  {
    const { stream, stats } = chunkedStream(512, 20);
    const res = await handleCrams(
      new Request(origin + "/api/crams", {
        method: "POST",
        headers: {
          origin,
          cookie: siteCookie,
          authorization: "Bearer fixture",
        },
        body: stream,
        duplex: "half",
      }),
      env,
      { verify: async () => "a".repeat(64), allow: () => true },
    );
    assert.equal(res.status, 413);
    assert.ok(stats().pulled <= 5, `expected early abort, pulled ${stats().pulled}`);
    assert.equal(stats().canceled, true);

    // 400 four-byte emoji characters = 800 UTF-16 code units (< 1024), but 1600 UTF-8 bytes (> 1024).
    const utf8Over = JSON.stringify({ action: "status", pad: "😀".repeat(400) });
    assert.ok(utf8Over.length < CRAMS_BODY_LIMIT);
    assert.ok(Buffer.byteLength(utf8Over, "utf8") > CRAMS_BODY_LIMIT);
    const utf8Res = await handleCrams(
      new Request(origin + "/api/crams", {
        method: "POST",
        headers: {
          origin,
          cookie: siteCookie,
          authorization: "Bearer fixture",
        },
        body: utf8Over,
      }),
      env,
      { verify: async () => "a".repeat(64), allow: () => true },
    );
    assert.equal(utf8Res.status, 413);
  }

  // /api/max-support
  {
    const { stream, stats } = chunkedStream(4096, 50);
    const res = await handleSupport(
      new Request(origin + "/api/max-support?action=send", {
        method: "POST",
        headers: { origin },
        body: stream,
        duplex: "half",
      }),
      env,
      {
        requireMax: async () => ({ account: "verified-account" }),
        db: { query: async () => assert.fail("should not touch DB") },
      },
    );
    assert.equal(res.status, 413);
    assert.ok(stats().pulled <= 5, `expected early abort, pulled ${stats().pulled}`);
    assert.equal(stats().canceled, true);
  }

  // /api/cloud-history (streaming cap without content-length header)
  {
    const chunkSize = 1024 * 1024;
    const { stream, stats } = chunkedStream(chunkSize, 10);
    const res = await handleCloudHistory(
      new Request(origin + "/api/cloud-history", {
        method: "POST",
        headers: { origin },
        body: stream,
        duplex: "half",
      }),
      env,
      {
        requireMax: async () => ({ account: "verified-account" }),
        store: { epoch: async () => assert.fail("should not touch store") },
      },
    );
    assert.equal(res.status, 413);
    assert.ok(
      stats().pulled <= Math.ceil(BACKUP_REQUEST_BYTES / chunkSize) + 2,
      `expected early abort, pulled ${stats().pulled}`,
    );
    assert.equal(stats().canceled, true);
  }
});
