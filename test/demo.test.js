import test from "node:test";
import assert from "node:assert/strict";
import { handleSecurity, signToken } from "../server/security.js";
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

test("signed-out visitors see the public homepage, not the workspace", async () => {
  const response = await protect(new Request(origin + "/"), env);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<a class="button primary" href="\/demo">Try the demo<\/a>/);
  assert.match(html, /href="\/signin\?signup"/);
  const policy = response.headers.get("content-security-policy");
  const nonce = policy.match(/script-src 'nonce-([^']+)'/)[1];
  assert.equal(nonce, html.match(/<script type="application\/ld\+json" nonce="([^"]+)">/)[1]);
  assert.equal(html.match(/<script/g).length, 1);
  assert.match(response.headers.get("content-security-policy"), /default-src 'none'/);
  for (const path of ["/workspace/", "/index.html"])
    assert.match(await (await protect(new Request(origin + path), env)).text(), /Log in to Lernvane/);
  const promo = await protect(new Request(origin + "/?promo_campaign=seven-days-free"), env);
  assert.match(await promo.text(), /Try Pro or Max free for 7 days/);
  const invite = await protect(new Request(origin + "/?class-pacing="), env);
  assert.match(await invite.text(), /Log in to Lernvane/);
});

test("sign-in page opens in sign-up mode and sends signed-in visitors home", async () => {
  assert.match(await (await protect(new Request(origin + "/signin"), env)).text(), /<h1 id="entry-title">Log in to Lernvane/);
  const signup = await (await protect(new Request(origin + "/signin?signup"), env)).text();
  assert.match(signup, /<h1 id="entry-title">Create your Lernvane account/);
  assert.match(signup, /<button id="submit" disabled>Create account<\/button>/);
  assert.match(signup, /let signup = true,/);
  const cookie = "cramly_site=" + (await signToken("site", {}, Date.now() + 60000, env));
  const home = await protect(new Request(origin + "/signin", { headers: { cookie } }), env);
  assert.equal(home.status, 303);
  assert.equal(home.headers.get("location"), "/");
  assert.equal(await protect(new Request(origin + "/", { headers: { cookie } }), env), null);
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

test("a fresh demo deep link bootstraps only a demo session and preserves its view", async () => {
  const link = origin + "/workspace/?demo&view=notes";
  const response = await protect(new Request(link), env);
  assert.match(await response.text(), /url=\/workspace\/\?demo=ready&amp;view=notes"/);
  const cookie = response.headers.get("set-cookie").split(";")[0];
  assert.match(cookie, /^cramly_demo=/);
  const headers = { cookie };
  assert.equal(await protect(new Request(link, { headers }), env), null);
  assert.equal((await protect(new Request(origin + "/api/ai", { headers }), env)).status, 401);
  const blocked = await protect(new Request(origin + "/workspace/?demo=ready"), env);
  assert.match(await blocked.text(), /Log in to Lernvane/);
  const invalid = await protect(new Request(link + "%22%3E%3Cscript%3E"), env);
  assert.doesNotMatch(await invalid.text(), /<script|view=/);
});
