import test from "node:test";
import assert from "node:assert/strict";
import { requestCramlyAI } from "../docs/generator.js";
import { protect } from "../server/gate.js";

const env = {
  CRAMLY_ADMIN_PASSWORD: "isolated-response-test-password",
  CRAMLY_SESSION_SECRET: "isolated-response-test-key-not-for-deployment",
};
const request = {
  kind: "curriculum-coach",
  context: "Unit 5 now, Unit 4 next quarter",
  message: "Plan my week",
};

test("an expired or absent website session returns actionable JSON without granting access", async () => {
  for (const cookie of ["", "cramly_site=expired-or-invalid"]) {
    const gate = await protect(
      new Request("https://study.example/api/ai", {
        headers: { Cookie: cookie },
      }),
      env,
    );
    assert.equal(gate.status, 401);
    assert.match(gate.headers.get("content-type"), /application\/json/);
    assert.match(gate.headers.get("cache-control"), /no-store/);
    assert.equal((await gate.clone().json()).code, "site_sign_in_required");
    await assert.rejects(
      requestCramlyAI(request, undefined, async () => gate),
      /Reload this page to sign in again/,
    );
  }
  const page = await protect(
    new Request("https://study.example/workspace/"),
    env,
  );
  assert.match(page.headers.get("content-type"), /text\/html/);
  const asset = await protect(
    new Request("https://study.example/workspace/assets/app.js"),
    env,
  );
  assert.equal(asset.status, 401);
});

test("unconfigured protection returns JSON for AI but remains fail-closed", async () => {
  const gate = await protect(new Request("https://study.example/api/ai"), {});
  assert.equal(gate.status, 503);
  assert.equal((await gate.json()).code, "site_not_configured");
});

test("old gates and hosting/CDN responses are not reported as JSON syntax errors or model replies", async () => {
  const cases = [
    [401, "Website sign-in required.", /sign-in expired or is missing/],
    [403, "<html>Request blocked</html>", /server blocked/],
    [404, "<html>Not found</html>", /not serving.*endpoint/],
    [504, "FUNCTION_INVOCATION_TIMEOUT", /too long to respond/],
    [500, "FUNCTION_INVOCATION_FAILED", /HTTP 500/],
    [200, "<html>Sign in</html>", /unreadable response/],
  ];
  for (const [status, body, expected] of cases) {
    await assert.rejects(
      requestCramlyAI(
        request,
        undefined,
        async () => new Response(body, { status }),
      ),
      (error) => {
        assert.equal(error instanceof SyntaxError, false);
        assert.match(error.message, expected);
        assert.doesNotMatch(error.message, /<html>|FUNCTION_INVOCATION/);
        return true;
      },
    );
  }
});

test("AI replies, quota errors and usage remain intact", async () => {
  const text = { text: "Study Unit 5 this week." };
  assert.deepEqual(
    await requestCramlyAI(request, "fixture", async (url, init) => {
      assert.equal(url, "/api/ai");
      assert.equal(init.headers.Authorization, "Bearer fixture");
      assert.deepEqual(JSON.parse(init.body), request);
      return Response.json(text);
    }),
    text,
  );
  const usage = { remaining: { tutor: 10 } };
  assert.deepEqual(
    await requestCramlyAI({ kind: "usage" }, undefined, async () =>
      Response.json(usage),
    ),
    usage,
  );
  await assert.rejects(
    requestCramlyAI(request, undefined, async () =>
      Response.json(
        { error: "Daily Lernvane AI limit reached." },
        { status: 429 },
      ),
    ),
    /Daily Lernvane AI limit reached/,
  );
});

test("AI failures surface a shareable application or hosting request ID, not raw error details", async () => {
  const appId = "21235179-65d5-43a0-9a33-f927aaa10000";
  const hostId = "pdx1::pdx1::test-123abc";
  await assert.rejects(
    requestCramlyAI(request, undefined, async () =>
      Response.json({
        error: "Lernvane AI took too long to respond. Please retry.",
        code: "provider_timeout",
        requestId: appId,
      }, { status: 504, headers: { "x-vercel-id": hostId } }),
    ),
    { message: "Lernvane AI took too long to respond. Please retry. Request ID: " + appId },
  );
  await assert.rejects(
    requestCramlyAI(request, undefined, async () =>
      new Response("Internal hosting details", {
        status: 502,
        headers: { "x-vercel-id": hostId },
      }),
    ),
    (error) => {
      assert.match(error.message, /HTTP 502/);
      assert.ok(error.message.endsWith("Request ID: " + hostId));
      assert.doesNotMatch(error.message, /Internal hosting details/);
      return true;
    },
  );
});
