import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { handleAI } from "../server/ai.js";
import { signToken } from "../server/security.js";
import { studioRequest } from "../src/studioAI.ts";
import StudioPrivacyNotice from "../src/StudioPrivacyNotice.ts";

const env = {
  CRAMLY_ADMIN_PASSWORD: "isolated-studio-test-password",
  CRAMLY_SESSION_SECRET: "isolated-studio-test-key-not-for-deployment",
  CRAMLY_AI_API_KEY: "test-only-provider-key",
  CRAMLY_DATABASE_URL: "test-only",
  VITE_FIREBASE_PROJECT_ID: "test-project",
};
const note = "Pavement increases runoff and reduces infiltration.";
const origin = "https://study.example";
const accountId = "fixture-verified-account-id";

async function providerPrompt(body, plan, bucket, limit) {
  const token = await signToken("site", {}, Date.now() + 60000, env);
  const request = new Request(origin + "/api/ai", {
    method: "POST",
    headers: {
      origin,
      cookie: "cramly_site=" + token,
      ...(plan === "pro" ? { authorization: "Bearer isolated-test-token" } : {}),
    },
    body: JSON.stringify(body),
  });
  let prompt;
  const response = await handleAI(request, env, {
    verify: async () => accountId,
    plan: async () => plan,
    usage: {
      reserve: async (account, actualBucket, actualLimit) => {
        assert.equal(account, plan === "pro" ? accountId : "guest");
        assert.equal(actualBucket, bucket);
        assert.equal(actualLimit, limit);
        return { id: "reservation" };
      },
      settle: async () => {},
    },
    fetch: async (_url, init) => {
      assert.deepEqual(Object.keys(init.headers).sort(), ["Authorization", "Content-Type"]);
      assert.equal(init.headers.Authorization, "Bearer test-only-provider-key");
      assert.deepEqual(Object.keys(JSON.parse(init.body)).sort(), ["max_tokens", "messages", "model"]);
      assert.ok(!init.body.includes(accountId));
      assert.doesNotMatch(init.body, /fixture-account-id|fictional@example\.test|Fictional Student/);
      prompt = JSON.parse(init.body).messages.at(-1).content;
      return Response.json({
        choices: [{ message: { content: "Fixture reply" } }],
      });
    },
  });
  assert.equal(response.status, 200);
  return prompt;
}

test("AI Studio explains external processing and warns against identifiable student data", () => {
  const html = renderToStaticMarkup(createElement(StudioPrivacyNotice));
  assert.match(html, /notes, messages.*text from imported files can leave Lernvane/);
  assert.match(html, /href="https:\/\/freemodel\.in\/privacy" target="_blank" rel="noopener noreferrer">FreeModel/);
  assert.match(html, /haven’t verified.*training, or honors deletion requests/);
  assert.match(html, /names, email addresses, student IDs,.*identify you or another student/);
});

test("a signed-in AI Studio request does not forward structured identity fields", async () => {
  const prompt = await providerPrompt({
    kind: "summary",
    context: note,
    message: "",
    userId: "fixture-account-id",
    email: "fictional@example.test",
    name: "Fictional Student",
  }, "pro", "writing", 5);
  assert.equal(prompt.split("\nNOTE:\n")[1], note);
});

test("a summary only sends the selected note, not an unrelated draft or tutor history", async () => {
  const draft = "Draft about photosynthesis";
  const chat = [{ role: "You", text: "What does the Calvin cycle use?" }];
  const request = studioRequest("summary", note, draft, chat, true, ["Calvin cycle"]);
  assert.deepEqual(request, { kind: "summary", context: note, message: "" });
  const prompt = await providerPrompt(request, "pro", "writing", 5);
  assert.match(prompt, /Summarize only the selected note/);
  assert.equal(prompt.split("\nNOTE:\n")[1], note);
  assert.doesNotMatch(prompt, /photosynthesis|Calvin cycle/);
});

test("a transcript summary keeps the formatting request separate from source material", async () => {
  const message = "Make concise study notes with Term: definition lines when supported.";
  const prompt = await providerPrompt(
    { kind: "summary", context: note, message },
    "pro", "writing", 5,
  );
  assert.ok(prompt.includes("Formatting request (not source material):\n" + message));
  assert.equal(prompt.split("\nNOTE:\n")[1], note);
});

