import type { PDFPageProxy, OPS } from "pdfjs-dist";
import { unwrapPage } from "../../photo.ts";

export async function readPageText(
  page: PDFPageProxy,
  ops: typeof OPS,
  ocr: () => Promise<string>,
) {
  const { items } = await page.getTextContent();
  const viewport = page.getViewport({ scale: 1 });
  let text = "",
    header = "",
    footer = "",
    body = false;
  for (const item of items) {
    if (!("str" in item)) continue;
    const run = item.str + (item.hasEOL ? "\n" : " ");
    text += run;
    const [, y] = viewport.convertToViewportPoint(
      item.transform[4],
      item.transform[5],
    );
    if (y <= viewport.height * 0.15) header += run;
    else if (y >= viewport.height * 0.85) footer += run;
    else if (item.str.trim()) body = true;
  }
  if (!text.trim()) return unwrapPage(await ocr());
  if (body) return unwrapPage(text);

  const { fnArray } = await page.getOperatorList();
  const images = new Set([
    ops.paintImageXObject,
    ops.paintInlineImageXObject,
    ops.paintImageMaskXObject,
    ops.paintImageXObjectRepeat,
    ops.paintInlineImageXObjectGroup,
    ops.paintImageMaskXObjectGroup,
    ops.paintImageMaskXObjectRepeat,
  ]);
  if (!fnArray.some((op) => images.has(op))) return unwrapPage(text);

  // Never mask pixels or remove words from OCR. Only omit our extra copy of a
  // margin when OCR reproduced it as complete lines at the corresponding edge.
  const scanned = (await ocr()).trim();
  const lines = (s: string) =>
    s
      .trim()
      .split(/\r?\n/)
      .map((line) => line.trim().replace(/\s+/g, " "))
      .filter(Boolean)
      .join("\n");
  const original = "\n" + lines(scanned) + "\n";
  const head = lines(header),
    foot = lines(footer);
  return [
    head && !original.startsWith("\n" + head + "\n") ? header : "",
    scanned,
    foot && !original.endsWith("\n" + foot + "\n") ? footer : "",
  ]
    .map(unwrapPage)
    .filter(Boolean)
    .join("\n\n");
}
