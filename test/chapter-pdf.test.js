import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createWorker, OEM } from "tesseract.js";
import { fileURLToPath } from "node:url";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { readPageText } from "../src/max/chapter-scan/pdfText.ts";
import { generateOffline } from "../docs/generator.js";

const skipOCR = () => assert.fail("unexpected OCR");

test("a footer on a scanned chapter page does not suppress OCR", async (t) => {
  const data = new Uint8Array(
    await readFile(
      new URL("./fixtures/chapter-text-layers.pdf", import.meta.url),
    ),
  );
  const task = getDocument({
    data,
    isEvalSupported: false,
    standardFontDataUrl: new URL(
      "../node_modules/pdfjs-dist/standard_fonts/",
      import.meta.url,
    ).pathname,
  });
  t.after(() => task.destroy());
  const pdf = await task.promise;
  const mixed = await pdf.getPage(1);
  const footer = "Chapter 4 | Page 1";
  assert.equal(
    (await mixed.getTextContent()).items
      .map((i) => i.str)
      .join("")
      .trim(),
    footer,
  );
  assert.equal(
    await readPageText(mixed, OPS, async () => "Scanned chapter.\n\n" + footer),
    "Scanned chapter.\n\n" + footer,
    "a clearly recognized footer needs no extra copy",
  );
  assert.equal(
    await readPageText(
      mixed,
      OPS,
      async () => footer + "\n\nThis repeated line belongs to the study image.",
    ),
    footer + "\n\nThis repeated line belongs to the study image.\n\n" + footer,
    "a body line matching marginal text is never removed",
  );

  const overlap = await pdf.getPage(7);
  const definitions = await readPageText(
    mixed,
    OPS,
    async () =>
      "Mitosis: Produces two cells\nMeiosis: Produces four\ndaughter cells\n" +
      footer,
  );
  assert.deepEqual(
    generateOffline(definitions, 2).flashcards.map((c) => c.back),
    ["Produces two cells", "Produces four daughter cells"],
    "wrapped definitions reflow, but an OCR footer never extends the answer",
  );
  assert.ok(definitions.endsWith(footer));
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
  const notes = await readPageText(overlap, OPS, async () => {
    const viewport = overlap.getViewport({ scale: 2400 / 792 });
    const { canvas, context } = pdf.canvasFactory.create(
      Math.ceil(viewport.width),
      Math.ceil(viewport.height),
    );
    await overlap.render({ canvasContext: context, viewport }).promise;
    return (await worker.recognize(canvas.toBuffer("image/png"))).data.text;
  });
  assert.match(
    notes,
    /Chloroplasts use sunlight to make sugars/i,
    "study words underneath the selectable margin survive real OCR",
  );
  assert.match(notes, /plant releases oxygen/i);
  assert.match(
    notes,
    /Department of plant sciences/,
    "the overlapping invisible selectable footer is retained",
  );

  const vector = await pdf.getPage(2);
  t.mock.method(vector, "getOperatorList", () =>
    assert.fail("ordinary selectable text must skip image inspection"),
  );
  assert.equal(
    await readPageText(vector, OPS, skipOCR),
    "Chloroplasts use sunlight to make sugars.",
  );
  assert.equal(
    await readPageText(await pdf.getPage(3), OPS, skipOCR),
    footer,
    "sparse vector-only pages don't need OCR",
  );
  assert.equal(
    await readPageText(await pdf.getPage(4), OPS, async () => "Scanning only"),
    "Scanning only",
    "image-only pages still use OCR",
  );
  assert.equal(
    await readPageText(await pdf.getPage(5), OPS, async () => ""),
    "Exact marginal text",
    "a logo must not replace selectable marginal text with OCR",
  );
  assert.equal(
    await readPageText(
      await pdf.getPage(5),
      OPS,
      async () => "Small scanned excerpt",
    ),
    "Small scanned excerpt\n\nExact marginal text",
    "even small images can contain study text",
  );
  const short = await pdf.getPage(6);
  t.mock.method(short, "getOperatorList", () =>
    assert.fail("short body text should use the fast path"),
  );
  assert.equal(await readPageText(short, OPS, skipOCR), "Exact short body");
});
