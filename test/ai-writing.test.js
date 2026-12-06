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
