import { useState } from "react";
import type { MaxToolProps } from "../../maxTools";
import { youtubeLink, captureNotes } from "../capture/media";
import { Transcript } from "../capture/Transcript";
import { CaptureReview } from "../capture/Review";

export const title = "YouTube lesson";
export default function YouTubeLesson(props: MaxToolProps) {
  const [url, setUrl] = useState("");
  const [body, setBody] = useState("");
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (body)
    return (
      <CaptureReview
        {...props}
        initialTitle="YouTube lesson notes"
        initialBody={body}
        onReset={() => setBody("")}
      />
    );
  return (
    <section aria-label={title}>
      <p>
        Turn a public lesson into editable notes, then make a quiz. Lernvane sends
        the link to an external AI service. Max includes four hosted audio or video analyses per
        day.
      </p>
      <label className="field">
        YouTube lesson URL
        <input
          type="url"
          placeholder="https://www.youtube.com/watch?v=…"
          value={url}
          disabled={busy}
          onChange={(e) => {
            setUrl(e.target.value);
            setError("");
          }}
        />
      </label>
      <button
        className="primary"
        disabled={busy || !url.trim()}
        onClick={async () => {
          const link = youtubeLink(url);
          if (!link) {
            setError("Enter a YouTube video link, not a channel or playlist.");
            return;
          }
          setBusy(true);
          setError("");
          try {
            setBody(await captureNotes(props.user, link));
          } catch (e) {
            setError(
              e instanceof Error ? e.message : "Could not read this lesson.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Reading lesson…" : "Make notes"}
      </button>
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>Use the video's transcript instead</summary>
        <p>
          Open Show transcript in YouTube and copy the text. This does not use a
          hosted analysis.
        </p>
        <Transcript
          {...props}
          text={transcript}
          change={setTranscript}
          onReview={setBody}
          disabled={busy}
          onBusy={setBusy}
        />
      </details>
    </section>
  );
}
