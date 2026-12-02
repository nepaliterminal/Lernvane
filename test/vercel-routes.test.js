import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import test from "node:test";
import router from "../api/[route].js";
import { handleClassPacing } from "../server/class-pacing.js";
import {
  handlePacketTransfer,
  handlePacketUpload,
} from "../server/packet-transfer.js";
import { handleQuizBattle } from "../server/quiz-battle.js";
import { handleStudyGroups } from "../server/study-groups.js";
import { handleUsage } from "../server/usage.js";

test("combined Vercel function dispatches by exact request path, never by query", async () => {
  const routes = [
    ["class-pacing", handleClassPacing],
    ["packet-transfer", handlePacketTransfer],
    ["packet-upload", handlePacketUpload],
    ["quiz-battle", handleQuizBattle],
    ["study-groups", handleStudyGroups],
    ["usage", handleUsage],
  ];
  for (const [path, handler] of routes) {
    const request = new Request(
      "https://study.example/api/" + path + "?route=packet-upload",
      {
        method: "POST",
        headers: { Origin: "https://study.example" },
      },
    );
    const [expected, actual] = await Promise.all([
      handler(request.clone()),
      router.fetch(request),
    ]);
    assert.equal(actual.status, expected.status, path);
    assert.equal(await actual.text(), await expected.text(), path);
  }
  const invalid = await router.fetch(
    new Request("https://study.example/api/not-a-route?route=usage"),
  );
  assert.equal(invalid.status, 404);
  assert.match(invalid.headers.get("cache-control"), /no-store/);
});

test("Vercel entrypoints stay below the Hobby function limit including the proxy", async () => {
  const files = await readdir(new URL("../api/", import.meta.url), {
    recursive: true,
    withFileTypes: true,
  });
  const functions = files.filter(
    (file) => file.isFile() && /\.(?:[cm]?[jt]sx?|py|go|rs)$/.test(file.name),
  );
  assert.ok(
    functions.length + 1 <= 12,
    "Consolidate related Vercel API handlers instead of adding another function.",
  );
});
