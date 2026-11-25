import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  combineScanText,
  readPageText,
} from "../src/max/chapter-scan/pdfText.ts";

const skipOCR = () => assert.fail("unexpected OCR");

test("mixed-page OCR retains distinct headings and doesn't repeat partially read margins", () => {
  assert.equal(
    combineScanText("RNA", "Cells produce mRNA.", ""),
    "RNA\n\nCells produce mRNA.",
  );
  assert.equal(
    combineScanText(
      "Chapter 2\nRNA",
      "RNA\n\nCells produce mRNA.\n\nPage 7",
      "Biology\nPage 7",
    ),
    "Chapter 2 RNA\n\nCells produce mRNA.\n\nBiology Page 7",
  );
});

test("a footer on a scanned chapter page does not suppress OCR", async (t) => {
  const data = new Uint8Array(
    await readFile(
      new URL("./fixtures/chapter-text-layers.pdf", import.meta.url),
    ),
  );
  const task = getDocument({ data, isEvalSupported: false });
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
    await readPageText(mixed, OPS, async () => "Scanned chapter\n" + footer),
    "Scanned chapter\n\n" + footer,
    "OCR the raster body, not just the footer",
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
