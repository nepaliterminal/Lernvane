import { signToken } from "../server/security.js";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import Stripe from "stripe";
import { createTestHarness } from "wrangler";

test("Workers routes real assets through the gate and preserves signed webhook bytes", async (t) => {
  const random = () => randomBytes(32).toString("hex");
  const secrets = {
    CRAMLY_SITE_PASSWORD: random(),
    CRAMLY_ADMIN_PASSWORD: random(),
    CRAMLY_ADMIN_EMAILS: "admin@example.test",
    CRAMLY_ADMIN_TOTP_SECRET: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
    VITE_FIREBASE_PROJECT_ID: "test-project",
    CRAMLY_SESSION_SECRET: random(),
    CRAMLY_PREVIEW_TOKEN: random(),
    CRAMLY_DATABASE_URL: "unused",
    STRIPE_SECRET_KEY: "test-only",
    STRIPE_CRAMS_WEBHOOK_SECRET: random(),
    CRAMLY_TOPUPS_ENABLED: "false",
  };
  const server = createTestHarness({
    workers: [{ configPath: "wrangler.json", secrets }],
  });
  t.after(() => server.close());
  await server.listen();
  const origin = "https://cramly.example";
  const send = (path, init) => server.fetch(origin + path, init);
  const post = (path, data, cookie = "") =>
    send(path, {
      method: "POST",
      headers: { origin, cookie, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  assert.match(await (await send("/")).text(), /Try the demo/);
  assert.match(await (await send("/workspace/")).text(), /Continue with Google/);
  for (const path of ["/workspace", "/workspace/", "/admin", "/admin/"]) {
    const page = await send(path);
    assert.equal(page.status, 200, path);
    assert.equal(page.headers.get("x-robots-tag"), "noindex", path);
  }
  const demo = await send("/demo");
  assert.equal(demo.headers.get("x-robots-tag"), "noindex");
  const demoPath = (await demo.text()).match(/href="([^"]+)"/)[1];
  const demoCookie = demo.headers.getSetCookie()[0].split(";")[0];
  const demoWorkspace = await send(demoPath, { headers: { cookie: demoCookie } });
  assert.equal(demoWorkspace.status, 200);
  assert.equal(demoWorkspace.headers.get("x-robots-tag"), "noindex");
  await t.test("the demo eagerly ships Quiz Battle but not the deferred workspace features", async () => {
    const html = await demoWorkspace.text();
    const eagerScripts = [...html.matchAll(/(?:src|href)="(\/workspace\/assets\/[^"]+\.js)"/g)]
      .map(([, path]) => path);
    assert.ok(eagerScripts.length);
    const demoHeaders = { cookie: demoCookie };
    const eagerCode = await Promise.all(eagerScripts.map(async (path) => {
      const response = await send(path, { headers: demoHeaders });
      assert.equal(response.status, 200, path);
      return response.text();
    }));
    assert.ok(eagerCode.some((code) => code.includes("Start demo race")));
    const builtAssets = await readdir("docs/workspace/assets");
    for (const feature of ["Admin", "CurriculumCoach", "HandsFreeStudy", "MaxDesk", "StudyLibrary"]) {
      const file = builtAssets.find((name) => name.startsWith(feature + "-") && name.endsWith(".js"));
      assert.ok(file, feature);
      const path = "/workspace/assets/" + file;
      assert.ok(!eagerScripts.includes(path), feature);
      const response = await send(path, { headers: demoHeaders });
      assert.equal(response.status, 200, path);
      await response.arrayBuffer();
    }
  });
  const previewEntry = await send("/preview");
  assert.equal(previewEntry.status, 200);
  assert.equal(previewEntry.headers.get("x-robots-tag"), "noindex");
  const previewExchange = await send("/preview", {
    method: "POST",
    headers: {
      origin,
      authorization: "Bearer " + secrets.CRAMLY_PREVIEW_TOKEN,
    },
  });
  assert.equal(previewExchange.status, 204);
  const previewCookie = previewExchange.headers.getSetCookie()[0].split(";")[0];
  const previewWorkspace = await send("/workspace/?demo", {
    headers: { cookie: previewCookie },
  });
  assert.equal(previewWorkspace.status, 200);
  assert.equal(previewWorkspace.headers.get("x-robots-tag"), "noindex");
  assert.doesNotMatch(await previewWorkspace.text(), /Continue with Google/);
  const robots = await send("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get("content-type"), /^text\/plain\b/);
  assert.equal(robots.headers.get("x-robots-tag"), null);
  const rules = await robots.text();
  for (const line of [
    "User-agent: *",
    "Allow: /",
    "Allow: /signin",
    "Sitemap: https://lernvane.krynolux.work/sitemap.xml",
  ]) assert.ok(rules.split("\n").includes(line));
  assert.deepEqual(rules.match(/^Disallow:.*$/gm), ["Disallow: /api/"]);
  const sitemap = await send("/sitemap.xml");
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers.get("content-type"), /\/xml\b/);
  assert.equal(sitemap.headers.get("x-robots-tag"), null);
  assert.deepEqual(
    [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]),
    ["https://lernvane.krynolux.work/", "https://lernvane.krynolux.work/signin"],
  );
  const preview = await send("/og-image.png");
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get("content-type"), "image/png");
  assert.equal(preview.headers.get("x-robots-tag"), null);
  const png = Buffer.from(await preview.arrayBuffer());
  assert.equal(png.toString("ascii", 12, 16), "IHDR");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  const head = await send("/og-image.png", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-type"), "image/png");
  assert.equal(await head.text(), "");
  for (const path of [
    "/workspace/runtime-config.js",
    "/app.js",
    "/workspace/assets/unknown.js",
  ]) {
    const r = await send(path, { headers: { "sec-fetch-mode": "navigate" } });
    assert.equal(r.status, 401, path);
    assert.match(r.headers.get("cache-control"), /private, no-store/);
  }
  const manifestResponse = await send("/workspace/manifest.webmanifest");
  assert.equal(manifestResponse.status, 200);
  const manifest = await manifestResponse.json();
  assert.equal(manifest.name, "Lernvane");
  assert.equal(manifest.short_name, "Lernvane");
  assert.equal(manifest.id, "/");
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
  for (const { src, sizes, type } of [
    ...manifest.icons,
    {
      src: "/workspace/apple-touch-icon.png",
      sizes: "180x180",
      type: "image/png",
    },
  ]) {
    const image = await send(src);
    assert.equal(image.status, 200, src);
    assert.equal(image.headers.get("content-type"), type, src);
    const data = Buffer.from(await image.arrayBuffer());
    assert.equal(data.toString("ascii", 12, 16), "IHDR", src);
    assert.equal(`${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`, sizes, src);
  }
  assert.match(
    await (await send("/billing/return")).text(),
    /Continue to Lernvane Plans/,
  );
  const site = "cramly_site=" + await signToken("site", { account: "fixture" }, Date.now() + 60000, secrets);
  for (const [path, file] of [
    ["/", "workspace/index.html"],
    ["/workspace/", "workspace/index.html"],
    ["/index.html", "index.html"],
  ]) {
    const r = await send(path, { headers: { cookie: site } });
    assert.equal(r.status, 200);
    assert.equal(await r.text(), await readFile("docs/" + file, "utf8"));
    assert.match(r.headers.get("cache-control"), /private, no-store/);
    assert.equal(r.headers.get("x-robots-tag"), "noindex");
  }
  assert.equal(
    (await send("/unknown", { headers: { cookie: site } })).status,
    404,
  );
  assert.match(
    await (await send("/admin", { headers: { cookie: site } })).text(),
    /Admin password/,
  );
  assert.equal((await post("/api/security", {
    action: "admin-login", password: secrets.CRAMLY_ADMIN_PASSWORD,
  })).status, 503);
  const admin = "cramly_admin=" + await signToken("admin", {
    account: "owner-fixture", email: secrets.CRAMLY_ADMIN_EMAILS,
  }, Date.now() + 60000, secrets);
  assert.equal(
    (await send("/api/usage", { headers: { cookie: site } })).status,
    403,
  );
  const usage = await send("/api/usage", { headers: { cookie: admin } });
  assert.equal(usage.status, 503);
  assert.deepEqual(await usage.json(), { error: "Usage counts are unavailable." });
  assert.equal(
    (await (await send("/api/security", { headers: { cookie: admin } })).json())
      .admin,
    true,
  );
  assert.equal(
    (
      await post("/api/security", { action: "logout" }, admin)
    ).headers.getSetCookie().length,
    3,
  );
  const payload =
    JSON.stringify({ type: "ping", data: { object: {} } }, null, 2) + "\n";
  const signature = new Stripe("test-only").webhooks.generateTestHeaderString({
    payload,
    secret: secrets.STRIPE_CRAMS_WEBHOOK_SECRET,
  });
  const hook = (body) =>
    send("/api/crams-webhook", {
      method: "POST",
      headers: { "stripe-signature": signature },
      body,
    });
  assert.equal((await hook(payload)).status, 200);
  assert.equal((await hook(payload.trim())).status, 400);
  assert.equal((await hook("x".repeat(256 * 1024 + 1))).status, 413);
});
