import assert from "node:assert/strict";
import test from "node:test";
import { startHandsFree } from "../src/handsFreeStudy.ts";
import { createKokoroSpeech } from "../src/kokoroSpeech.ts";
import { beginStudyAudioPlayback } from "../src/studyAudioSession.ts";
import { studySystemVoice } from "../src/studySystemVoice.ts";

function setup(t, browser = {}) {
  const sent = [];
  const statuses = [];
  const audio = [];
  const spoken = [];
  const finishes = [];
  let created = 0;
  const worker = {
    postMessage(message) {
      sent.push(message);
    },
    terminate() {
      this.terminated = true;
    },
  };
  const voice = createKokoroSpeech({
    createWorker: () => {
      created++;
      return worker;
    },
    createAudio: () => ({
      state: "running",
      close: async () => {},
      createBuffer: (_channels, length) => ({
        getChannelData: () => new Float32Array(length),
      }),
      createBufferSource: () => ({
        connect() {},
        disconnect() {},
        start() {
          this.sessionTypeAtStart = browser.audioSession?.type;
          audio.push(this);
        },
        stop() {
          this.stopped = true;
        },
      }),
    }),
    beginPlayback: () => beginStudyAudioPlayback(browser),
    update: (status) => statuses.push(status),
  });
  t.after(() => voice.dispose());
  return {
    voice,
    workerCreated: () => created,
    sent,
    statuses,
    audio,
    spoken,
    finishes,
    worker,
    fallback(text, finish) {
      spoken.push({ text, finish });
      return () => {
        spoken.at(-1).stopped = true;
      };
    },
    finish: (error) => finishes.push(error),
    reply: (data) => worker.onmessage?.({ data }),
  };
}

const samples = new Float32Array([0.1, -0.1]);

test("routes Kokoro as playback before starting a source and restores the audio session", (t) => {
  const audioSession = { type: "auto" };
  const mock = setup(t, { audioSession });
  mock.voice.prepare();
  mock.reply({ kind: "ready" });
  assert.equal(audioSession.type, "auto");
  const stop = mock.voice.read("Question", 1, mock.fallback, mock.finish);
  mock.reply({ kind: "audio", id: 1, samples, sampleRate: 24_000 });
  assert.equal(mock.audio[0].sessionTypeAtStart, "playback");
  stop();
  assert.equal(audioSession.type, "auto");
  mock.voice.read("Answer", 1, mock.fallback, mock.finish);
  mock.reply({ kind: "audio", id: 2, samples, sampleRate: 24_000 });
  mock.audio[1].onended();
  assert.equal(audioSession.type, "auto");
});

test("starts Kokoro lazily and waits before reading the first stage", (t) => {
  const mock = setup(t);
  assert.equal(mock.workerCreated(), 0);
  mock.voice.prepare();
  mock.voice.prepare();
  assert.equal(mock.workerCreated(), 1);
  assert.deepEqual(mock.sent, [{ kind: "load" }]);
  mock.voice.read("Topics", 1.25, mock.fallback, mock.finish);
  assert.deepEqual(mock.spoken, []);
  mock.reply({ kind: "ready" });
  assert.deepEqual(mock.sent.at(-1), {
    kind: "speak",
    id: 1,
    text: "Topics",
    speed: 1.25,
  });
  mock.reply({ kind: "audio", id: 1, samples, sampleRate: 24_000 });
  assert.equal(mock.finishes.length, 0);
  mock.audio[0].onended();
  assert.deepEqual(mock.finishes, [undefined]);
  assert.deepEqual(mock.statuses, ["loading", "ready"]);
});

test("uses the system voice after a Kokoro error and cancels that fallback on stop", (t) => {
  const mock = setup(t);
  mock.voice.prepare();
  mock.reply({ kind: "ready" });
  const stop = mock.voice.read("Question", 1, mock.fallback, mock.finish);
  mock.reply({ kind: "error" });
  assert.equal(mock.worker.terminated, true);
  assert.equal(mock.statuses.at(-1), "unavailable");
  assert.equal(mock.spoken[0].text, "Question");
  stop();
  assert.equal(mock.spoken[0].stopped, true);
});

test("uses system speech if the Kokoro download times out", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const mock = setup(t);
  mock.voice.prepare();
  mock.voice.read("Topics", 1, mock.fallback, mock.finish);
  t.mock.timers.tick(89_999);
  assert.deepEqual(mock.spoken, []);
  t.mock.timers.tick(1);
  assert.equal(mock.statuses.at(-1), "unavailable");
  assert.equal(mock.spoken[0].text, "Topics");
});

test("stopping before the download completes does not start narration", (t) => {
  const mock = setup(t);
  mock.voice.prepare();
  const stop = mock.voice.read("Topics", 1, mock.fallback, mock.finish);
  stop();
  mock.reply({ kind: "ready" });
  assert.deepEqual(mock.sent, [{ kind: "load" }]);
  assert.deepEqual(mock.spoken, []);
});

test("pausing cancels stale synthesis; resumed narration still pauses eight seconds before the answer", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const mock = setup(t);
  mock.voice.prepare();
  mock.reply({ kind: "ready" });
  const player = startHandsFree(
    [
      { kind: "question", text: "Question" },
      { kind: "think", duration: 8000 },
      { kind: "answer", text: "Answer" },
    ],
    (text, finish) => mock.voice.read(text, 1, undefined, finish),
    () => {},
  );
  player.togglePause();
  assert.deepEqual(mock.sent.at(-1), { kind: "cancel", id: 1 });
  player.togglePause();
  mock.reply({ kind: "audio", id: 1, samples, sampleRate: 24_000 });
  assert.equal(mock.audio.length, 0);
  mock.reply({ kind: "audio", id: 2, samples, sampleRate: 24_000 });
  mock.audio[0].onended();
  t.mock.timers.tick(7999);
  assert.equal(mock.sent.at(-1).text, "Question");
  t.mock.timers.tick(1);
  assert.equal(mock.sent.at(-1).text, "Answer");
  mock.reply({ kind: "audio", id: 3, samples, sampleRate: 24_000 });
  player.stop();
  assert.equal(mock.audio[1].stopped, true);
  assert.equal(mock.audio[1].onended, null);
});

test("reports no speech when Kokoro cannot load and no system voice exists", (t) => {
  const mock = setup(t);
  mock.voice.prepare();
  mock.voice.read("Topics", 1, undefined, mock.finish);
  mock.reply({ kind: "error" });
  assert.match(mock.finishes[0], /couldn’t read aloud/);
});

test("looks for a high-quality on-device voice in the requested language", () => {
  const ordinary = {
    name: "Default",
    lang: "en-US",
    localService: true,
    default: true,
  };
  const remote = { name: "Google Natural", lang: "en-US", localService: false };
  const unrelated = { name: "Enhanced", lang: "es", localService: true };
  const premium = { name: "Premium", lang: "en-GB", localService: true };
  const google = {
    name: "Google US English",
    lang: "en-US",
    localService: true,
  };
  assert.equal(
    studySystemVoice([ordinary, remote, unrelated, premium], "en-US"),
    premium,
  );
  assert.equal(studySystemVoice([ordinary, premium, google], "en-US"), google);
  assert.equal(
    studySystemVoice([ordinary, remote, unrelated], "en-US"),
    ordinary,
  );
  assert.equal(studySystemVoice([remote, unrelated], "en-US"), undefined);
});
