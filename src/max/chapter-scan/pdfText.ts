import type { PDFPageProxy, OPS } from "pdfjs-dist";
import { unwrapPage } from "../../photo.ts";

const areaScale = (m: number[]) => Math.abs(m[0] * m[3] - m[1] * m[2]);

async function hasScan(page: PDFPageProxy, ops: typeof OPS) {
  const [left, bottom, right, top] = page.view;
  // Images paint a unit square under the current transform. Measure drawn
  // area, not pixel resolution: a high-DPI logo can still be tiny on paper.
  const minimum = (right - left) * (top - bottom) * 0.05;
  const { fnArray, argsArray } = await page.getOperatorList();
  const stack: number[] = [];
  let scale = 1,
    coverage = 0;
  for (let i = 0; i < fnArray.length; i++) {
    const op = fnArray[i],
      args = argsArray[i];
    if (op === ops.save || op === ops.paintFormXObjectBegin) {
      stack.push(scale);
      if (op === ops.paintFormXObjectBegin && args[0])
        scale *= areaScale(args[0]);
    } else if (op === ops.restore || op === ops.paintFormXObjectEnd) {
      scale = stack.pop() ?? 1;
    } else if (op === ops.transform) {
      scale *= areaScale(args);
    } else if (
      op === ops.paintImageXObject ||
      op === ops.paintInlineImageXObject ||
      op === ops.paintImageMaskXObject
    ) {
      coverage += scale;
    } else if (op === ops.paintImageXObjectRepeat) {
      coverage += scale * Math.abs(args[1] * args[2]) * (args[3].length / 2);
    } else if (op === ops.paintImageMaskXObjectRepeat) {
      coverage += scale * areaScale(args.slice(1, 5)) * (args[5].length / 2);
    } else if (
      op === ops.paintInlineImageXObjectGroup ||
      op === ops.paintImageMaskXObjectGroup
    ) {
      for (const image of args[op === ops.paintInlineImageXObjectGroup ? 1 : 0])
        coverage += scale * areaScale(image.transform);
    }
    if (coverage >= minimum) return true;
  }
  return false;
}

export async function selectablePageText(page: PDFPageProxy, ops: typeof OPS) {
  const { items } = await page.getTextContent();
  const viewport = page.getViewport({ scale: 1 });
  let hasBodyText = false;
  let text = "";
  for (const item of items) {
    if (!("str" in item)) continue;
    text += item.str + (item.hasEOL ? "\n" : " ");
    const [, y] = viewport.convertToViewportPoint(
      item.transform[4],
      item.transform[5],
    );
    if (
      item.str.trim() &&
      y > viewport.height * 0.15 &&
      y < viewport.height * 0.85
    )
      hasBodyText = true;
  }
  if (!text.trim()) return null;
  if (!hasBodyText && (await hasScan(page, ops))) return null;
  return unwrapPage(text);
}
