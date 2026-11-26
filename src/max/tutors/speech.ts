// Short utterances avoid device-specific limits on reading a whole note at once.
export function* speechChunks(text: string) {
  for (let start = 0; start < text.length; ) {
    const piece = text.slice(start, start + 180);
    const boundary =
      start + piece.length === text.length ? -1 : piece.search(/\s+\S*$/);
    const size = boundary > 0 ? boundary + 1 : piece.length;
    const chunk = piece.slice(0, size).trim();
    if (chunk) yield chunk;
    start += size;
  }
}

export function readAloud(
  text: string,
  synth: Pick<SpeechSynthesis, "speak" | "cancel">,
  utterance: (chunk: string) => SpeechSynthesisUtterance,
  finish: (error?: string) => void,
) {
  const chunks = speechChunks(text);
  let current: SpeechSynthesisUtterance | null = null;
  function release() {
    if (current) current.onend = current.onerror = null;
    current = null;
  }
  function next() {
    release();
    const chunk = chunks.next();
    if (chunk.done) return finish();
    try {
      current = utterance(chunk.value);
      current.onend = next;
      current.onerror = () => {
        release();
        finish(
          "Your browser couldn’t read this aloud. Check your device’s speech settings.",
        );
      };
      synth.speak(current);
    } catch {
      release();
      finish("Read aloud could not start on this device.");
    }
  }
  next();
  return () => {
    if (current) {
      release();
      synth.cancel();
    }
  };
}

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: SpeechRecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
export function recognitionAPI(browser: Window) {
  const speech = browser as Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return speech.SpeechRecognition ?? speech.webkitSpeechRecognition;
}

export function dictate(
  create: new () => Recognition,
  language: string,
  append: (words: string) => void,
  finish: (error?: string) => void,
) {
  const mic = new create();
  mic.lang = language;
  mic.continuous = mic.interimResults = false;
  function release() {
    mic.onresult = mic.onerror = mic.onend = null;
  }
  mic.onresult = ({ results }) => {
    const words = results[0]?.[0]?.transcript?.trim();
    if (words) append(words);
  };
  mic.onerror = ({ error }) => {
    release();
    finish(
      error === "not-allowed" || error === "service-not-allowed"
        ? "Microphone access was denied. Type your question or allow microphone access in your browser."
        : "Dictation couldn’t hear you. Try again or type your question.",
    );
  };
  mic.onend = () => {
    release();
    finish();
  };
  mic.start();
  return () => {
    if (mic.onend) {
      release();
      mic.abort();
    }
  };
}
