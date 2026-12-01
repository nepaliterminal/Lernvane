import test from "node:test";
import assert from "node:assert/strict";
import { handleSecurity } from "../server/security.js";
import { protect } from "../server/gate.js";
import { serveApplication } from "../server/application.js";

// Deliberately public, isolated fixtures: never use these credentials in a deployment.
const env = {
  CRAMLY_ADMIN_PASSWORD: "test-only-owner-password",
  CRAMLY_SESSION_SECRET: "test-only-signing-key-not-for-deployment-12345",
};
const origin = "https://study.example";

async function demoCookie() {
  const response = await protect(new Request(origin + "/demo"), env);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /url=\/workspace\/\?demo/);
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie, /^cramly_demo=[^;]+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=14400; Secure$/);
  return cookie.split(";")[0];
}

test("sign-in page links visitors to the demo", async () => {
  const html = await (await protect(new Request(origin + "/"), env)).text();
  assert.match(html, /href="\/demo"/);
  const admin = await (await protect(new Request(origin + "/admin"), env)).text();
  assert.doesNotMatch(admin, /href="\/demo"/);
});

test("demo entry fails closed without website protection", async () => {
  assert.equal((await protect(new Request(origin + "/demo"), {})).status, 503);
});

test("demo cookie opens only the workspace bundle", async () => {
  const cookie = await demoCookie();
  const get = (path, init = {}) =>
    protect(new Request(origin + path, { ...init, headers: { cookie } }), env);
  for (const path of [
    "/workspace/",
    "/workspace/index.html",
    "/workspace/assets/app.js",
    "/workspace/runtime-config.js",
  ])
    assert.equal(await get(path), null, path);
  for (const path of [
    "/",
    "/index.html",
    "/auth.js",
    "/generator.js",
    "/workspace/..%2fauth.js",
    "/workspace/%2e%2e/auth.js",
  ])
    assert.notEqual(await get(path), null, path);
  assert.match(await (await get("/admin")).text(), /Admin password/);
  for (const path of ["/api/ai", "/api/billing", "/api/crams", "/api/cloud-history"]) {
    const response = await get(path, { method: "POST" });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).code, "demo_sign_in_required");
  }
  assert.notEqual(await get("/workspace/index.html", { method: "POST" }), null);
});

test("demo traversal cannot reach classic files through the asset server", async () => {
  const cookie = await demoCookie();
  const response = await serveApplication(
    new Request(origin + "/workspace/..%2fauth.js", { headers: { cookie } }),
    { root: new URL("../docs", import.meta.url).pathname, env },
  );
  assert.equal(response.status, 401);
});

test("security API reports demo visitors without a site session", async () => {
  const cookie = await demoCookie();
  const result = await (
    await handleSecurity(new Request(origin + "/api/security", { headers: { cookie } }), env)
  ).json();
  assert.equal(result.site, false);
  assert.equal(result.demo, true);
  assert.equal(result.access, null);
  const anonymous = await (
    await handleSecurity(new Request(origin + "/api/security"), env)
  ).json();
  assert.equal(anonymous.demo, false);
});

test("a demo cookie cannot be replayed as a site or admin session", async () => {
  const cookie = await demoCookie();
  const token = cookie.split("=")[1];
  for (const name of ["cramly_site", "cramly_admin"])
    assert.notEqual(
      await protect(
        new Request(origin + "/index.html", { headers: { cookie: name + "=" + token } }),
        env,
      ),
      null,
    );
});
