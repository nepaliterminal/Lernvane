import { signToken } from "../server/security.js";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import Stripe from "stripe";
import cramly, { config } from "../netlify/functions/cramly.mjs";

const origin = "https://study.example";
const send = (path, init) =>
  cramly(new Request(origin + path, init), { ip: "test-client" });
const post = (path, body, cookie = "") =>
  send(path, {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

test("Netlify dispatches private pages, assets and all release APIs behind the same gate", async (t) => {
  assert.equal(config.path, "/*");
  assert.equal(config.preferStatic, false);
  const root = await mkdtemp(join(tmpdir(), "cramly-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  process.env.LAMBDA_TASK_ROOT = root;
  for (const key of [
    "CRAMLY_SESSION_SECRET",
    "CRAMLY_DATABASE_URL",
    "STRIPE_SECRET_KEY",
    "VITE_FIREBASE_PROJECT_ID",
  ])
    delete process.env[key];
  assert.equal((await send("/")).status, 503);
  assert.equal((await send("/api/security")).status, 503);
  const password = () => randomBytes(32).toString("hex");
  Object.assign(process.env, {
    CRAMLY_SITE_PASSWORD: password(),
    CRAMLY_ADMIN_PASSWORD: password(),
    CRAMLY_SESSION_SECRET: password(),
  });
  await mkdir(join(root, "docs/workspace/assets"), { recursive: true });
  for (const [path, body] of [
    ["index.html", "classic"],
    ["workspace/index.html", "workspace"],
    ["workspace/assets/app.js", "asset"],
    ["workspace/manifest.webmanifest", "{}"],
    ["workspace/robots.txt", "User-agent: *"],
  ])
    await writeFile(join(root, "docs", path), body);

  assert.match(await (await send("/")).text(), /Try the demo/);
  assert.match(await (await send("/workspace/")).text(), /Continue with Google/);
  assert.equal((await send("/workspace/assets/app.js")).status, 401);
  assert.equal((await send("/workspace/manifest.webmanifest")).status, 200);
  const robots = await send("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get("content-type"), /^text\/plain\b/);
  assert.equal(robots.headers.get("x-robots-tag"), null);
  assert.equal(await robots.text(), "User-agent: *");
  const missing = await send("/sitemap.xml");
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get("x-robots-tag"), "noindex");
  assert.match(
    await (await send("/billing/return")).text(),
    /Continue to Lernvane Plans/,
  );
  assert.match(await (await send("/crams/return")).text(), /crams wallet/);
  const site = "cramly_site=" + await signToken("site", { account: "fixture" }, Date.now() + 60000, process.env);
  for (const [path, limit] of [
    ["/api/security", 8192],
    ["/api/crams-webhook", 256 * 1024],
    ["/api/study-groups", 256 * 1024],
    ["/api/cloud-history", 4 * 1024 * 1024 + 128],
  ]) {
    const response = await send(path, {
      method: "POST",
      headers: { cookie: site },
      body: new Uint8Array(limit + 1),
    });
    assert.equal(response.status, 413, path);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  const get = (path, cookie = site) => send(path, { headers: { cookie } });
  for (const [path, body] of [
    ["/", "workspace"],
    ["/?class-pacing=", "workspace"],
    ["/workspace/", "workspace"],
    ["/index.html", "classic"],
    ["/workspace/assets/app.js", "asset"],
  ]) {
    const res = await get(path);
    assert.equal(await res.text(), body);
    assert.match(res.headers.get("cache-control"), /private, no-store/);
    assert.equal(res.headers.get("x-robots-tag"), "noindex");
  }
  const pacing = await post("/api/class-pacing", { action: "list" }, site);
  assert.equal(pacing.status, 503);
  assert.equal((await pacing.json()).code, "class_pacing_unavailable");
  assert.match(await (await get("/admin")).text(), /Admin password/);
  assert.equal((await post("/api/security", {
    action: "admin-login", password: process.env.CRAMLY_ADMIN_PASSWORD,
  })).status, 503);
  Object.assign(process.env, {
    CRAMLY_ADMIN_EMAILS: "admin@example.test",
    CRAMLY_ADMIN_TOTP_SECRET: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
    CRAMLY_DATABASE_URL: "postgres://postgres@127.0.0.1:1/postgres",
    VITE_FIREBASE_PROJECT_ID: "test-project",
  });
  const admin = "cramly_admin=" + await signToken("admin", {
    account: "owner-fixture", email: process.env.CRAMLY_ADMIN_EMAILS,
  }, Date.now() + 60000, process.env);
  assert.equal(await (await get("/admin/", admin)).text(), "workspace");
  assert.equal((await (await get("/api/security", admin)).json()).admin, true);
  assert.equal(
    (
      await post("/api/security", { action: "logout" }, admin)
    ).headers.getSetCookie().length,
    3,
  );
  delete process.env.CRAMLY_DATABASE_URL;
  delete process.env.VITE_FIREBASE_PROJECT_ID;

  for (const name of [
    "billing",
    "crams",
    "max-support",
    "max-capture",
    "study-groups",
    "quiz-battle",
    "cloud-history",
  ]) {
    assert.equal((await post("/api/" + name, {})).status, 401, name);
    const res = await post("/api/" + name, {}, site);
    assert.equal(res.status, 503, name);
    assert.ok((await res.json()).error, name);
  }
  // A signed event of an unrelated type should be acknowledged without using a database.
  Object.assign(process.env, {
    CRAMLY_DATABASE_URL: "unused",
    STRIPE_SECRET_KEY: "test-only",
    STRIPE_CRAMS_WEBHOOK_SECRET: password(),
  });
  const body = JSON.stringify({ type: "ping", data: { object: {} } }, null, 2);
  const signature = new Stripe("test-only").webhooks.generateTestHeaderString({
    payload: body,
    secret: process.env.STRIPE_CRAMS_WEBHOOK_SECRET,
  });
  const webhook = (value) =>
    send("/api/crams-webhook", {
      method: "POST",
      headers: { "stripe-signature": value },
      body,
    });
  assert.equal((await webhook("")).status, 400);
  assert.deepEqual(await (await webhook(signature)).json(), { received: true });
});
