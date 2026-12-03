export const focusSounds = [
  { id: "rain", label: "Rain" },
  { id: "brown", label: "Brown noise" },
  { id: "waves", label: "Waves" },
] as const;

export type FocusSound = (typeof focusSounds)[number]["id"];

// Fills a looping buffer with noise; rain is pink noise, the others brown.
// The tail is crossfaded into the head so the loop seam doesn't click.
export function fillNoise(
  sound: FocusSound,
  data: Float32Array,
  random = Math.random,
) {
  const fade = Math.min(2048, Math.floor(data.length / 4));
  const noise = new Float32Array(data.length + fade);
  let brown = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < noise.length; i++) {
    const white = random() * 2 - 1;
    if (sound === "rain") {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      noise[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
    } else {
      brown = (brown + 0.02 * white) / 1.02;
      noise[i] = brown * 3.5;
    }
  }
  data.set(noise.subarray(0, data.length));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    data[i] =
      noise[i] * Math.sqrt(t) + noise[data.length + i] * Math.sqrt(1 - t);
  }
  return data;
}

export type SoundPlayer = { stop: () => void; setVolume: (v: number) => void };

export function playFocusSound(
  audio: AudioContext,
  sound: FocusSound,
  volume: number,
): SoundPlayer {
  const buffer = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
  fillNoise(sound, buffer.getChannelData(0));
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const gain = audio.createGain();
  gain.gain.value = volume;
  let node: AudioNode = source;
  const extras: AudioScheduledSourceNode[] = [];
  if (sound === "rain") {
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2400;
    node.connect(filter);
    node = filter;
  }
  if (sound === "waves") {
    const swell = audio.createGain();
    swell.gain.value = 0.55;
    const lfo = audio.createOscillator();
    lfo.frequency.value = 0.1;
    const depth = audio.createGain();
    depth.gain.value = 0.45;
    lfo.connect(depth).connect(swell.gain);
    node.connect(swell);
    node = swell;
    extras.push(lfo);
  }
  node.connect(gain).connect(audio.destination);
  source.start();
  extras.forEach((n) => n.start());
  return {
    setVolume: (v) => {
      gain.gain.setTargetAtTime(v, audio.currentTime, 0.05);
    },
    stop: () => {
      [source, ...extras].forEach((n) => n.stop());
      gain.disconnect();
    },
  };
}

const spotifyKinds = [
  "playlist",
  "album",
  "track",
  "episode",
  "show",
  "artist",
];

// Turns a pasted Spotify link or URI into its embed URL, or null.
export function spotifyEmbedUrl(input: string) {
  const text = input.trim();
  const uri = /^spotify:([a-z]+):([A-Za-z0-9]{22})$/.exec(text);
  let kind = uri?.[1];
  let id = uri?.[2];
  if (!uri) {
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" || url.hostname !== "open.spotify.com")
      return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (/^intl-[a-z-]+$/i.test(parts[0] ?? "")) parts.shift();
    if (parts[0] === "embed") parts.shift();
    if (parts.length !== 2 || !/^[A-Za-z0-9]{22}$/.test(parts[1])) return null;
    [kind, id] = parts;
  }
  return kind && id && spotifyKinds.includes(kind)
    ? `https://open.spotify.com/embed/${kind}/${id}`
    : null;
}
