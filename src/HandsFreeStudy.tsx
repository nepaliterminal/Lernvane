import { useEffect, useId, useRef, useState } from "react";
import { Headphones, Pause, Play, SkipForward, Square } from "lucide-react";
import {
  handsFreeStages,
  startHandsFree,
  type HandsFreeStatus,
} from "./handsFreeStudy";
import type { lazyPlan } from "./lazyMode";
import type { Mistake, Quiz } from "./model";
import {
  createKokoroSpeech,
  type KokoroStatus,
  type SpeechReader,
} from "./kokoroSpeech";
import { readAloud } from "./max/tutors/speech";
import { beginStudyAudioPlayback } from "./studyAudioSession";
import { studyUnits } from "./study-library/units";
import { studySystemVoice } from "./studySystemVoice";
import "./hands-free-study.css";

export default function HandsFreeStudy({
  plan,
  quizzes,
  mistakes,
}: {
  plan: NonNullable<ReturnType<typeof lazyPlan>>;
  quizzes: readonly Quiz[];
  mistakes: readonly Mistake[];
}) {
  const heading = useId();
  const [speed, setSpeed] = useState(1);
  const [voice, setVoice] = useState<"kokoro" | "system">("kokoro");
  const [status, setStatus] = useState<HandsFreeStatus>({ state: "idle" });
  const [kokoroStatus, setKokoroStatus] = useState<KokoroStatus>("idle");
  const player = useRef<ReturnType<typeof startHandsFree> | null>(null);
  const kokoro = useRef<ReturnType<typeof createKokoroSpeech> | null>(null);
  useEffect(() => {
    window.speechSynthesis?.getVoices();
    return () => {
      player.current?.stop();
      kokoro.current?.dispose();
      player.current = null;
      kokoro.current = null;
    };
  }, []);

  const systemSupported = Boolean(
    window.speechSynthesis && window.SpeechSynthesisUtterance,
  );
  const kokoroSupported =
    Boolean(window.Worker && window.AudioContext && window.WebAssembly) &&
    kokoroStatus !== "unavailable";
  const useKokoro = kokoroSupported && voice === "kokoro";
  const supported = systemSupported || kokoroSupported;
  const active = status.state === "playing" || status.state === "paused";
  const paused = status.state === "paused";

  function prepareKokoro() {
    return (kokoro.current ??= createKokoroSpeech({
      createWorker: () =>
        new Worker(new URL("./kokoroSpeech.worker.ts", import.meta.url), {
          type: "module",
        }),
      createAudio: () => new AudioContext(),
      beginPlayback: () => beginStudyAudioPlayback(navigator),
      update: setKokoroStatus,
    }));
  }
  function start() {
    player.current?.stop();
    const documentLanguage = document.documentElement.lang || "en";
    const preferredLanguage = navigator.language;
    const language =
      preferredLanguage?.toLowerCase().split("-")[0] ===
      documentLanguage.toLowerCase().split("-")[0]
        ? preferredLanguage
        : documentLanguage;
    const system: SpeechReader | undefined = systemSupported
      ? (text, finish) =>
          readAloud(
            text,
            window.speechSynthesis,
            (chunk) => {
              const utterance = new SpeechSynthesisUtterance(chunk);
              utterance.rate = speed;
              utterance.lang = language;
              const local = studySystemVoice(window.speechSynthesis.getVoices(), language);
              if (local) utterance.voice = local;
              return utterance;
            },
            finish,
          )
      : undefined;
    const natural = useKokoro ? prepareKokoro() : undefined;
    natural?.prepare();
    const reader: SpeechReader | undefined = natural
      ? (text, finish) => natural.read(text, speed, system, finish)
      : system;
    if (!reader) return;
    player.current = startHandsFree(
      handsFreeStages(plan, quizzes, { libraryUnits: studyUnits, mistakes }),
      reader,
      setStatus,
    );
  }
  function stop() {
    player.current?.stop();
    player.current = null;
    setStatus({ state: "idle" });
  }

  return (
    <section className="hands-free" aria-labelledby={heading}>
      <h3 id={heading}>
        <Headphones size={20} aria-hidden="true" /> Hands-free study
      </h3>
      <p className="muted">
        Listen to likely test topics while you eat or get ready. Then answer
        practice questions in your head and hear the answers.
      </p>
      {!supported ? (
        <p>
          This browser can’t read aloud. You can still use the study plan below.
        </p>
      ) : (
        <>
          <div className="hands-free-controls">
            <button
              className="primary"
              onClick={() => {
                if (!active) return start();
                if (paused && useKokoro) kokoro.current?.prepare();
                player.current?.togglePause();
              }}
            >
              {status.state === "playing" ? (
                <>
                  <Pause size={18} aria-hidden="true" /> Pause
                </>
              ) : (
                <>
                  <Play size={18} aria-hidden="true" />{" "}
                  {paused ? "Resume" : "Start"}
                </>
              )}
            </button>
            <button disabled={!active} onClick={() => player.current?.skip()}>
              <SkipForward size={18} aria-hidden="true" /> Skip
            </button>
            <button disabled={!active} onClick={stop}>
              <Square size={17} aria-hidden="true" /> Stop
            </button>
            <label className="hands-free-speed">
              Speed
              <select
                value={speed}
                disabled={active}
                onChange={(event) => setSpeed(Number(event.target.value))}
              >
                <option value={0.8}>0.8×</option>
                <option value={1}>1×</option>
                <option value={1.25}>1.25×</option>
                <option value={1.5}>1.5×</option>
              </select>
            </label>
          </div>
          {(kokoroSupported || kokoroStatus === "unavailable") && (
            <div className="hands-free-voice">
              {systemSupported && kokoroSupported && (
                <label>
                  Voice
                  <select
                    value={voice}
                    disabled={active}
                    onChange={(event) =>
                      setVoice(event.target.value === "system" ? "system" : "kokoro")
                    }
                  >
                    <option value="kokoro">Kokoro (natural)</option>
                    <option value="system">System voice</option>
                  </select>
                </label>
              )}
              <p className="muted" role="status">
                {kokoroStatus === "unavailable"
                  ? "Kokoro is unavailable. Using the system voice."
                  : !useKokoro ? "Using your device’s voice."
                  : kokoroStatus === "ready" ? "Kokoro is ready."
                  : kokoroStatus === "loading"
                    ? systemSupported
                      ? "Loading Kokoro. Using the system voice for now."
                      : "Loading Kokoro…"
                  : "Kokoro downloads the voice the first time you start."}
              </p>
            </div>
          )}
          <div className="hands-free-caption">
            {status.state === "playing" || status.state === "paused" ? (
              <>
                <strong>
                  {paused
                    ? "Paused"
                    : {
                        topics: "Next test",
                        question: "Question",
                        think: "Think of your answer…",
                        answer: "Answer",
                        recall: "Quick recall",
                        done: "Wrapping up",
                      }[status.stage.kind]}
                </strong>
                {status.stage.kind !== "think" && <p>{status.stage.text}</p>}
              </>
            ) : status.state === "error" ? (
              <p role="alert">{status.message}</p>
            ) : (
              <p role="status">
                {status.state === "finished"
                  ? "Quick review complete."
                  : "Ready when you are."}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
