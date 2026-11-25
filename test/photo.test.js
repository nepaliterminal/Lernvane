import assert from "node:assert/strict";
import test from "node:test";
import { photoError, fitPage, unwrapPage } from "../src/photo.ts";
import { generateOffline } from "../docs/generator.js";

test("wrapped worksheet definitions remain distinct in local questions", () => {
  const page =
    "Mitosis: Cell division that produces\ntwo daughter cells.\nMeiosis: Cell division that produces\nfour daughter cells.";
  const set = generateOffline(unwrapPage(page), 8);
  assert.deepEqual(
    set.flashcards.map((c) => c.back),
    [
      "Cell division that produces two daughter cells.",
      "Cell division that produces four daughter cells.",
    ],
  );
  assert.equal(new Set(set.quiz.map((q) => q.question)).size, 2);
  assert.equal(
    unwrapPage("Section\n\n1. Item one\n2. Item two"),
    "Section\n\n1. Item one\n2. Item two",
  );
});

test("independent worksheet prompts are not added to definition answers", () => {
  const page =
    "Mitosis: Produces two cells\nCompare mitosis and meiosis\nMeiosis: Produces four cells";
  assert.equal(unwrapPage(page), page);
  const set = generateOffline(unwrapPage(page), 8);
  assert.equal(set.flashcards[0].back, "Produces two cells");
  assert.equal(set.quiz.length, 2);
});

test("definition continuations can start with digits or proper nouns", () => {
  assert.equal(
    unwrapPage("Year: In this calendar there are\n365 days"),
    "Year: In this calendar there are 365 days",
  );
  assert.equal(
    unwrapPage("Location: This city lies in\nNorth America"),
    "Location: This city lies in North America",
  );
});

test("ordinary textbook prose stays intact inside a paragraph", () => {
  assert.equal(
    unwrapPage("The roots absorb\nwater from the soil.\n\nA second paragraph."),
    "The roots absorb water from the soil.\n\nA second paragraph.",
  );
});

test("scan accepts bounded JPEG, PNG and WebP photos only", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"])
    assert.equal(photoError({ type, size: 10 * 1024 * 1024 }), "");
  for (const type of ["image/heic", "image/svg+xml", "application/pdf", ""])
    assert.ok(photoError({ type, size: 1 }));
  for (const size of [0, 10 * 1024 * 1024 + 1])
    assert.ok(photoError({ type: "image/png", size }));
});

test("photo resizing preserves proportions and does not upscale", () => {
  assert.deepEqual(fitPage(4032, 3024), [2400, 1800]);
  assert.deepEqual(fitPage(3024, 4032), [1800, 2400]);
  assert.deepEqual(fitPage(250, 310), [250, 310]);
});
