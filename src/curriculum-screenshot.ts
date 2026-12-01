import type { Worker } from "tesseract.js";
import { photoError, preparePage } from "./photo";

// Keep OCR local, lazy-loaded, and separate from the coach's AI allowance.
export async function readCurriculumScreenshot(
  file: File,
  signal: AbortSignal,
  progress: (message: string) => void,
  noun = "screenshot",
) {
  const invalid = photoError(file);
  if (invalid) throw Error(invalid);
  signal.throwIfAborted();
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(
    () =>
      controller.abort(
        Error(
          `Reading took too long. Crop to one clear ${noun} and try again.`,
        ),
      ),
    120000,
  );
  let worker: Worker | undefined;
  const stopped = new Promise<never>((_, reject) => {
    controller.signal.addEventListener(
      "abort",
      () => reject(controller.signal.reason),
      { once: true },
    );
  });
  const read = async () => {
    try {
      const image = await preparePage(file, controller.signal);
      controller.signal.throwIfAborted();
      const { createWorker, OEM } = await import("tesseract.js");
      controller.signal.throwIfAborted();
      const dir = import.meta.env.BASE_URL + "photo-ocr/";
      worker = await createWorker("eng", OEM.LSTM_ONLY, {
        workerPath: dir + "worker.min.js",
        corePath: dir,
        langPath: dir,
        workerBlobURL: false,
        errorHandler: () =>
          controller.abort(
            Error(`Could not read this ${noun}. Try a clearer PNG or JPEG.`),
          ),
        logger: ({ status, progress: amount }) => {
          if (!controller.signal.aborted && status === "recognizing text")
            progress(`Reading ${noun}: ${Math.round(amount * 100)}%`);
        },
      });
      controller.signal.throwIfAborted();
      // Preserve line breaks: they distinguish course labels and pacing rows.
      const { data } = await worker.recognize(image);
      controller.signal.throwIfAborted();
      const text = data.text.trim();
      if (!text)
        throw Error(
          `No printed English text found. Try a clearer ${noun} or paste the text instead.`,
        );
      if (text.length > 40000)
        throw Error(
          "Too much text. Crop to a smaller section (up to 40,000 characters).",
        );
      return text;
    } finally {
      const active = worker;
      worker = undefined;
      if (active) void active.terminate().catch(() => {});
    }
  };
  try {
    return await Promise.race([read(), stopped]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
    controller.abort();
    const active = worker;
    worker = undefined;
    if (active) void active.terminate().catch(() => {});
  }
}
