import { useEffect, useRef, useState } from "react";
import { photoLimit } from "../../photo";

type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    | ((e: { results: ArrayLike<SpeechResult>; resultIndex: number }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechAPI = new () => Recognition;
const api = () => {
  const w = window as Window & {
    SpeechRecognition?: SpeechAPI;
    webkitSpeechRecognition?: SpeechAPI;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
};

export function Dictation({
  text,
  change,
  listening,
  setListening,
}: {
  text: string;
  change: (s: string) => void;
  listening: boolean;
  setListening: (b: boolean) => void;
}) {
  const rec = useRef<Recognition | null>(null);
  const [status, setStatus] = useState("");
  useEffect(
    () => () => {
      if (rec.current) {
        rec.current.onend = rec.current.onresult = rec.current.onerror = null;
        rec.current.abort();
        rec.current = null;
      }
    },
    [],
  );
  const Speech = api();
  if (!Speech)
    return (
      <p className="small muted">
        This browser has no live transcription. Paste a transcript or record
        audio for hosted analysis.
      </p>
    );
  function start() {
    if (!Speech || rec.current) return;
    const r = new Speech();
    rec.current = r;
    const prefix = text.trim();
    let failed = false;
    r.lang = navigator.language;
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      const spoken = Array.from(e.results, (result) =>
        result[0].transcript.trim(),
      )
        .filter(Boolean)
        .join(" ");
      const next = [prefix, spoken].filter(Boolean).join("\n");
      change(next);
      if (next.length >= photoLimit) r.stop();
    };
    r.onerror = (e) => {
      failed = true;
      setStatus(
        e.error === "not-allowed"
          ? "Microphone access was denied."
          : "Transcription interrupted. Resume, paste a transcript or use a recording.",
      );
    };
    r.onend = () => {
      rec.current = null;
      setListening(false);
      if (!failed)
        setStatus("Microphone stopped. Resume to append more speech.");
    };
    try {
      r.start();
      setListening(true);
      setStatus("Listening…");
    } catch {
      rec.current = null;
      setStatus("Could not start live transcription.");
    }
  }
  return (
    <div>
      <p className="small muted">
        Live transcription uses your browser’s speech service, which may send
        audio to its provider. No audio file is saved in this mode.
      </p>
      <button
        disabled={!listening && text.length >= photoLimit}
        onClick={listening ? () => rec.current?.stop() : start}
      >
        {listening
          ? "Stop transcription"
          : text
            ? "Resume live transcription"
            : "Start live transcription"}
      </button>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
