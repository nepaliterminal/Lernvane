import type { PDFPageProxy, OPS } from "pdfjs-dist";
import { unwrapPage } from "../../photo.ts";

function withoutMargin(lines: string[], margin: string[]) {
  const flat = (s: string) => s.trim().replace(/\s+/g, " ");
  let start = 0;
  for (const line of margin) {
    while (start < lines.length && !lines[start].trim()) start++;
    if (start < lines.length && flat(line) === flat(lines[start])) start++;
  }
  return lines.slice(start);
}

export function combineScanText(
  header: string,
  scanned: string,
  footer: string,
) {
  // Match complete lines only at their own edge; body words aren't evidence
  // that OCR read a heading. Reinsert the exact margins in original order.
  const rest = withoutMargin(
    scanned.trim().split(/\r?\n/),
    header.split(/\r?\n/),
  );
  const middle = withoutMargin(rest.reverse(), footer.split(/\r?\n/).reverse())
    .reverse()
    .join("\n");
  return [header, middle, footer].map(unwrapPage).filter(Boolean).join("\n\n");
}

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

  // A small image may be a logo or a study excerpt. Read it rather than
  // guessing by size; keep the exact marginal text if OCR misses it.
  const scanned = (await ocr()).trim();
  if (!scanned) return unwrapPage(text);
  return combineScanText(header, scanned, footer);
}
