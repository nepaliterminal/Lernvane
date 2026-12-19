import type { PacketLine } from "./packetStars.ts";
import type { PDFPageProxy, OPS } from "pdfjs-dist";
import { unwrapPage } from "../../photo.ts";

export async function readPageText(
  page: PDFPageProxy,
  ops: typeof OPS,
  ocr: () => Promise<string>,
  packet?: (lines: PacketLine[]) => Promise<string>,
) {
  const { items } = await page.getTextContent();
  const viewport = page.getViewport({ scale: 1 });
  let text = "",
    header = "",
    footer = "",
    body = false;
  // Keep worksheet rows separate and retain locations for margin notes.
  const lines: PacketLine[] = [];
  for (const item of items) {
    if (!("str" in item)) continue;
    const run = item.str + (item.hasEOL ? "\n" : " ");
    text += run;
    const [x, y] = viewport.convertToViewportPoint(
      item.transform[4],
      item.transform[5],
    );
    if (packet && item.str.trim()) {
      const h = item.height || 10;
      const last = lines.at(-1);
      if (
        last &&
        Math.abs(last.bbox.y1 - y) < h * 0.45 &&
        x >= last.bbox.x0 &&
        x - last.bbox.x1 < 5 * h
      ) {
        last.text += (x - last.bbox.x1 > h * 0.12 ? " " : "") + item.str;
        last.bbox.x1 = Math.max(last.bbox.x1, x + item.width);
      } else {
        lines.push({
          text: item.str,
          bbox: { x0: x, y0: y - h, x1: x + item.width, y1: y },
        });
      }
    }
    if (y <= viewport.height * 0.15) header += run;
    else if (y >= viewport.height * 0.85) footer += run;
    else if (item.str.trim()) body = true;
  }
  const format = packet ? (s: string) => s.trim() : unwrapPage;
  const selectable = () => (packet ? packet(lines) : unwrapPage(text));
  if (!text.trim()) return format(await ocr());
  if (body) return selectable();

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
  if (!fnArray.some((op) => images.has(op))) return selectable();

  // Never mask pixels or remove words from OCR. Only omit our extra copy of a
  // margin when OCR reproduced it as complete lines at the corresponding edge.
  let scanned = (await ocr()).trim().replace(/\r\n/g, "\n");
  const head = header.trim(),
    foot = footer.trim();
  const hasHead =
    !!head && (scanned === head || scanned.startsWith(head + "\n"));
  const hasFoot = !!foot && (scanned === foot || scanned.endsWith("\n" + foot));
  // An exact OCR margin is still a separate paragraph, not a continuation
  // of the last definition in the chapter.
  if (hasFoot && scanned !== foot)
    scanned = scanned.slice(0, -foot.length).trimEnd() + "\n\n" + foot;
  if (hasHead && scanned !== head)
    scanned = head + "\n\n" + scanned.slice(head.length).trimStart();
  return [hasHead ? "" : head, scanned, hasFoot ? "" : foot]
    .map(format)
    .filter(Boolean)
    .join("\n\n");
}
