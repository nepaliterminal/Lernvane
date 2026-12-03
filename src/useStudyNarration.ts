import { useEffect, useRef, useState } from "react";
import {
  createKokoroSpeech,
  type KokoroStatus,
  type SpeechReader,
} from "./kokoroSpeech";
import { readAloud } from "./max/tutors/speech";
import { beginStudyAudioPlayback } from "./studyAudioSession";
import { studySystemVoice } from "./studySystemVoice";

type Voice = "kokoro" | "system";

export function useStudyNarration() {
  const [voice, setVoice] = useState<Voice>("kokoro");
  const preference = useRef<Voice>("kokoro");
  const [status, setStatus] = useState<KokoroStatus>("idle");
  const kokoro = useRef<ReturnType<typeof createKokoroSpeech> | null>(null);
  const system =
    typeof window !== "undefined" &&
    Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
  const natural =
    typeof window !== "undefined" &&
    Boolean(window.Worker && window.AudioContext && window.WebAssembly);
  const canChoose = system && natural && status !== "unavailable";

  useEffect(() => {
    window.speechSynthesis?.getVoices();
    return () => {
      kokoro.current?.dispose();
      kokoro.current = null;
    };
  }, []);

  function prepare() {
    if (!natural || preference.current === "system") return;
    (kokoro.current ??= createKokoroSpeech({
      createWorker: () =>
        new Worker(new URL("./kokoroSpeech.worker.ts", import.meta.url), {
          type: "module",
        }),
      createAudio: () => new window.AudioContext(),
      beginPlayback: () => beginStudyAudioPlayback(navigator),
      update: setStatus,
    })).prepare();
  }

  function select(next: Voice) {
    preference.current = next;
    setVoice(next);
  }

  function read(
    text: string,
    speed: number,
    finish: Parameters<SpeechReader>[1],
  ) {
    const fallback: SpeechReader | undefined = system
      ? (caption, done) => {
          const app = document.documentElement.lang || "en";
          const preferred = navigator.language;
          const language =
            preferred?.toLowerCase().split("-")[0] ===
            app.toLowerCase().split("-")[0]
              ? preferred
              : app;
          return readAloud(
            caption,
            window.speechSynthesis,
            (chunk) => {
              const utterance = new window.SpeechSynthesisUtterance(chunk);
              utterance.rate = speed;
              utterance.lang = language;
              const local = studySystemVoice(
                window.speechSynthesis.getVoices(),
                language,
              );
              if (local) utterance.voice = local;
              return utterance;
            },
            done,
          );
        }
      : undefined;
    if (preference.current === "kokoro" && kokoro.current)
      return kokoro.current.read(text, speed, fallback, finish);
    if (fallback) return fallback(text, finish);
    finish("Read aloud is unavailable in this browser.");
    return () => {};
  }

  const canRead = system || (natural && status !== "unavailable");
  let message: string | undefined;
  if (canRead) {
    if (voice === "system") message = "Voice: System (selected).";
    else if (!natural)
      message = "Voice: System. Kokoro isn’t supported in this browser.";
    else if (status === "unavailable")
      message = "Voice: System. Kokoro couldn’t start.";
    else if (status === "ready") message = "Voice: Kokoro.";
    else if (status === "loading")
      message = canChoose
        ? "Loading Kokoro… Choose System voice to listen now."
        : "Loading Kokoro…";
    else message = "Voice: Kokoro. It downloads the first time you listen.";
  }
  return { canRead, canChoose, message, voice, select, prepare, read };
}
