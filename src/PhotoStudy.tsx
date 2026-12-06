import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import type { Worker as OcrWorker } from "tesseract.js";
import { photoError, photoLimit, preparePage, unwrapPage } from "./photo";

export default function PhotoStudy({
  generate,
  provider,
}: {
  generate: (text: string) => Promise<unknown>;
  provider: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) return;
    const controller = new AbortController();
    let worker: OcrWorker | undefined;
    function fail(message: string) {
      if (controller.signal.aborted) return;
      setError(message);
      setFile(null);
    }
    const timer = setTimeout(
      () =>
        fail("Scanning took too long. Crop to one clear page and try again."),
      120000,
    );
    (async () => {
      const image = await preparePage(file, controller.signal);
      if (controller.signal.aborted) return;
      const { createWorker, OEM } = await import("tesseract.js");
      if (controller.signal.aborted) return;
      const dir = import.meta.env.BASE_URL + "photo-ocr/";
      worker = await createWorker("eng", OEM.LSTM_ONLY, {
        corePath: dir,
        langPath: dir,
        workerPath: dir + "worker.min.js",
        workerBlobURL: false,
        errorHandler: () =>
          fail(
            "Could not read the page. Check your connection and try a clearer photo.",
          ),
        logger: ({ status, progress }) => {
          if (!controller.signal.aborted && status === "recognizing text")
            setStatus("Reading page: " + Math.round(progress * 100) + "%");
        },
      });
      if (controller.signal.aborted) {
        await worker.terminate();
        return;
      }
      const { data } = await worker.recognize(
        image,
        {},
        { text: true, blocks: true },
      );
      if (controller.signal.aborted) return;
      const paragraphs = data.blocks?.flatMap((block) =>
        block.paragraphs.map((p) => p.text),
      );
      const result = paragraphs?.length
        ? paragraphs.map(unwrapPage).join("\n\n").trim()
        : unwrapPage(data.text);
      if (!result)
        return fail(
          "No printed English text found. Retake the photo in brighter light.",
        );
      if (result.length > photoLimit)
        return fail(
          "Too much text for one set. Crop to one section and scan again.",
        );
      setText(result);
      setFile(null);
    })().catch(() =>
      fail("Could not open this photo. Try a smaller JPEG or PNG."),
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [file]);

  function pick(input: HTMLInputElement) {
    const next = input.files?.[0];
    input.value = "";
    if (!next) return;
    const message = photoError(next);
    setError(message);
    if (message) return;
    setStatus("Preparing scanner…");
    setFile(next);
  }

  return (
    <div className="photo-study">
      <button
        aria-expanded={open}
        disabled={saving}
        onClick={() => {
          setOpen(!open);
          setFile(null);
          setText(null);
          setError("");
        }}
      >
        <Camera size={16} aria-hidden="true" /> Scan a page{" "}
        <span className="tiny-caps">Pro</span>
      </button>
      {open && (
        <section aria-label="Photo study set">
          <h3>Turn a page into practice</h3>
          <p>
            Photograph one worksheet or textbook page with clear, printed
            English text. Your photo stays on this device.
          </p>
          <div className="row">
            <button
              disabled={!!file || saving}
              onClick={() => camera.current?.click()}
            >
              Take photo
            </button>
            <button
              disabled={!!file || saving}
              onClick={() => library.current?.click()}
            >
              Choose photo
            </button>
            {file && <button onClick={() => setFile(null)}>Cancel scan</button>}
          </div>
          <input
            hidden
            type="file"
            ref={camera}
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={(e) => pick(e.currentTarget)}
          />
          <input
            hidden
            type="file"
            ref={library}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => pick(e.currentTarget)}
          />
          {file && <p role="status">{status}</p>}
          {error && <p role="alert">{error}</p>}
          {text !== null && !file && (
            <>
              <label className="field">
                Review the scanned text
                <textarea
                  value={text}
                  rows={6}
                  maxLength={photoLimit}
                  disabled={saving}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <p className="small muted">
                {provider
                  ? "Creating a set sends only the reviewed text to " +
                    provider +
                    ". Remove any personal details first."
                  : "Local generation keeps the text on this device. For a quiz, include at least two distinct definitions."}
              </p>
              <button
                className="primary"
                disabled={!text.trim() || saving}
                onClick={async () => {
                  setSaving(true);
                  setError("");
                  try {
                    await generate(text.trim());
                  } catch (e) {
                    setError(
                      e instanceof Error
                        ? e.message
                        : "Could not create the set. Try again.",
                    );
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                {saving ? "Creating…" : "Create flashcards and quiz"}
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
