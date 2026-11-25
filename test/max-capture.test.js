import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { chapterError, collectPages } from "../src/max/chapter-scan/limits.ts";
import {
  audioMime,
  audioLimit,
  youtubeLink,
} from "../src/max/capture/formats.js";
import { handleCapture, reserveCapture } from "../server/max-capture.js";

const canonical = "https://www.youtube.com/watch?v=1a2B3c4_d-5";
test("only individual YouTube video links become model input", () => {
  for (const url of [
    canonical + "&list=x&t=80",
    "https://youtu.be/1a2B3c4_d-5?t=8",
    "https://m.youtube.com/shorts/1a2B3c4_d-5",
  ])
    assert.equal(youtubeLink(url), canonical);
  for (const url of [
    "https://youtube.com.example/watch?v=1a2B3c4_d-5",
    "http://youtu.be/1a2B3c4_d-5",
    "https://a:b@youtube.com/watch?v=1a2B3c4_d-5",
    "https://youtube.com/playlist?list=x",
    "https://example.com/lesson",
    "https://youtu.be/too-short",
    {},
    null,
  ])
    assert.equal(youtubeLink(url), null);
  assert.equal(audioMime("audio/webm;codecs=opus"), "audio/webm");
  assert.equal(audioMime("audio/mp4"), "audio/m4a");
  assert.equal(audioMime("video/webm"), null);
});

test("chapter bounds, order, cancellation and empty pages", async () => {
  const jpg = { name: "one.jpg", type: "image/jpeg", size: 1 };
  const pdf = { name: "chapter.pdf", type: "application/pdf", size: 1024 };
  for (const files of [[jpg, jpg], [pdf]])
    assert.equal(chapterError(files), "");
  for (const files of [
    [],
    Array(51).fill(jpg),
    [pdf, jpg],
    [{ ...jpg, size: 0 }],
    [{ ...pdf, size: 26e6 }],
  ])
    assert.ok(chapterError(files));
  const ctl = new AbortController();
  assert.equal(
    await collectPages(3, async (n) => " text " + n + " ", ctl.signal),
    "text 1\n\ntext 2\n\ntext 3",
  );
  await assert.rejects(
    collectPages(2, async (n) => (n === 2 ? "" : "first"), ctl.signal),
    /page 2/,
  );
  await assert.rejects(
    collectPages(2, async () => "t".repeat(30000), ctl.signal),
    /60,000/,
  );
  await assert.rejects(
    collectPages(51, async () => assert.fail(), ctl.signal),
    /50/,
  );
  const pages = [];
  await assert.rejects(
    collectPages(
      3,
      async (n) => {
        pages.push(n);
        ctl.abort();
        return "text";
      },
      ctl.signal,
    ),
    { name: "AbortError" },
  );
  assert.deepEqual(pages, [1]);
});

const env = { CRAMLY_CAPTURE_GEMINI_KEY: "test-only" };
const req = (type, body) =>
  new Request("https://example.test/api/max-capture", {
    method: "POST",
    headers: { "Content-Type": type },
    body,
  });
const link = () => req("application/json", JSON.stringify({ url: canonical }));
const ok = {
  gate: async () => ({ account: "account" }),
  reserve: async () => true,
};
const noCalls = async () => assert.fail("Unexpected provider call");
test("hosted capture gates access before reading media or using quota", async () => {
  let reserved = false,
    fetched = false;
  const input = link();
  const denied = await handleCapture(input, env, {
    gate: () => ({ response: new Response("Max required", { status: 403 }) }),
    reserve: () => {
      reserved = true;
    },
    fetcher: () => {
      fetched = true;
    },
  });
  assert.equal(denied.status, 403);
  assert.equal(input.bodyUsed, false);
  assert.equal(reserved, false);
  assert.equal(fetched, false);
  assert.equal(
    (await handleCapture(link(), {}, { ...ok, fetcher: noCalls })).status,
    503,
  );
});

