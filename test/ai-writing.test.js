import test from "node:test";
import assert from "node:assert/strict";
import { handleAI } from "../server/ai.js";
import { signToken } from "../server/security.js";

const url = "https://study.example/api/ai";
const env = {
  CRAMLY_ADMIN_PASSWORD: "isolated-writing-test-password",
  CRAMLY_SESSION_SECRET: "isolated-writing-test-key-not-for-deployment",
  CRAMLY_AI_API_KEY: "test-only-provider-key",
  CRAMLY_DATABASE_URL: "test-only",
  VITE_FIREBASE_PROJECT_ID: "test-project",
};
const note = "Chloroplasts are where photosynthesis happens in plant cells.";
const draft = "Schools should save water, starting with leaking faucets.";

async function fixture(kind) {
  const session = await signToken("site", {}, Date.now() + 60_000, env);
  const input = {
    kind,
    context: kind === "essay" ? "" : note,
    message: kind === "essay" ? draft : "",
  };
  const settled = [];
  const deps = {
    verify: async () => "account",
    plan: async () => "pro",
    usage: {
      async reserve(account, bucket, limit) {
        assert.deepEqual([account, bucket, limit], ["account", "writing", 5]);
        return { id: "reservation" };
      },
      async settle(...values) {
        settled.push(values);
      },
    },
  };
  return {
    settled,
    run(fetch, overrides) {
      return handleAI(
        new Request(url, {
          method: "POST",
          headers: {
            origin: new URL(url).origin,
            cookie: "cramly_site=" + session,
            authorization: "Bearer fixture",
          },
          body: JSON.stringify(input),
        }),
        env,
        { ...deps, fetch, ...overrides },
      );
    },
  };
}

for (const [kind, input, instruction, text] of [
  [
    "guide",
    note,
    /study guide.*retrieval questions/,
    "## Key concepts\nChloroplasts carry out photosynthesis.",
  ],
  [
    "essay",
    draft,
    /review the draft.*prioritized revisions/i,
    "## Thesis\nState why fixing leaks should come first.",
  ],
]) {
  test(`${kind} can retry a rejected provider request and only successful output uses daily allowance`, async (t) => {
    const log = t.mock.method(console, "warn", () => {});
    const { run, settled } = await fixture(kind);
    const failed = await run(
      async () => new Response("Internal provider detail", { status: 429 }),
    );
    const { code, requestId, error } = await failed.json();
    assert.equal(failed.status, 502);
    assert.equal(code, "provider_rejected");
    assert.match(requestId, /^[a-f0-9-]{36}$/);
    assert.match(error, /retry/i);
    assert.deepEqual(
      log.mock.calls.map(({ arguments: args }) => args),
      [
        [
          "Lernvane AI request failed",
          { requestId, kind, code, providerStatus: 429 },
        ],
      ],
    );

    let outgoing;
    const response = await run(async (_url, options) => {
      outgoing = JSON.parse(options.body);
      return Response.json({
        usage: { total_tokens: 120 },
        choices: [{ finish_reason: "stop", message: { content: text } }],
      });
    });
    assert.match(outgoing.messages[1].content, instruction);
    assert.ok(outgoing.messages[1].content.includes(input));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { text });
    assert.deepEqual(settled, [
      ["reservation", false, 0],
      ["reservation", true, 120],
    ]);
  });
}

test("writing failures distinguish unusable output, upstream transport and server errors", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { run, settled } = await fixture("essay");
  const cases = [
    [() => new Response("not JSON"), 502, "provider_invalid_output"],
    [
      () => Response.json({ choices: [{ message: { content: " " } }] }),
      502,
      "provider_invalid_output",
    ],
    [
      () =>
        Response.json({
          choices: [
            { finish_reason: "length", message: { content: "unfinished" } },
          ],
        }),
      502,
      "provider_invalid_output",
    ],
    [
      () => {
        throw new TypeError("Provider transport failed");
      },
      502,
      "provider_unreachable",
    ],
  ];
  for (const [fetch, status, code] of cases) {
    const response = await run(fetch);
    assert.equal(response.status, status);
    assert.equal((await response.json()).code, code);
  }
  assert.deepEqual(
    settled,
    cases.map(() => ["reservation", false, null]),
  );

  let providerCalled = false;
  const response = await run(
    () => {
      providerCalled = true;
    },
    {
      usage: {
        async reserve() {
          throw new Error("Internal database error");
        },
      },
    },
  );
  assert.equal(providerCalled, false);
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.code, "server_error");
  assert.doesNotMatch(body.error, /database/);
});

test("guide and essay get a longer upstream deadline and aborted attempts do not use daily allowance", async (t) => {
  t.mock.method(console, "warn", () => {});
  const deadline = t.mock.method(AbortSignal, "timeout", () =>
    AbortSignal.abort(new DOMException("Timeout", "TimeoutError")),
  );
  for (const kind of ["guide", "essay", "summary"]) {
    const { run, settled } = await fixture(kind);
    const response = await run(async (_url, { signal }) =>
      signal.throwIfAborted(),
    );
    assert.equal(response.status, 504);
    assert.equal((await response.json()).code, "provider_timeout");
    assert.deepEqual(settled, [["reservation", false, null]]);
  }
  assert.deepEqual(
    deadline.mock.calls.map(({ arguments: args }) => args),
    [[30_000], [30_000], [18_000]],
  );
});