test("Pro tutoring preserves weak-topic personalization in both tutor modes", async () => {
  for (const hintMode of [false, true]) {
    const request = studioRequest(
      "tutor", note, "What should I review?", [], hintMode, ["Infiltration"],
    );
    const prompt = await providerPrompt(request, "pro", "tutor", 30);
    assert.match(prompt, /Student weak topics: Infiltration/);
  }
});

test("Hint mode uses the tutor allowance and instructs the provider to withhold the answer", async () => {
  const message = "Why does pavement increase runoff?";
  const request = studioRequest("tutor", note, message, [], true);
  assert.deepEqual(request, { kind: "tutor-hint", context: note, message });
  const prompt = await providerPrompt(request, "free", "tutor", 10);
  assert.match(prompt, /Hint mode is on/);
  assert.match(prompt, /one brief, indirect cue, then ask exactly one guiding question and stop/);
  assert.match(prompt, /Do not give the answer, the decisive reasoning/);
  assert.match(prompt, /after the student attempts the same problem or explicitly asks you to reveal the answer/);
  assert.ok(prompt.endsWith("\nSTUDENT:\n" + message));
});

test("regular tutor mode also handles a written hint request and keeps the latest attempt in context", async () => {
  const message = "I think rough surfaces may slow water down. Can I have another hint?";
  const chat = [{ role: "You", text: "Give me a hint about pavement and runoff." }];
  const request = studioRequest("tutor", note.padEnd(60000, " "), message, chat, false);
  assert.equal(request.kind, "tutor");
  assert.equal(request.context.length, 60000);
  assert.ok(request.context.endsWith(chat[0].text));
  const prompt = await providerPrompt(request, "free", "tutor", 10);
  assert.match(prompt, /Use hint mode when the student asks for a hint/);
  assert.match(prompt, /If they ask for another hint, do not reveal the answer even after an attempt/);
  assert.ok(prompt.endsWith("\nSTUDENT:\n" + message));
});

test("hint-mode follow-ups see a student's attempt after a long pasted problem", async () => {
  const problem = "Compare runoff from a parking lot and a meadow.";
  const attempt = "My attempt: less water soaks into the parking lot.";
  const posted = problem.padEnd(11000, " ") + "\n" + attempt;
  const chat = [
    { role: "You", text: "Earlier exercise".padEnd(12000, ".") },
    ...Array.from({ length: 6 }, () => ({ role: "You", text: "x".repeat(12000) })),
    { role: "You", text: posted },
  ];
  const request = studioRequest("tutor", note, "Is my reasoning right?", chat, true);
  assert.equal(request.context.length, 60000);
  assert.doesNotMatch(request.context, /Earlier exercise/);
  const prompt = await providerPrompt(request, "free", "tutor", 10);
  assert.ok(prompt.includes("You: " + posted + "\nSTUDENT:\n"));
});

test("a selected passage, the latest attempt, and the tutor's guiding question survive long history", async () => {
  const passage = "Lesson transcript:".padEnd(48000, " ") + note;
  const attempt = "My attempt: less water soaks into the parking lot.";
  const posted = "Compare a parking lot and a meadow.".padEnd(11000, " ") + attempt;
  const question = "Where would a puddle stay longer?";
  const chat = [
    { role: "You", text: "Older problem".padEnd(12000, ".") },
    { role: "You", text: posted },
    { role: "Lernvane", text: "Previous feedback".padEnd(4000, ".") + "\n" + question },
  ];
  const request = studioRequest("tutor", passage, "Is my reasoning right?", chat, true);
  assert.ok(request.context.length <= 60000);
  assert.doesNotMatch(request.context, /Older problem/);
  const prompt = await providerPrompt(request, "free", "tutor", 10);
  assert.ok(prompt.includes("\nCONTEXT:\n" + passage + "\n"));
  assert.ok(prompt.includes(attempt + "\nLernvane: "));
  assert.ok(prompt.endsWith(question + "\nSTUDENT:\nIs my reasoning right?"));
});
