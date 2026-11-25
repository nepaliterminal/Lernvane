import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { photoError, photoLimit, preparePage, unwrapPage } from "./photo";

export default function PhotoStudy({
  generate,
  provider,
}: {
  generate: (text: string) => Promise<void>;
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
    let worker: Worker | undefined;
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
      worker = new Worker(new URL("./photoOcr.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onerror = () =>
        fail(
          "Could not load the scanner. Check your connection and try again.",
        );
      worker.onmessage = ({ data }) => {
        if (controller.signal.aborted) return;
        if (data.error)
          return fail(
            "The scanner could not read this page. Try a brighter, closer photo.",
          );
        if (typeof data.percent === "number") {
          setStatus("Reading page: " + data.percent + "%");
          return;
        }
        const result = unwrapPage(data.text);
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
      };
      worker.postMessage(image);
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
