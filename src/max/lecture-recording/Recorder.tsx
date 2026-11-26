import { useEffect, useRef, useState } from "react";
import { audioLimit, audioMime } from "../capture/media";

export function Recorder({
  onAudio,
  disabled,
  onActive,
}: {
  onAudio: (b: Blob) => void;
  disabled: boolean;
  onActive: (value: boolean) => void;
}) {
  const [phase, setPhase] = useState<"idle" | "asking" | "recording">("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const release = useRef<null | (() => void)>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  useEffect(() => () => release.current?.(), []);
  async function start() {
    if (release.current) return;
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        "Microphone recording is not supported here. Upload audio or use a transcript.",
      );
      return;
    }
    let live = true;
    let stream: MediaStream | undefined;
    let rec: MediaRecorder | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const cleanup = () => {
      live = false;
      clearTimeout(timer);
      if (rec) {
        rec.ondataavailable = rec.onstop = rec.onerror = null;
        if (rec.state !== "inactive") rec.stop();
      }
      stream?.getTracks().forEach((t) => t.stop());
      recorder.current = null;
      release.current = null;
      onActive(false);
    };
    release.current = cleanup;
    setPhase("asking");
    onActive(true);
    setNotice("");
    setError("");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!live) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 12000 });
      if (!audioMime(rec.mimeType))
        throw Error("Unsupported recording format.");
      const parts: Blob[] = [];
      let size = 0;
      rec.ondataavailable = (e) => {
        if (!e.data.size) return;
        parts.push(e.data);
        size += e.data.size;
        if (size >= audioLimit - 256000 && rec?.state === "recording") {
          setNotice("Recording stopped at the size limit.");
          rec.stop();
        }
      };
      rec.onerror = () => {
        cleanup();
        setPhase("idle");
        setError("Recording failed. Check your microphone and try again.");
      };
      rec.onstop = () => {
        const blob = new Blob(parts, { type: rec!.mimeType });
        cleanup();
        setPhase("idle");
        if (blob.size) onAudio(blob);
        else setError("No audio was recorded.");
      };
      rec.start(1000);
      recorder.current = rec;
      setPhase("recording");
      timer = setTimeout(
        () => {
          if (rec?.state === "recording") {
            setNotice("Recording stopped after 60 minutes.");
            rec.stop();
          }
        },
        60 * 60 * 1000,
      );
    } catch {
      if (!live) return;
      cleanup();
      setPhase("idle");
      setError(
        "Could not start recording. Allow microphone access, or upload a recording.",
      );
    }
  }
  return (
    <div>
      {phase === "idle" ? (
        <button disabled={disabled} onClick={start}>
          Record lecture
        </button>
      ) : (
        <button
          onClick={() => {
            if (phase === "asking") {
              release.current?.();
              setPhase("idle");
            } else if (recorder.current?.state === "recording")
              recorder.current.stop();
          }}
        >
          {phase === "asking" ? "Cancel microphone request" : "Stop recording"}
        </button>
      )}
      {phase !== "idle" && (
        <span role="status">
          {" "}
          {phase === "asking"
            ? "Waiting for microphone permission…"
            : "Recording from microphone…"}
        </span>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
