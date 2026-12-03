import { speechChunks } from "./max/tutors/speech.ts";

export type SpeechReader = (
  text: string,
  finish: (error?: string) => void,
) => () => void;

export type KokoroStatus = "idle" | "loading" | "ready" | "unavailable";
export type KokoroRequest =
  | { kind: "load" }
  | { kind: "speak"; id: number; text: string; speed: number }
  | { kind: "cancel"; id: number };
export type KokoroReply =
  | { kind: "ready" | "error" }
  | { kind: "audio"; id: number; samples: Float32Array; sampleRate: number };

const failure =
  "This browser couldn’t read aloud. You can still use the study plan below.";

export function createKokoroSpeech({
  createWorker,
  createAudio,
  beginPlayback,
  update,
}: {
  createWorker: () => Pick<
    Worker,
    "postMessage" | "terminate" | "onmessage" | "onerror" | "onmessageerror"
  >;
  createAudio: () => AudioContext;
  beginPlayback?: () => (() => void) | undefined;
  update: (status: KokoroStatus) => void;
}) {
  let status: KokoroStatus = "idle";
  let worker: ReturnType<typeof createWorker> | undefined;
  let audio: AudioContext | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: ((reply?: KokoroReply) => void) | undefined;
  let id = 0;

  function setStatus(next: KokoroStatus) {
    status = next;
    update(next);
  }
  function release() {
    clearTimeout(timer);
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
      worker = undefined;
    }
    if (audio) {
      void audio.close().catch(() => {});
      audio = undefined;
    }
  }
  function fail() {
    release();
    setStatus("unavailable");
    pending?.();
  }
  function prepare() {
    if (status === "unavailable") return;
    try {
      const context = (audio ??= createAudio());
      if (context.state === "suspended")
        void context.resume().catch(() => {
          if (audio === context) fail();
        });
      if (worker) return;
      worker = createWorker();
      worker.onerror = worker.onmessageerror = fail;
      worker.onmessage = ({ data }: MessageEvent<KokoroReply>) => {
        if (data.kind === "error") return fail();
        if (data.kind === "ready") {
          clearTimeout(timer);
          setStatus("ready");
        }
        pending?.(data);
      };
      setStatus("loading");
      timer = setTimeout(fail, 90_000);
      worker.postMessage({ kind: "load" } satisfies KokoroRequest);
    } catch {
      fail();
    }
  }

  function read(
    text: string,
    speed: number,
    fallback: SpeechReader | undefined,
    finish: (error?: string) => void,
  ) {
    if (status === "loading" && fallback) {
      let stopNatural: (() => void) | undefined;
      const stopSystem = fallback(text, (error) => {
        if (error && status !== "unavailable") {
          stopNatural = read(text, speed, undefined, finish);
        } else {
          finish(error);
        }
      });
      return () => {
        stopSystem();
        stopNatural?.();
      };
    }
    if (status !== "ready" && fallback) return fallback(text, finish);
    if (status === "unavailable" || status === "idle") {
      finish(failure);
      return () => {};
    }
    const chunks = speechChunks(text);
    let chunk = chunks.next();
    let source: AudioBufferSourceNode | undefined;
    let endPlayback: (() => void) | undefined;
    let stopFallback: (() => void) | undefined;
    let request: number | undefined;
    let synthesisTimer: ReturnType<typeof setTimeout> | undefined;

    function releaseSource() {
      if (!source) return;
      source.onended = null;
      source.disconnect();
      source = undefined;
      endPlayback?.();
      endPlayback = undefined;
    }
    function next() {
      if (chunk.done) {
        pending = undefined;
        finish();
      } else {
        request = ++id;
        synthesisTimer = setTimeout(fail, 20_000);
        try {
          worker?.postMessage({
            kind: "speak",
            id: request,
            text: chunk.value,
            speed,
          } satisfies KokoroRequest);
        } catch {
          fail();
        }
      }
    }
    pending = (reply) => {
      if (!reply) {
        clearTimeout(synthesisTimer);
        releaseSource();
        pending = undefined;
        if (fallback && !chunk.done) {
          const remaining = [chunk.value, ...chunks].join(" ");
          stopFallback = fallback(remaining, finish);
        } else {
          finish(failure);
        }
      } else if (reply.kind === "ready") {
        next();
      } else if (reply.kind === "audio" && reply.id === request) {
        clearTimeout(synthesisTimer);
        request = undefined;
        try {
          if (!audio || audio.state !== "running") return fail();
          const buffer = audio.createBuffer(
            1,
            reply.samples.length,
            reply.sampleRate,
          );
          buffer.getChannelData(0).set(reply.samples);
          source = audio.createBufferSource();
          source.buffer = buffer;
          source.connect(audio.destination);
          source.onended = () => {
            releaseSource();
            chunk = chunks.next();
            next();
          };
          endPlayback = beginPlayback?.();
          source.start();
        } catch {
          fail();
        }
      }
    };
    if (status === "ready") next();
    return () => {
      pending = undefined;
      clearTimeout(synthesisTimer);
      if (request !== undefined)
        worker?.postMessage({
          kind: "cancel",
          id: request,
        } satisfies KokoroRequest);
      if (source) {
        const playing = source;
        releaseSource();
        playing.stop();
      }
      stopFallback?.();
    };
  }

  return {
    prepare,
    read,
    dispose() {
      pending = undefined;
      release();
    },
  };
}
