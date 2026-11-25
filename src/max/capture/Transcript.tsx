import { useEffect, useRef, useState } from "react";
import type { MaxToolProps } from "../../maxTools";
import { photoLimit } from "../../photo";

export function Transcript({
  text,
  change,
  onReview,
  settings,
  runAI,
  disabled = false,
  onBusy,
}: Pick<MaxToolProps, "settings" | "runAI"> & {
  text: string;
  change: (s: string) => void;
  onReview: (s: string) => void;
  disabled?: boolean;
  onBusy: (value: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const tooLong = text.length > photoLimit;
  const blocked = busy || disabled || !text.trim() || tooLong;
  return (
    <fieldset disabled={busy || disabled}>
      <legend>Use a transcript</legend>
      <label className="field">
        Transcript
        <textarea
          rows={5}
          value={text}
          onChange={(e) => change(e.target.value)}
          placeholder="Paste or edit what was said in the lesson."
        />
      </label>
      {tooLong && (
        <p role="alert">
          Split the transcript into sections of 60,000 characters or fewer.
        </p>
      )}
      <div className="row">
        <button disabled={blocked} onClick={() => onReview(text.trim())}>
          Use transcript as notes
        </button>
        {settings.provider !== "offline" && (
          <button
            disabled={blocked}
            onClick={async () => {
              if (blocked) return;
              setBusy(true);
              onBusy(true);
              setError("");
              try {
                const notes = await runAI(
                  "summary",
                  text.trim(),
                  "Make concise study notes with Term: definition lines when supported.",
                );
                if (live.current) onReview(notes);
              } catch (e) {
                if (live.current)
                  setError(
                    e instanceof Error
                      ? e.message
                      : "Could not summarize transcript.",
                  );
              } finally {
                if (live.current) {
                  setBusy(false);
                  onBusy(false);
                }
              }
            }}
          >
            {busy
              ? "Summarizing…"
              : "Summarize with " +
                (settings.provider === "gemini" ? "Gemini" : "Pollinations")}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
