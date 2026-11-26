import test from "node:test";
import assert from "node:assert/strict";
import {
  askVoiceTutor,
  defaultRubric,
  gradeEssay,
  homework,
} from "../src/max/tutors/requests.ts";
import {
  dictate,
  readAloud,
  recognitionAPI,
  speechChunks,
} from "../src/max/tutors/speech.ts";

test("a worked example includes the student's exact problem and attempt in one tutor request", async () => {
  const calls = [];
  assert.equal(
    await homework(
      async (...args) => {
        calls.push(args);
        return "Worked solution";
      },
      " 3x = 6 ",
      "I subtracted 3",
    ),
    "Worked solution",
  );
  const [[kind, material, task]] = calls;
  assert.equal(kind, "tutor");
  assert.equal(calls.length, 1);
  assert.match(material, /3x = 6/);
  assert.match(material, /I subtracted 3/);
  assert.match(task, /numbered worked solution/);
  assert.match(task, /checking the answer/);
});

test("practice grading uses the supplied rubric, evidence and targeted rewrites", async () => {
  const essay = "a".repeat(38000) + " my conclusion";
  const rubric = "2 points for a claim; 8 for evidence.";
  const [kind, material, task] = await gradeEssay(
    async (...args) => args,
    essay,
    rubric,
  );
  assert.equal(kind, "tutor");
  assert.ok(material.includes(essay) && material.includes(rubric));
  assert.ok(!material.includes(defaultRubric));
  assert.match(task, /weights/);
  assert.match(task, /quote the original, suggest a rewrite/);
});

test("blank inputs never invoke AI; provider failures propagate", async () => {
  const unused = () => assert.fail("AI must not run");
  assert.throws(() => homework(unused, " ", "steps"), /problem/);
  assert.throws(() => gradeEssay(unused, "", defaultRubric), /essay/);
  assert.throws(() => gradeEssay(unused, "draft", " "), /rubric/);
  assert.throws(() => askVoiceTutor(unused, "\n", "notes", []), /question/);
  await assert.rejects(
    () =>
      gradeEssay(
        async () => {
          throw Error("Provider offline");
        },
        "draft",
        "rubric",
      ),
    /Provider offline/,
  );
});

test("spoken follow-ups include selected material and the most recent turns within the AI context limit", async () => {
  const turns = Array.from({ length: 5 }, (_, i) => ({
    question: "question" + i + "x".repeat(2500),
    answer: "answer" + i + "y".repeat(6000),
  }));
  const [kind, context, instruction] = await askVoiceTutor(
    async (...args) => args,
    "Why?",
    "z".repeat(65000),
    turns,
  );
  assert.equal(kind, "tutor");
  assert.ok(context.length < 60000);
  assert.ok(context.includes("z".repeat(40000)));
  assert.doesNotMatch(context, /question0/);
  assert.match(context, /answer4/);
  assert.match(instruction, /Why\?/);
});

test("read aloud streams long text in bounded chunks and stops when canceled", () => {
  const text = ("First idea. " + "a".repeat(230) + "\nSecond point. ").repeat(
    7,
  );
  const chunks = [...speechChunks(text)];
  assert.ok(chunks.every((c) => c.length <= 180));
  assert.equal(chunks.join("").replace(/\s/g, ""), text.replace(/\s/g, ""));
  let canceled = 0;
  const queued = [],
    done = [];
  const stop = readAloud(
    text,
    { speak: (u) => queued.push(u), cancel: () => canceled++ },
    (text) => ({ text }),
    (e) => done.push(e),
  );
  assert.equal(queued.length, 1);
  queued[0].onend();
  assert.equal(queued.length, 2);
  stop();
  stop();
  assert.equal(canceled, 1);
  assert.equal(queued[1].onend, null);
  assert.deepEqual(done, []);
});

test("speech completion and errors settle playback without canceling unrelated audio", () => {
  for (const error of [false, true]) {
    let utterance, result;
    const stop = readAloud(
      "Short reply.",
      { speak: (u) => (utterance = u), cancel: () => assert.fail() },
      (text) => ({ text }),
      (e) => (result = e || "done"),
    );
    if (error) utterance.onerror();
    else utterance.onend();
    assert.equal(utterance.onend, null);
    assert.match(result, error ? /browser/ : /^done$/);
    stop();
  }
});

test("dictation is optional, supports prefixed browsers and can be aborted without accepting late words", () => {
  let instance;
  class MockMic {
    start() {
      instance = this;
    }
    abort() {
      this.aborted = true;
    }
  }
  assert.equal(recognitionAPI({}), undefined);
  assert.equal(recognitionAPI({ webkitSpeechRecognition: MockMic }), MockMic);
  const words = [],
    finished = [];
  const stop = dictate(
    MockMic,
    "en",
    (text) => words.push(text),
    (e) => finished.push(e),
  );
  assert.equal(instance.continuous, false);
  instance.onresult({ results: [[{ transcript: "  How?  " }]] });
  assert.deepEqual(words, ["How?"]);
  stop();
  assert.equal(instance.aborted, true);
  assert.equal(instance.onresult, null);
  assert.deepEqual(finished, []);
  const stopDenied = dictate(
    MockMic,
    "en",
    () => assert.fail(),
    (e) => finished.push(e),
  );
  instance.onerror({ error: "not-allowed" });
  assert.match(finished[0], /Type your question/);
  stopDenied();
  assert.equal(instance.aborted, undefined);
});
