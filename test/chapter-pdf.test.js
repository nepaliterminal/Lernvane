import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { readPageText } from "../src/max/chapter-scan/pdfText.ts";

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
    await readPageText(mixed, OPS, async (mask) => {
      const viewport = mixed.getViewport({ scale: 2 });
      const { context } = pdf.canvasFactory.create(
        viewport.width,
        viewport.height,
      );
      await mixed.render({ canvasContext: context, viewport }).promise;
      const footerInk = () =>
        context
          .getImageData(0, viewport.height - 100, viewport.width, 100)
          .data.some((v) => v < 128);
      const raster = () =>
        Buffer.from(context.getImageData(0, 200, viewport.width, 1000).data);
      assert.equal(
        footerInk(),
        true,
        "precondition: selectable footer rendered",
      );
      const before = raster();
      assert.ok(before.includes(0), "precondition: raster contains ink");
      mask(context, viewport);
      assert.equal(
        footerInk(),
        false,
        "OCR never sees vector footer pixels, regardless of line wrapping",
      );
      assert.deepEqual(
        raster(),
        before,
        "no pixels in the scanned excerpt were erased",
      );
      return "A body line can repeat a footer.\n\n" + footer;
    }),
    "A body line can repeat a footer.\n\n" + footer + "\n\n" + footer,
    "equal body and footer lines remain distinct",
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
