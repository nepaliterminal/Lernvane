export function beginStudyAudioPlayback(browser: object) {
  try {
    const session = (browser as { audioSession?: { type: string } })
      .audioSession;
    if (!session || session.type === "playback") return;
    const previous = session.type;
    session.type = "playback";
    return () => {
      try {
        if (session.type === "playback") session.type = previous;
      } catch {}
    };
  } catch {}
}
