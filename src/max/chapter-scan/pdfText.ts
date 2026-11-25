import type { PDFPageProxy, OPS } from "pdfjs-dist";
import { unwrapPage } from "../../photo.ts";

export async function selectablePageText(page: PDFPageProxy, ops: typeof OPS) {
  const { items } = await page.getTextContent();
  const viewport = page.getViewport({ scale: 1 });
  let bodyChars = 0;
  let text = "";
  for (const item of items) {
    if (!("str" in item)) continue;
    text += item.str + (item.hasEOL ? "\n" : " ");
    const [, y] = viewport.convertToViewportPoint(
      item.transform[4],
      item.transform[5],
    );
    if (y > viewport.height * 0.15 && y < viewport.height * 0.85)
      bodyChars += item.str.trim().length;
  }
  if (!text.trim()) return null;
  // Running headers, page numbers and watermarks don't establish a text layer
  // for the page body. Inspect image operators only for sparse text layers.
  if (bodyChars < 32) {
    const images = new Set([
      ops.paintImageXObject,
      ops.paintInlineImageXObject,
      ops.paintImageMaskXObject,
      ops.paintImageXObjectRepeat,
      ops.paintInlineImageXObjectGroup,
      ops.paintImageMaskXObjectGroup,
      ops.paintImageMaskXObjectRepeat,
    ]);
    const { fnArray } = await page.getOperatorList();
    if (fnArray.some((op) => images.has(op))) return null;
  }
  return unwrapPage(text);
}
