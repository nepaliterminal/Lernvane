import { createWorker, OEM } from "tesseract.js";

self.onmessage = async ({ data }: MessageEvent<Blob>) => {
  const dir = new URL(
    import.meta.env.BASE_URL + "photo-ocr/",
    self.location.origin,
  ).href;
  const fail = () => self.postMessage({ error: true });
  try {
    const worker = await createWorker("eng", OEM.LSTM_ONLY, {
      corePath: dir,
      langPath: dir,
      workerPath: dir + "worker.min.js",
      workerBlobURL: false,
      errorHandler: fail,
      logger: ({ status, progress }) => {
        if (status === "recognizing text")
          self.postMessage({ percent: Math.round(progress * 100) });
      },
    });
    const {
      data: { text },
    } = await worker.recognize(data);
    await worker.terminate();
    self.postMessage({ text });
  } catch {
    fail();
  }
};
