import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";

// Serve the OCR engine and English model locally. Only scanners download them.
const require = createRequire(import.meta.url);
const dir = new URL("../public/photo-ocr/", import.meta.url);
await mkdir(dir, { recursive: true });
for (const file of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) {
  await copyFile(require.resolve(file), new URL(file.split("/").pop(), dir));
}
