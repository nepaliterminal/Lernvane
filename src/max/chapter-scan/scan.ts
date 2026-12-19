import type { Worker } from "tesseract.js";
import { markPacketLines, type PacketLine } from "./packetStars";
import { pageCanvas, preparePage, unwrapPage } from "../../photo";
import { chapterError, collectPages, isPdf } from "./limits";
import { readPageText } from "./pdfText";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

export async function scanChapter(
  files: File[],
  signal: AbortSignal,
  progress: (text: string) => void,
  characters?: number,
  options?: { packet: true; skipped: (page: number) => void },
) {
  const error = chapterError(files);
  if (error) throw Error(error);
  signal.throwIfAborted();
  let worker: Worker | undefined;
  let pdf: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
  const dispose = () => {
    if (worker) void worker.terminate().catch(() => {});
    if (pdf) void pdf.destroy().catch(() => {});
    worker = undefined;
    pdf = undefined;
  };
  signal.addEventListener("abort", dispose, { once: true });
  try {
    function mark(lines: PacketLine[], canvas: HTMLCanvasElement) {
      signal.throwIfAborted();
      const ctx = canvas.getContext("2d");
      if (!ctx) return lines.map((l) => l.text).join("\n");
      return markPacketLines(
        lines,
        ctx.getImageData(0, 0, canvas.width, canvas.height),
      );
    }
    async function recognize(image: Blob | HTMLCanvasElement) {
      signal.throwIfAborted();
      if (!worker) {
        const { createWorker, OEM } = await import("tesseract.js");
        signal.throwIfAborted();
        const dir = import.meta.env.BASE_URL + "photo-ocr/";
        worker = await createWorker("eng", OEM.LSTM_ONLY, {
          workerPath: dir + "worker.min.js",
          corePath: dir,
          langPath: dir,
          workerBlobURL: false,
          errorHandler() {},
        });
        signal.throwIfAborted();
      }
      const { data } = await worker.recognize(
        image,
        {},
        { text: true, blocks: true },
      );
      if (options?.packet && image instanceof HTMLCanvasElement) {
        const lines = data.blocks?.flatMap((b) =>
          b.paragraphs.flatMap((p) => p.lines),
        );
        return lines?.length ? mark(lines, image) : data.text;
      }
      return (
        data.blocks
          ?.flatMap((b) => b.paragraphs.map((p) => p.text.trim()))
          .join("\n\n") || data.text
      );
    }
    if (!isPdf(files[0])) {
      return await collectPages(
        files.length,
        async (n) => {
          progress("Scanning page " + n + " of " + files.length + "…");
          if (options?.packet)
            return recognize(await pageCanvas(files[n - 1], signal));
          return unwrapPage(
            await recognize(await preparePage(files[n - 1], signal)),
          );
        },
        signal,
        characters,
        options?.skipped,
      );
    }

    const pdfjs = await import("pdfjs-dist");
    const data = await files[0].arrayBuffer();
    signal.throwIfAborted();
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    pdf = pdfjs.getDocument({ data, isEvalSupported: false });
    const doc = await pdf.promise;
    return await collectPages(
      doc.numPages,
      async (n) => {
        progress("Reading PDF page " + n + " of " + doc.numPages + "…");
        const page = await doc.getPage(n);
        try {
          const render = async () => {
            signal.throwIfAborted();
            progress("Scanning PDF page " + n + " of " + doc.numPages + "…");
            const size = page.getViewport({ scale: 1 });
            const viewport = page.getViewport({
              scale: 2400 / Math.max(size.width, size.height),
            });
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.ceil(viewport.width));
            canvas.height = Math.max(1, Math.ceil(viewport.height));
            const canvasContext = canvas.getContext("2d");
            if (!canvasContext)
              throw Error("This browser cannot read scanned PDFs.");
            await page.render({ canvasContext, viewport }).promise;
            return { canvas, scale: viewport.scale };
          };
          return await readPageText(
            page,
            pdfjs.OPS,
            async () => recognize((await render()).canvas),
            options?.packet
              ? async (lines) => {
                  try {
                    const { canvas, scale } = await render();
                    return mark(
                      lines.map(({ text, bbox: { x0, y0, x1, y1 } }) => ({
                        text,
                        bbox: {
                          x0: x0 * scale,
                          x1: x1 * scale,
                          y0: y0 * scale,
                          y1: y1 * scale,
                        },
                      })),
                      canvas,
                    );
                  } catch {
                    signal.throwIfAborted();
                    // A missing PDF font or a rendering failure needn't lose usable text.
                    return lines.map((line) => line.text).join("\n");
                  }
                }
              : undefined,
          );
        } finally {
          page.cleanup();
        }
      },
      signal,
      characters,
      options?.skipped,
    );
  } finally {
    signal.removeEventListener("abort", dispose);
    dispose();
  }
}
