import { useEffect, useRef, useState } from "react";
import type { MaxToolProps } from "../../maxTools";
import { CaptureReview } from "../capture/Review";
import { chapterError } from "./limits";

export const title = "Scan a chapter";
export default function ChapterScan(props: MaxToolProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [body, setBody] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  function cancel() {
    active.current?.abort();
    active.current = null;
    setStatus("");
  }
  async function scan() {
    if (active.current) return;
    const ctl = new AbortController();
    active.current = ctl;
    setError("");
    setStatus("Opening chapter…");
    let timeout: ReturnType<typeof setTimeout>;
    const progress = (message: string) => {
      if (ctl.signal.aborted) return;
      setStatus(message);
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        cancel();
        setError("A page took too long. Try a clearer scan or a smaller PDF.");
      }, 120000);
    };
    progress("Opening chapter…");
    try {
      const { scanChapter } = await import("./scan");
      const result = await scanChapter(files, ctl.signal, progress);
      if (!ctl.signal.aborted) setBody(result);
    } catch (e) {
      if (!ctl.signal.aborted)
        setError(
          e instanceof Error ? e.message : "Could not scan this chapter.",
        );
    } finally {
      clearTimeout(timeout!);
      if (active.current === ctl) {
        active.current = null;
        setStatus("");
      }
    }
  }
  return (
    <section aria-label={title}>
      <p>
        Select page photos in reading order or one PDF (up to 50 pages). Printed
        English is supported. Scanning stays on this device.
      </p>
      {!body && (
        <>
          <label className="field">
            Chapter pages
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
              disabled={!!status}
              onChange={(e) => {
                const chosen = Array.from(e.currentTarget.files || []);
                if (!chosen.length) {
                  setFiles([]);
                  setError("");
                  return;
                }
                const error = chapterError(chosen);
                if (error) e.currentTarget.value = "";
                setFiles(error ? [] : chosen);
                setError(error);
              }}
            />
          </label>
          {files.length > 1 && (
            <details>
              <summary>Page order ({files.length})</summary>
              <ol>
                {files.map((f, i) => (
                  <li key={i}>
                    {f.name}{" "}
                    {i > 0 && (
                      <button
                        type="button"
                        disabled={!!status}
                        aria-label={"Move page " + (i + 1) + " earlier"}
                        onClick={() => {
                          const next = files.slice();
                          [next[i - 1], next[i]] = [next[i], next[i - 1]];
                          setFiles(next);
                        }}
                      >
                        Move up
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            </details>
          )}
          <div className="row">
            <button
              className="primary"
              disabled={!files.length || !!status}
              onClick={scan}
            >
              Scan {files.length > 1 ? files.length + " pages" : "chapter"}
            </button>
            {status && <button onClick={cancel}>Cancel scan</button>}
          </div>
          {status && <p role="status">{status}</p>}
          {error && <p role="alert">{error}</p>}
        </>
      )}
      {body && (
        <CaptureReview
          {...props}
          initialBody={body}
          initialTitle={
            files[0].name.replace(/\.[^.]+$/, "") || "Chapter notes"
          }
          onReset={() => {
            setBody("");
            setFiles([]);
          }}
        />
      )}
    </section>
  );
}
