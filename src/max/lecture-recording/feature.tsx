import { useEffect, useLayoutEffect, useState } from "react";
import type { MaxToolProps } from "../../maxTools";
import { CaptureReview } from "../capture/Review";
import { captureNotes, audioLimit, audioMime } from "../capture/media";
import { Transcript } from "../capture/Transcript";
import { Recorder } from "./Recorder";
import { Dictation } from "./Dictation";
export const title = "Record a lecture";

export default function Lecture(props: MaxToolProps) {
  const [mode, setMode] = useState("audio");
  const [audio, setAudio] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [text, setText] = useState("");
  const [notes, setNotes] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const exitWarning = notes
    ? ""
    : listening
      ? "Leave this lecture? The microphone will stop and your capture will be discarded."
      : audio || text.trim()
        ? "Leave this lecture and discard your unsaved capture?"
        : "";
  useLayoutEffect(() => {
    if (exitWarning) return props.toolExit.protect(exitWarning);
  }, [exitWarning, props.toolExit]);
  useEffect(() => {
    if (!audio) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(audio);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [audio]);
  if (notes)
    return (
      <CaptureReview
        {...props}
        protectDraft={props.toolExit}
        initialTitle="Lecture notes"
        initialBody={notes}
        onReset={() => setNotes("")}
      />
    );
  function pick(file: Blob) {
    if (!audioMime(file.type) || !file.size || file.size > audioLimit) {
      setError("Choose a supported audio file no larger than 4 MB.");
      return;
    }
    setAudio(file);
    setError("");
  }
  return (
    <section aria-label={title}>
      <p>
        Get permission from the speaker and anyone else being recorded before
        starting.
      </p>
      <label className="field">
        Lecture source
        <select
          value={mode}
          disabled={busy || listening}
          onChange={(e) => {
            setMode(e.target.value);
            setError("");
          }}
        >
          <option value="live">Live transcription or pasted transcript</option>
          <option value="audio">Record or upload audio</option>
        </select>
      </label>
      {mode === "audio" ? (
        <>
          <p>
            Record up to 60 minutes or 4 MB, whichever comes first. Audio stays
            on this device until you send it to an external AI service. Max includes four hosted
            audio or video analyses per day.
          </p>
          {!audio && (
            <Recorder onAudio={pick} disabled={busy} onActive={setListening} />
          )}
          {!audio && (
            <label className="field">
              Or upload a recording (WebM, Ogg, M4A, MP3, AAC, FLAC or WAV)
              <input
                type="file"
                accept="audio/*"
                disabled={busy || listening}
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (file) pick(file);
                }}
              />
            </label>
          )}
          {audio && (
            <>
              {preview && (
                <audio controls src={preview} aria-label="Lecture recording" />
              )}
              <div className="row">
                <button
                  disabled={busy}
                  className="primary"
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      setNotes(await captureNotes(props.user, audio));
                    } catch (e) {
                      setError(
                        e instanceof Error
                          ? e.message
                          : "Could not read the recording.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? "Preparing notes…" : "Make notes"}
                </button>
                <button disabled={busy} onClick={() => setAudio(null)}>
                  Discard audio
                </button>
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <fieldset disabled={busy}>
            <legend>Microphone</legend>
            <Dictation
              text={text}
              change={setText}
              listening={listening}
              setListening={setListening}
            />
          </fieldset>
          <Transcript
            {...props}
            text={text}
            change={setText}
            onReview={setNotes}
            disabled={listening}
            onBusy={setBusy}
          />
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
