import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { selectablePageText } from "../src/max/chapter-scan/pdfText.ts";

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
    await selectablePageText(mixed, OPS),
    null,
    "OCR the raster body, not just the footer",
  );

  const vector = await pdf.getPage(2);
  t.mock.method(vector, "getOperatorList", () =>
    assert.fail("ordinary selectable text must skip image inspection"),
  );
  assert.equal(
    await selectablePageText(vector, OPS),
    "Chloroplasts use sunlight to make sugars.",
  );
  assert.equal(
    await selectablePageText(await pdf.getPage(3), OPS),
    footer,
    "sparse vector-only pages don't need OCR",
  );
  assert.equal(
    await selectablePageText(await pdf.getPage(4), OPS),
    null,
    "image-only pages still use OCR",
  );
  assert.equal(
    await selectablePageText(await pdf.getPage(5), OPS),
    "Exact marginal text",
    "a logo must not replace selectable marginal text with OCR",
  );
  const short = await pdf.getPage(6);
  t.mock.method(short, "getOperatorList", () =>
    assert.fail("short body text should use the fast path"),
  );
  assert.equal(await selectablePageText(short, OPS), "Exact short body");
});
