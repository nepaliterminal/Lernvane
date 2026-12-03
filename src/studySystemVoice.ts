export function studySystemVoice(
  voices: readonly SpeechSynthesisVoice[],
  language: string,
) {
  const locale = language.toLowerCase();
  const primary = locale.split("-")[0];
  let best: SpeechSynthesisVoice | undefined;
  let bestScore = -1;
  for (const voice of voices) {
    const lang = voice.lang.toLowerCase();
    if (!voice.localService || lang.split("-")[0] !== primary) continue;
    const quality = /\b(?:natural|enhanced|premium|google)\b/i.test(voice.name);
    const score =
      (quality ? 4 : 0) + (lang === locale ? 2 : 0) + (voice.default ? 1 : 0);
    if (score > bestScore) {
      best = voice;
      bestScore = score;
    }
  }
  return best;
}
