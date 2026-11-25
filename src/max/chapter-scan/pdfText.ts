import type { PDFPageProxy, OPS, PageViewport } from "pdfjs-dist";
import { unwrapPage } from "../../photo.ts";

type Mask = (ctx: CanvasRenderingContext2D, viewport: PageViewport) => void;
type Matrix = [number, number, number, number, number, number];

export async function readPageText(
  page: PDFPageProxy,
  ops: typeof OPS,
  ocr: (mask?: Mask) => Promise<string>,
) {
  const { items, styles } = await page.getTextContent();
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

  // Mask just the printed runs we already have (not the whole margin) on
  // the OCR canvas. Identical words elsewhere in the image remain intact.
  const scanned = await ocr((ctx, renderViewport) => {
    ctx.save();
    ctx.setTransform(...(renderViewport.transform as Matrix));
    ctx.fillStyle = "white";
    for (const item of items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const [a, b, c, d] = item.transform;
      const style = styles[item.fontName];
      const vertical = style?.vertical;
      const scale = vertical ? Math.hypot(c, d) : Math.hypot(a, b);
      if (!scale) continue;
      const advance = (vertical ? item.height : item.width) / scale;
      const top = Number.isFinite(style?.ascent) ? style.ascent : 1;
      const bottom = Number.isFinite(style?.descent) ? style.descent : -0.25;
      ctx.save();
      ctx.transform(...(item.transform as Matrix));
      if (vertical) ctx.rotate(-Math.PI / 2);
      ctx.fillRect(-0.05, bottom - 0.05, advance + 0.1, top - bottom + 0.1);
      ctx.restore();
    }
    ctx.restore();
  });
  return [header, scanned, footer].map(unwrapPage).filter(Boolean).join("\n\n");
}