test("oversize, unsupported and empty inputs never reach the provider or spend quota", async () => {
  let spent = 0;
  for (const [input, status] of [
    [
      req("application/json", JSON.stringify({ url: "https://localhost" })),
      400,
    ],
    [req("audio/ogg", new Uint8Array(audioLimit + 1)), 413],
    [req("audio/ogg", ""), 413],
    [req("text/plain", "hello"), 415],
    [req("application/json", "{"), 400],
  ]) {
    assert.equal(
      (
        await handleCapture(input, env, {
          ...ok,
          reserve: () => {
            spent++;
            return true;
          },
          fetcher: noCalls,
        })
      ).status,
      status,
    );
  }
  assert.equal(spent, 0);
});

test("quota, input tokens and incomplete Gemini output fail closed", async () => {
  assert.equal(
    (
      await handleCapture(link(), env, {
        ...ok,
        reserve: () => false,
        fetcher: noCalls,
      })
    ).status,
    429,
  );
  assert.equal(
    (
      await handleCapture(link(), env, {
        ...ok,
        reserve: () => {
          throw Error();
        },
        fetcher: noCalls,
      })
    ).status,
    503,
  );
  const calls = [];
  const over = await handleCapture(link(), env, {
    ...ok,
    fetcher: (url) => {
      calls.push(url);
      return Response.json({ totalTokens: 128001 });
    },
  });
  assert.equal(over.status, 413);
  assert.equal(calls.length, 1);
  for (const output of [
    {
      finishReason: "MAX_TOKENS",
      content: { parts: [{ text: '{"notes":"Partial"}' }] },
    },
    { finishReason: "STOP", content: { parts: [{ text: '{"notes":null}' }] } },
  ]) {
    const res = await handleCapture(link(), env, {
      ...ok,
      fetcher: (url) =>
        Response.json(
          url.endsWith(":countTokens")
            ? { totalTokens: 45 }
            : { candidates: [output] },
        ),
    });
    assert.equal(res.status, 422);
  }
});

test("only canonical media and a fixed prompt reach the provider", async () => {
  for (const [input, expected] of [
    [link(), { fileData: { fileUri: canonical } }],
    [
      req("audio/mp4", "sample lecture"),
      {
        inlineData: {
          mimeType: "audio/m4a",
          data: Buffer.from("sample lecture").toString("base64"),
        },
      },
    ],
  ]) {
    const calls = [];
    const res = await handleCapture(input, env, {
      ...ok,
      fetcher: (url, options) => {
        assert.equal(
          options.headers["x-goog-api-key"],
          env.CRAMLY_CAPTURE_GEMINI_KEY,
        );
        const data = JSON.parse(options.body);
        assert.deepEqual(data.contents[0].parts[0], expected);
        calls.push(url);
        return Response.json(
          url.endsWith(":countTokens")
            ? { totalTokens: 17 }
            : {
                candidates: [
                  {
                    finishReason: "STOP",
                    content: {
                      parts: [
                        {
                          text: JSON.stringify({
                            notes: "One: First\nTwo: Second",
                          }),
                        },
                      ],
                    },
                  },
                ],
              },
        );
      },
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control"), /no-store/);
    assert.deepEqual(await res.json(), { notes: "One: First\nTwo: Second" });
    assert.equal(calls.length, 2);
  }
});

test(
  "independent hosted attempts cannot overspend the daily quota",
  { skip: !process.env.CRAMLY_TEST_DATABASE_URL },
  async () => {
    const config = { connectionString: process.env.CRAMLY_TEST_DATABASE_URL };
    const admin = new pg.Pool(config);
    const schema = "capture_" + randomUUID().replaceAll("-", "");
    const db = new pg.Pool({ ...config, options: "-c search_path=" + schema });
    try {
      await admin.query("CREATE SCHEMA " + schema);
      await db.query(
        await readFile(
          new URL("../scripts/max-capture.sql", import.meta.url),
          "utf8",
        ),
      );
      const results = await Promise.all(
        Array.from({ length: 12 }, () => reserveCapture("A", {}, db)),
      );
      assert.equal(results.filter(Boolean).length, 4);
      assert.equal(await reserveCapture("B", {}, db), true);
      await db.query(
        "UPDATE max_capture_usage SET day=day-1 WHERE account='A'",
      );
      assert.equal(await reserveCapture("A", {}, db), true);
      assert.equal(
        (
          await db.query(
            "SELECT attempts FROM max_capture_usage WHERE account='A'",
          )
        ).rows[0].attempts,
        1,
      );
    } finally {
      await db.end();
      await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      await admin.end();
    }
  },
);
