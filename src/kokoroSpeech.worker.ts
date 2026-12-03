import { KokoroTTS } from "kokoro-js";
import type { KokoroReply, KokoroRequest } from "./kokoroSpeech.ts";
import {
  checkKokoroVoiceDownload,
  clearInvalidKokoroVoice,
  kokoroModel,
  kokoroVoice,
} from "./kokoroVoiceAsset.ts";

type Speak = Extract<KokoroRequest, { kind: "speak" }>;
const port = self as unknown as {
  postMessage: (message: KokoroReply, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<KokoroRequest>) => void) | null;
};
let model: KokoroTTS;
let queued: Speak | undefined;
let generating = false;
globalThis.fetch = checkKokoroVoiceDownload(globalThis.fetch.bind(globalThis));

async function speak() {
  if (generating) return;
  generating = true;
  try {
    while (queued) {
      const { id, text, speed } = queued;
      queued = undefined;
      const { audio, sampling_rate } = await model.generate(text, {
        speed,
        voice: kokoroVoice,
      });
      port.postMessage(
        { kind: "audio", id, samples: audio, sampleRate: sampling_rate },
        [audio.buffer],
      );
    }
  } catch {
    port.postMessage({ kind: "error" });
  } finally {
    generating = false;
  }
}

port.onmessage = async ({ data }) => {
  if (data.kind === "load") {
    try {
      await clearInvalidKokoroVoice(globalThis.caches);
      model = await KokoroTTS.from_pretrained(kokoroModel, {
        dtype: "q8",
        device: "wasm",
      });
      port.postMessage({ kind: "ready" });
    } catch {
      port.postMessage({ kind: "error" });
    }
  } else if (data.kind === "cancel") {
    if (queued?.id === data.id) queued = undefined;
  } else {
    queued = data;
    void speak();
  }
};
