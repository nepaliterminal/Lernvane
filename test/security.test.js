import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  configuration,
  handleSecurity as dispatchSecurity,
  signToken,
  verifyToken,
} from "../server/security.js";
import { handleAI } from "../server/ai.js";
import { protect } from "../server/gate.js";
import { withRequestDatabase } from "../server/database.js";

// Deliberately public, isolated fixtures: never use these credentials in a deployment.
const env = {
  VITE_FIREBASE_PROJECT_ID: "test-project",
  CRAMLY_SITE_PASSWORD: "test-only-visitor-password",
  CRAMLY_ADMIN_PASSWORD: "test-only-owner-password",
  CRAMLY_ADMIN_EMAILS: "admin@example.test",
  CRAMLY_ADMIN_TOTP_SECRET: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
  CRAMLY_DATABASE_URL: "test-only",
  CRAMLY_SESSION_SECRET: "test-only-signing-key-not-for-deployment-12345",
};
const handleSecurity = (request, config, ...args) =>
  withRequestDatabase(
    config,
    (scoped) => dispatchSecurity(request, scoped, ...args),
    () => ({
      query: async (sql) => assert.match(sql, /INSERT INTO cramly_admin_audit/),
      end: async () => {},
    }),
  );

test("Node adapter cannot bypass sign-in cooldown with spoofed platform headers", async () => {
  const child = spawn(process.execPath, ["server/serve.mjs"], {
    cwd: new URL("../", import.meta.url),
    env: { ...process.env, ...env, PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    const [output] = await once(child.stdout, "data", {
      signal: AbortSignal.timeout(10000),
    });
    const port = String(output).match(/port (\d+)/)?.[1];
    assert.ok(port, "protected server starts");
    const origin = "http://127.0.0.1:" + port;
    for (let attempt = 0; attempt < 11; attempt++) {
      const response = await fetch(origin + "/api/security", {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          "x-vercel-forwarded-for": randomUUID(),
          "x-real-ip": randomUUID(),
        },
        body: JSON.stringify({ action: "site-login", password: "wrong" }),
      });
      assert.equal(response.status, attempt < 10 ? 401 : 429);
      await response.text();
    }
  } finally {
    child.kill();
    await once(child, "exit");
  }
});
function request(body, cookie = "", extra = {}) {
  return new Request("https://study.example/api/security", {
    method: "POST",
    headers: {
      Origin: "https://study.example",
      "Content-Type": "application/json",
      Cookie: cookie,
      "x-real-ip": randomUUID(),
      ...extra,
    },
    body: JSON.stringify(body),
  });
}
const cookieOf = (response) => response.headers.get("set-cookie").split(";")[0];
async function login(kind) {
  if (kind === "admin")
    return "cramly_admin=" + await signToken(
      "admin",
      { account: "owner-fixture", email: env.CRAMLY_ADMIN_EMAILS },
      Date.now() + 1800000,
      env,
    );
  const response = await handleSecurity(
    request({
      action: kind + "-login",
      idToken: kind === "site" ? "fixture" : undefined,
      password: env["CRAMLY_" + kind.toUpperCase() + "_PASSWORD"],
    }),
    env, undefined, async token => { assert.equal(token, "fixture"); return "verified-account"; },
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
  assert.match(response.headers.get("set-cookie"), /Secure/);
  return cookieOf(response);
}

test("unconfigured protection fails closed for pages, assets and the security API", async () => {
  assert.equal(configuration({}).ready, false);
  assert.equal(
    (await protect(new Request("https://study.example/"), {})).status,
    503,
  );
  assert.equal(
    (
      await protect(
        new Request("https://study.example/workspace/assets/app.js"),
        {},
      )
    ).status,
    503,
  );
  assert.equal(
    (
      await handleSecurity(
        new Request("https://study.example/api/security"),
        {},
      )
    ).status,
    503,
  );
  assert.equal(
    configuration({ ...env, CRAMLY_ADMIN_PASSWORD: "" })
      .ready,
    false,
  );
});

test("anonymous visitors cannot fetch workspace assets, classic app or admin actions", async () => {
  const gate = await protect(
    new Request("https://study.example/index.html"),
    env,
  );
  const html = await gate.text();
  assert.match(html, /Continue with Google/);
  assert.match(html, /<title>Welcome · Lernvane<\/title>/);
  assert.match(
    html,
    /<meta name="apple-mobile-web-app-title" content="Lernvane">/,
  );
  assert.match(html, /Log in to Lernvane/);
  assert.doesNotMatch(html, /admin/i);
  assert.match(
    gate.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  for (const path of [
    "/workspace/assets/app.js",
    "/workspace/assets/app.css",
    "/workspace/runtime-config.js",
    "/workspace/manifest.webmanifest.bak",
    "/workspace/icon-192.png/extra",
    "/workspace/icon-private.png",
    "/generator.js",
    "/auth.js",
    "/config.js",
  ])
    assert.equal(
      (await protect(new Request("https://study.example" + path), env)).status,
      401,
    );
  assert.match(
    await (
      await protect(new Request("https://study.example/admin"), env)
    ).text(),
    /Admin password/,
  );
  assert.equal(
    (
      await handleSecurity(
        request({ action: "generate", count: 1, days: 31, redeemDays: 7 }),
        env,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await handleSecurity(
        request({ action: "site-login", password: "wrong" }),
        env,
      )
    ).status,
    401,
  );
});

test("Spotify's sign-in redirect reaches its callback page without a site session", async () => {
  for (const method of ["GET", "HEAD"]) {
    const request = new Request(
      "https://study.example/workspace/spotify-callback.html?code=x&state=y",
      { method },
    );
    assert.equal(await protect(request, env), null);
    assert.equal((await protect(request, {})).status, 503);
  }
  const other = await protect(
    new Request("https://study.example/workspace/other.html"),
    env,
  );
  assert.notEqual(other, null);
});

test("install metadata is public without broadening access or bypassing missing configuration", async () => {
  for (const path of [
    "/workspace/manifest.webmanifest",
    "/workspace/icon.svg",
    "/workspace/icon-192.png",
    "/workspace/icon-512.png",
    "/workspace/icon-maskable.png",
    "/workspace/apple-touch-icon.png",
  ]) {
    for (const method of ["GET", "HEAD"]) {
      const request = new Request("https://study.example" + path, { method });
      assert.equal(await protect(request, env), null);
      assert.equal((await protect(request, {})).status, 503);
    }
    assert.equal(
      (
        await protect(
          new Request("https://study.example" + path, { method: "POST" }),
          env,
        )
      ).status,
      401,
    );
  }
});

test("public homepage and sign-in pages use the same mark and same-origin install metadata", async () => {
  for (const path of ["/", "/signin", "/admin"]) {
    const response = await protect(
      new Request("https://study.example" + path),
      env,
    );
    const html = await response.text();
    assert.match(
      html,
      /rel="manifest" href="\/workspace\/manifest\.webmanifest"/,
    );
    assert.match(
      html,
      /rel="apple-touch-icon" href="\/workspace\/apple-touch-icon\.png"/,
    );
    assert.match(html, /rel="icon" href="\/workspace\/icon\.svg"/);
    assert.match(
      html,
      /class="brand" href="\/"><img src="\/workspace\/icon\.svg"[^>]+alt="">Lernvane/,
    );
    assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
    assert.match(html, /name="mobile-web-app-capable" content="yes"/);
    const policy = response.headers.get("content-security-policy");
    assert.match(policy, /manifest-src 'self';/);
    assert.match(policy, /img-src 'self';/);
    assert.match(policy, /default-src 'none';/);
    assert.match(policy, /frame-ancestors 'none'/);
  }
});

test("site and admin roles cannot be exchanged; password rotation invalidates only its role", async () => {
  const site = await login("site");
  const admin = await login("admin");
  assert.equal(
    await protect(
      new Request("https://study.example/workspace/assets/app.js", {
        headers: { cookie: site },
      }),
      env,
    ),
    null,
  );
  assert.notEqual(
    await protect(
      new Request("https://study.example/admin", { headers: { cookie: site } }),
      env,
    ),
    null,
  );
  assert.equal(
    await protect(
      new Request("https://study.example/admin", {
        headers: { cookie: admin },
      }),
      env,
    ),
    null,
  );
  const badRole = site.replace("cramly_site=", "cramly_admin=");
  assert.equal(
    (
      await handleSecurity(
        request(
          { action: "generate", count: 1, days: 31, redeemDays: 7 },
          badRole,
        ),
        env,
      )
    ).status,
    403,
  );
  const token = site.slice(site.indexOf("=") + 1);
  assert.equal(
    await verifyToken("site", token, {
      ...env,
      CRAMLY_SESSION_SECRET: "changed-secret-that-is-long-enough-to-validate",
    }),
    null,
  );
  assert.ok(
    await verifyToken("site", token, {
      ...env,
      CRAMLY_ADMIN_PASSWORD: "changed-owner-password",
    }),
  );
});

test("browser-changing actions reject cross-origin, absent origin and malformed requests", async () => {
  const admin = await login("admin");
  const body = { action: "generate", count: 1, days: 31, redeemDays: 7 };
  assert.equal(
    (
      await handleSecurity(
        request(body, admin, { Origin: "https://attacker.example" }),
        env,
      )
    ).status,
    403,
  );
  assert.equal(
    (await handleSecurity(request(body, admin, { Origin: "" }), env)).status,
    403,
  );
  assert.equal(
    (
      await handleSecurity(
        request(body, admin, { "Content-Type": "text/plain" }),
        env,
      )
    ).status,
    415,
  );
  assert.equal(
    (await handleSecurity(request({ ...body, count: 21 }, admin), env)).status,
    400,
  );
  assert.equal(
    (await handleSecurity(request({ ...body, days: 0 }, admin), env)).status,
    400,
  );
});

test("admin codes redeem into verified grants; expiry, tampering and wrong audiences fail", async () => {
  const admin = await login("admin");
  const site = await login("site");
  const generated = await handleSecurity(
    request(
      {
        action: "generate",
        count: 2,
        days: 31,
        redeemDays: 7,
        label: "Test batch",
      },
      admin,
    ),
    env,
  );
  const { codes } = await generated.json();
  assert.equal(codes.length, 2);
  assert.ok(codes.every(({ code }) => code.startsWith("LERNVANE-PRO-")));
  assert.notEqual(codes[0].code, codes[1].code);
  const redeem = (code) =>
    handleSecurity(request({ action: "redeem", code }, site), env);
  const legacyCode =
    "CRAMLY-PRO-" +
    (await signToken(
      "code",
      { id: randomUUID(), days: 31 },
      Date.now() + 60000,
      env,
    ));
  assert.equal((await redeem(legacyCode)).status, 200);
  const response = await redeem(codes[0].code);
  assert.equal(response.status, 200);
  const { access } = await response.json();
  assert.ok(access.remote);
  assert.ok(access.expiresAt > Date.now() + 30 * 86400000);
  const pro = cookieOf(response);
  const status = await (
    await handleSecurity(
      new Request("https://study.example/api/security", {
        headers: { Cookie: site + "; " + pro },
      }),
      env,
    )
  ).json();
  assert.ok(status.access.expiresAt > Date.now());
  const removed = await handleSecurity(
    request({ action: "remove-code-access" }, site + "; " + pro),
    env,
  );
  assert.equal(removed.status, 200);
  assert.match(removed.headers.get("set-cookie"), /^cramly_pro=;/);
  assert.match(removed.headers.get("set-cookie"), /Max-Age=0/);
  const signedOut = await handleSecurity(request({ action: "remove-code-access" }), env);
  assert.equal(signedOut.status, 401);
  assert.equal(status.admin, false);
  assert.equal(
    (
      await handleSecurity(
        request({ action: "redeem", code: codes[0].code }, site + "; " + pro),
        env,
      )
    ).status,
    409,
  );
  assert.equal(
    (await redeem(codes[0].code.slice(0, -10) + "invalidsig")).status,
    400,
  );
  const expired =
    "CRAMLY-PRO-" +
    (await signToken(
      "code",
      { id: randomUUID(), days: 31 },
      Date.now() - 60000,
      env,
    ));
  assert.equal((await redeem(expired)).status, 400);
  const wrongAudience =
    "CRAMLY-PRO-" +
    (await signToken(
      "admin",
      { id: randomUUID(), days: 31 },
      Date.now() + 60000,
      env,
    ));
  assert.equal((await redeem(wrongAudience)).status, 400);
  const rotated = {
    ...env,
    CRAMLY_SESSION_SECRET: "new-signing-key-not-for-deployment-123456",
  };
  assert.equal(
    await verifyToken("code", codes[0].code.slice("LERNVANE-PRO-".length), rotated),
    null,
  );
  // Codes intentionally support sharing, not single-use claims.
  assert.equal((await redeem(codes[0].code)).status, 200);
});

test("access-code Pro grants are bound to the redeeming account and never leak across Google accounts", async () => {
  const admin = await login("admin");
  const loginAs = async (accountId) => {
    const response = await handleSecurity(
      request({ action: "site-login", idToken: "token-" + accountId }),
      env,
      undefined,
      async () => accountId,
    );
    assert.equal(response.status, 200);
    return cookieOf(response);
  };
  const accountA = await loginAs("google-account-a");
  const accountB = await loginAs("google-account-b");
  const { codes } = await (
    await handleSecurity(
      request(
        { action: "generate", count: 1, days: 31, redeemDays: 7, label: "Isolation" },
        admin,
      ),
      env,
    )
  ).json();
  const code = codes[0].code;

  // Admin-only session without a Google/Firebase account cannot redeem a code.
  assert.equal(
    (await handleSecurity(request({ action: "redeem", code }, admin), env)).status,
    401,
  );

  // Account A redeems the code.
  const redeemedA = await handleSecurity(
    request({ action: "redeem", code }, accountA),
    env,
  );
  assert.equal(redeemedA.status, 200);
  const proA = cookieOf(redeemedA);

  const statusOf = async (cookie) =>
    (
      await handleSecurity(
        new Request("https://study.example/api/security", {
          headers: { Cookie: cookie },
        }),
        env,
      )
    ).json();

  // Account A sees its own Pro grant; Account B and admin-only do not.
  assert.ok((await statusOf(accountA + "; " + proA)).access?.expiresAt > Date.now());
  assert.equal((await statusOf(accountB + "; " + proA)).access, null);
  assert.equal((await statusOf(admin + "; " + proA)).access, null);

  // Legacy unbound cramly_pro cookies (without an account claim) grant nothing.
  const legacyPro =
    "cramly_pro=" +
    (await signToken("pro", { days: 31 }, Date.now() + 86400000, env));
  assert.equal((await statusOf(accountA + "; " + legacyPro)).access, null);
  assert.equal((await statusOf(accountB + "; " + legacyPro)).access, null);

  // Account B can still redeem its own code even while Account A's cookie is in the browser.
  const redeemedB = await handleSecurity(
    request({ action: "redeem", code }, accountB + "; " + proA),
    env,
  );
  assert.equal(redeemedB.status, 200);
  const proB = cookieOf(redeemedB);
  assert.ok((await statusOf(accountB + "; " + proB)).access?.expiresAt > Date.now());
  assert.equal((await statusOf(accountA + "; " + proB)).access, null);

  // Returning to Account A with its own cookie still restores Account A's grant.
  assert.ok((await statusOf(accountA + "; " + proA)).access?.expiresAt > Date.now());

  // AI usage checks verify the Bearer token account matches the Pro cookie's account.
  const aiEnv = {
    ...env,
    CRAMLY_AI_API_KEY: "test-only-provider-key",
    CRAMLY_DATABASE_URL: "test-only",
  };
  const aiUsage = async (cookie, bearerAccount) =>
    (
      await handleAI(
        new Request("https://study.example/api/ai", {
          method: "POST",
          headers: {
            origin: "https://study.example",
            cookie,
            authorization: "Bearer " + bearerAccount,
          },
          body: JSON.stringify({ kind: "usage" }),
        }),
        aiEnv,
        {
          verify: async (token) => token,
          plan: async () => "free",
          usage: { remaining: async (_account, plan) => ({ plan }) },
        },
      )
    ).json();

  assert.deepEqual(
    await aiUsage(accountA + "; " + proA, "google-account-a"),
    { remaining: { plan: "pro" } },
  );
  assert.deepEqual(
    await aiUsage(accountA + "; " + proA, "google-account-b"),
    { remaining: { plan: "free" } },
  );
  assert.deepEqual(
    await aiUsage(accountB + "; " + proA, "google-account-b"),
    { remaining: { plan: "free" } },
  );
});

test("logout expires site, admin and demo cookies and sign-in attempts receive a bounded cooldown", async () => {
  const admin = await login("admin");
  const logout = await handleSecurity(
    request({ action: "logout" }, admin),
    env,
  );
  assert.deepEqual(
    logout.headers.getSetCookie().map((value) => value.split("=")[0]),
    ["cramly_site", "cramly_admin", "cramly_demo"],
  );
  assert.ok(
    logout.headers.getSetCookie().every((value) => value.includes("Max-Age=0")),
  );
  const ip = randomUUID();
  for (let n = 0; n < 10; n++)
    assert.equal(
      (
        await handleSecurity(
        request({ action: "site-login", password: "wrong" }, "", {
            "x-real-ip": ip,
          }),
          env,
        )
      ).status,
      401,
    );
  assert.equal(
    (
      await handleSecurity(
        request(
          { action: "site-login", password: env.CRAMLY_ADMIN_PASSWORD },
          "",
          { "x-real-ip": ip },
        ),
        env,
      )
    ).status,
    429,
  );
});

test("Lernvane AI requires a site session and returns only generated text", async () => {
  const url = "https://cramly.example/api/ai";
  const aiEnv = {
    ...env,
    CRAMLY_AI_API_KEY: "test-only-provider-key",
    CRAMLY_AI_MODEL: "test-model",
    CRAMLY_DATABASE_URL: "test-only",
    VITE_FIREBASE_PROJECT_ID: "test-project",
  };
  const token = await signToken("site", {}, Date.now() + 60000, aiEnv);
  const request = (authenticated, origin = new URL(url).origin) =>
    new Request(url, {
      method: "POST",
      headers: { origin, cookie: authenticated ? "cramly_site=" + token : "" },
      body: JSON.stringify({ kind: "tutor", context: "", message: "Explain photosynthesis." }),
    });

  const shouldNotCallProvider = { fetch: () => assert.fail("Unexpected provider call") };
  assert.equal((await handleAI(request(false), aiEnv, shouldNotCallProvider)).status, 403);
  assert.equal(
    (await handleAI(request(true, "https://elsewhere.example"), aiEnv, shouldNotCallProvider)).status,
    403,
  );

  let calls = 0;
  const settled = [];
  const usage = {
    reserve: async (account, bucket, limit, estimate, budget) => {
      assert.equal(account, "guest");
      assert.equal(bucket, "tutor");
      assert.equal(limit, 10);
      assert.ok(estimate > 2048);
      assert.equal(budget, 1000000);
      return { id: "reservation" };
    },
    settle: async (...values) => settled.push(values),
  };
  const response = await handleAI(request(true), aiEnv, { usage, fetch: async (endpoint, options) => {
    calls++;
    assert.equal(endpoint, "https://freemodel.in/v1/chat/completions");
    assert.equal(options.headers.Authorization, "Bearer test-only-provider-key");
    const body = JSON.parse(options.body);
    assert.equal(body.model, "test-model");
    assert.deepEqual(body.messages[0], {
      role: "system",
      content: "You are Lernvane AI, a study assistant. Refer to yourself as Lernvane AI.",
    });
    assert.match(body.messages.at(-1).content, /Explain photosynthesis\.$/);
    return Response.json({
      model: "test-model",
      usage: { total_tokens: 123 },
      choices: [{ message: { content: "Plants use light to make sugars." } }],
    });
  } });
  assert.equal(calls, 1);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: "Plants use light to make sugars." });

  const failed = await handleAI(request(true), aiEnv, {
    usage,
    fetch: async () => new Response("Provider-specific error details", { status: 429 }),
  });
  assert.equal(failed.status, 502);
  assert.match((await failed.json()).error, /^Lernvane AI is unavailable/);
  assert.deepEqual(settled, [
    ["reservation", true, 123],
    ["reservation", false, 0],
  ]);

  const denied = await handleAI(request(true), aiEnv, {
    usage: { reserve: async () => ({ reason: "daily" }) },
    ...shouldNotCallProvider,
  });
  assert.equal(denied.status, 429);
  assert.match((await denied.json()).error, /midnight UTC/);
});
