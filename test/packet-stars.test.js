import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { createWorker, OEM } from "tesseract.js";
import { fileURLToPath } from "node:url";
import { markPacketLines } from "../src/max/chapter-scan/packetStars.ts";
import {
  packetQuestions,
  togglePacketStar,
  starredQuestions,
} from "../src/packetQuestions.ts";
import {
  packetCoachContext,
  suggestPacketTopics,
} from "../src/reviewPacket.ts";
import { collectPages } from "../src/max/chapter-scan/limits.ts";
import { initialState } from "../src/model.ts";
import { lazyPlan } from "../src/lazyMode.ts";
import { tutoringPrompt } from "../server/ai-prompts.js";

test("printed worksheet with a pen star, a circle and a check goes through actual OCR", async (t) => {
  const canvas = createCanvas(1450, 720);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 1450, 720);
  ctx.fillStyle = "black";
  // Headless Linux may not provide a usable default sans-serif font.
  const font = fileURLToPath(new URL(
    "../node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf",
    import.meta.url,
  ));
  assert.ok(GlobalFonts.registerFromPath(font, "Worksheet"));
  ctx.font = "38px Worksheet";
  [
    "1. What is a cell?",
    "2. Explain photosynthesis.",
    "3. Describe the nucleus.",
  ].forEach((text, i) => ctx.fillText(text, 165, 160 + 160 * i));
  ctx.strokeStyle = "#1f358c";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(95, 145, 25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(93, 271);
  ctx.lineTo(115, 331);
  ctx.lineTo(62, 294);
  ctx.lineTo(124, 292);
  ctx.lineTo(75, 331);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(61, 454);
  ctx.lineTo(82, 477);
  ctx.lineTo(123, 438);
  ctx.stroke();
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    langPath: fileURLToPath(
      new URL(
        "../node_modules/@tesseract.js-data/eng/4.0.0_best_int",
        import.meta.url,
      ),
    ),
    cacheMethod: "none",
  });
  t.after(() => worker.terminate());
  const { data } = await worker.recognize(
    canvas.toBuffer("image/png"),
    {},
    { text: true, blocks: true },
  );
  const lines = data.blocks.flatMap((b) =>
    b.paragraphs.flatMap((p) => p.lines),
  );
  const result = markPacketLines(lines, ctx.getImageData(0, 0, 1450, 720));
  assert.equal(starredQuestions(result).length, 1, result);
  assert.match(starredQuestions(result)[0], /photosynthesis/i);
  assert.doesNotMatch(starredQuestions(result)[0], /nucleus/i);
});

test("correctable stars, choices, plain bullets and arithmetic", () => {
  const text =
    "1. Calculate 3 * 2\n2) ⭐ Identify the fraction\nA. 1/2\nB. 2/3\n3. Solve x + 2 = 5 ☆\n* review";
  assert.deepEqual(starredQuestions(text), [
    "2)  Identify the fraction\nA. 1/2\nB. 2/3",
    "3. Solve x + 2 = 5",
  ]);
  assert.equal(packetQuestions(text).length, 4);
  const edited = togglePacketStar(togglePacketStar(text, 1), 0);
  assert.deepEqual(starredQuestions(edited), [
    "1. Calculate 3 * 2",
    "3. Solve x + 2 = 5",
  ]);
  assert.deepEqual(starredQuestions("★\n12. Explain gravity"), [
    "12. Explain gravity",
  ]);
  assert.deepEqual(suggestPacketTopics(edited).slice(0, 2), [
    "Calculate 3 * 2",
    "Solve x + 2 = 5",
  ]);
});

test("late stars reach the coach even when the text is excerpted, and drive tomorrow's plan", () => {
  const packet = {
    id: "p",
    subject: "s",
    title: "Exam",
    testDate: "2026-12-15",
    text: "1. First\n" + "\n".repeat(14000) + "★ 24. Why is ice less dense?",
    topics: ["First"],
  };
  const context = packetCoachContext(packet, "Science");
  const data = JSON.parse(context).studentProvidedReviewPacket;
  assert.ok(context.length <= 23000 && data.excerpt);
  assert.deepEqual(data.starredQuestions, ["24. Why is ice less dense?"]);
  assert.match(
    tutoringPrompt("curriculum-coach", context, "Help me"),
    /start with starredQuestions/,
  );
  const plan = lazyPlan(
    {
      ...initialState(),
      subjects: [{ id: "s", name: "Science", exam: "" }],
      reviewPackets: [packet],
    },
    "2026-12-14",
  );
  assert.equal(plan.topics[0].title, "Why is ice less dense?");
  assert.equal(plan.steps[0].question, data.starredQuestions[0]);
  assert.equal(
    plan.steps.reduce((sum, s) => sum + s.minutes, 0),
    10,
  );
});

test("a blank page reports its number without losing good pages", async () => {
  const skipped = [];
  const result = await collectPages(
    3,
    async (n) => (n === 2 ? "" : "page " + n),
    new AbortController().signal,
    200,
    (n) => skipped.push(n),
  );
  assert.equal(result, "page 1\n\npage 3");
  assert.deepEqual(skipped, [2]);
});
