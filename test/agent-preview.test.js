import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { serveApplication } from "../server/application.js";
import { protect } from "../server/gate.js";
import { signToken } from "../server/security.js";

const origin = "https://study.example";
const env = {
  CRAMLY_ADMIN_PASSWORD: randomBytes(16).toString("hex"),
  CRAMLY_SESSION_SECRET: randomBytes(32).toString("hex"),
  CRAMLY_PREVIEW_TOKEN: randomBytes(32).toString("hex"),
};
const request = (path, init) => new Request(origin + path, init);
const exchange = (token, from = origin) =>
  request("/preview", {
    method: "POST",
    headers: { origin: from, authorization: "Bearer " + token },
  });

test("a cross-site arrival exchanges the fragment from a same-origin page and removes it", async () => {
  const token = env.CRAMLY_PREVIEW_TOKEN;
  const response = await protect(
    request("/preview", { headers: { "sec-fetch-site": "cross-site" } }),
    env,
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-robots-tag"), "noindex");
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("set-cookie"), null);
  const html = await response.text();
  assert.ok(!html.includes(token));
  const [, nonce, script] = html.match(
    /<script nonce="([^"]+)">([^]*?)<\/script>/,
  );
  assert.ok(
    response.headers
      .get("content-security-policy")
      .includes("'nonce-" + nonce + "'"),
  );

  const navigations = [];
  let cookie;
  await runInNewContext(script, {
    location: {
      hash: "#" + token,
      replace: (path) => navigations.push(path),
    },
    history: { replaceState: (_state, _title, path) => navigations.push(path) },
    async fetch(path, init) {
      assert.deepEqual(navigations, ["/preview"]);
      const result = await protect(
        request(path, { ...init, headers: { ...init.headers, origin } }),
        env,
      );
      assert.equal(result.status, 204);
      const setCookie = result.headers.get("set-cookie");
      assert.match(
        setCookie,
        /^cramly_demo=[^;]+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=14400; Secure$/,
      );
      assert.ok(!setCookie.includes(token));
      cookie = setCookie.split(";")[0];
      return result;
    },
  });
  assert.deepEqual(navigations, ["/preview", "/workspace/?demo"]);
  assert.equal(
    await protect(request(navigations[1], { headers: { cookie } }), env),
    null,
  );
});

test("disabled, wrong, or cross-origin preview exchanges do not mint cookies", async () => {
  const { CRAMLY_PREVIEW_TOKEN: token, ...disabled } = env;
  for (const settings of [
    disabled,
    { ...env, CRAMLY_PREVIEW_TOKEN: "short" },
  ]) {
    for (const req of [request("/preview"), exchange(token)]) {
      const response = await protect(req, settings);
      assert.equal(response.status, 404);
      assert.equal(response.headers.get("set-cookie"), null);
    }
  }
  for (const req of [
    exchange("incorrect"),
    exchange(token, "https://wrong.example"),
  ]) {
    const response = await protect(req, env);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("set-cookie"), null);
  }
  assert.equal(
    (await protect(request("/preview?token=" + token), env)).headers.get(
      "set-cookie",
    ),
    null,
  );
});

test("preview exchange accepts padded Base64 from literal or percent-encoded fragments", async () => {
  const token = Buffer.alloc(32, 255).toString("base64");
  const settings = { ...env, CRAMLY_PREVIEW_TOKEN: token };
  for (const fragment of [token, encodeURIComponent(token)]) {
    const url = new URL(origin + "/preview#" + fragment);
    const response = await protect(exchange(url.hash.slice(1)), settings);
    assert.equal(response.status, 204);
  }
  assert.equal((await protect(exchange("%"), settings)).status, 401);
});

test("preview grants only demo access and is revoked independently of public demo sessions", async () => {
  const minted = await protect(exchange(env.CRAMLY_PREVIEW_TOKEN), env);
  const cookie = minted.headers.get("set-cookie").split(";")[0];
  const headers = { cookie };
  const workspace = request("/workspace/?demo", { headers });
  for (const path of ["/workspace/?demo", "/workspace/assets/app.js"])
    assert.equal(await protect(request(path, { headers }), env), null);
  for (const path of ["/admin", "/admin/", "/index.html"])
    assert.match(
      await (await protect(request(path, { headers }), env)).text(),
      /sign-in|Log in/i,
    );
  for (const path of ["/api/ai", "/api/billing", "/api/cloud-history"])
    assert.equal(
      (await protect(request(path, { method: "POST", headers }), env)).status,
      401,
    );

  const status = await serveApplication(request("/api/security", { headers }), {
    env,
  });
  const auth = await status.json();
  assert.equal(auth.site, false);
  assert.equal(auth.admin, false);
  assert.equal(auth.demo, true);
  assert.equal(auth.access, null);
  const audit = await serveApplication(
    request("/api/security", {
      method: "POST",
      headers: { ...headers, origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "admin-audit" }),
    }),
    { env },
  );
  assert.equal(audit.status, 403);

  const expired = await signToken(
    "preview",
    { demo: true },
    Date.now() - 1000,
    env,
  );
  assert.notEqual(
    await protect(
      request("/workspace/?demo", {
        headers: { cookie: "cramly_demo=" + expired },
      }),
      env,
    ),
    null,
  );
  const { CRAMLY_PREVIEW_TOKEN: token, ...disabled } = env;
  const demo = await protect(request("/demo"), env);
  const demoCookie = demo.headers.get("set-cookie").split(";")[0];
  for (const settings of [
    disabled,
    { ...env, CRAMLY_PREVIEW_TOKEN: token + "rotated" },
  ]) {
    assert.notEqual(await protect(workspace, settings), null);
    assert.equal(
      await protect(
        request("/workspace/?demo", { headers: { cookie: demoCookie } }),
        settings,
      ),
      null,
    );
  }
});