test("falls back to secondary models when the primary model fails or returns empty content", async () => {
  const { run, settled } = await fixture("guide");
  const seenModels = [];
  const response = await run(async (_url, options) => {
    const body = JSON.parse(options.body);
    seenModels.push(body.model);
    if (seenModels.length === 1) {
      return Response.json({ choices: [{ message: { content: "" } }] });
    }
    return Response.json({
      usage: { total_tokens: 88 },
      choices: [{ finish_reason: "stop", message: { content: "## Study guide\nPhotosynthesis makes glucose." } }],
    });
  });
  assert.equal(response.status, 200);
  assert.equal(seenModels.length, 2);
  assert.notEqual(seenModels[0], seenModels[1]);
  assert.deepEqual(await response.json(), {
    text: "## Study guide\nPhotosynthesis makes glucose.",
  });
  assert.deepEqual(settled, [["reservation", true, 88]]);
});

test("401 invalid_api_key stops immediately without trying fallback models and logs providerError", async (t) => {
  const log = t.mock.method(console, "warn", () => {});
  const { run, settled } = await fixture("guide");
  let calls = 0;
  const response = await run(async () => {
    calls++;
    return Response.json(
      { error: { type: "authentication_error", code: "invalid_api_key" } },
      { status: 401 },
    );
  });
  assert.equal(calls, 1);
  assert.equal(response.status, 502);
  const body = await response.json();
  assert.equal(body.code, "provider_rejected");
  assert.deepEqual(settled, [["reservation", false, 0]]);
  assert.equal(log.mock.calls[0].arguments[1].providerError, "invalid_api_key");
});

test("auto-routes gsk_ keys and CRAMLY_AI_BASE_URL to Groq with Groq default models", async () => {
  const session = await signToken("site", {}, Date.now() + 60_000, env);
  const groqEnv = { ...env, CRAMLY_AI_API_KEY: "gsk_test_only_key" };
  let seenEndpoint;
  let seenModel;
  const response = await handleAI(
    new Request(url, {
      method: "POST",
      headers: {
        origin: new URL(url).origin,
        cookie: "cramly_site=" + session,
        authorization: "Bearer fixture",
      },
      body: JSON.stringify({ kind: "guide", context: note, message: "" }),
    }),
    groqEnv,
    {
      verify: async () => "account",
      plan: async () => "pro",
      usage: {
        reserve: async () => ({ id: "reservation" }),
        settle: async () => {},
      },
      fetch: async (endpoint, options) => {
        seenEndpoint = endpoint;
        seenModel = JSON.parse(options.body).model;
        return Response.json({
          usage: { total_tokens: 42 },
          choices: [{ finish_reason: "stop", message: { content: "## Guide\nReady." } }],
        });
      },
    },
  );
  assert.equal(response.status, 200);
  assert.equal(seenEndpoint, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(seenModel, "llama-3.3-70b-versatile");
});

test("discovers an active chat model via /models when static models return 404", async () => {
  const session = await signToken("site", {}, Date.now() + 60_000, env);
  const groqEnv = { ...env, CRAMLY_AI_API_KEY: "gsk_discovery_test_key" };
  const calls = [];
  const response = await handleAI(
    new Request(url, {
      method: "POST",
      headers: {
        origin: new URL(url).origin,
        cookie: "cramly_site=" + session,
        authorization: "Bearer fixture",
      },
      body: JSON.stringify({ kind: "guide", context: note, message: "" }),
    }),
    groqEnv,
    {
      verify: async () => "account",
      plan: async () => "pro",
      usage: {
        reserve: async () => ({ id: "reservation" }),
        settle: async () => {},
      },
      fetch: async (endpoint, options) => {
        calls.push({ endpoint, method: options.method });
        if (endpoint.endsWith("/models")) {
          return Response.json({
            data: [
              { id: "whisper-large-v3" },
              { id: "llama-4-maverick-17b-128e-instruct" },
            ],
          });
        }
        const model = JSON.parse(options.body).model;
        if (model === "llama-4-maverick-17b-128e-instruct") {
          return Response.json({
            usage: { total_tokens: 55 },
            choices: [{ finish_reason: "stop", message: { content: "## Guide\nDiscovered!" } }],
          });
        }
        return Response.json(
          { error: { code: "model_not_found" } },
          { status: 404 },
        );
      },
    },
  );
  assert.equal(response.status, 200);
  assert.ok(calls.some((c) => c.endpoint === "https://api.groq.com/openai/v1/models" && c.method === "GET"));
  assert.deepEqual(await response.json(), { text: "## Guide\nDiscovered!" });
});
