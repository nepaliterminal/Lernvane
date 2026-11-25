const devices = new Map();
const newDevice = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");

// File and cloud backups must carry the same IDs when moved between browsers.
export function withSessionIds(s, uid, storage) {
  if (!s.sessions.some((session) => !session.id)) return s;
  const key = "cramly:max:history-device:" + uid;
  let device = devices.get(key);
  try {
    storage ??= window.localStorage;
    device = storage.getItem(key) || device || newDevice();
    storage.setItem(key, device);
  } catch {
    device ??= newDevice();
  }
  devices.set(key, device);
  return identifySessions(s, device);
}

function identifySessions(s, device) {
  const occurrences = new Map();
  return {
    ...s,
    sessions: s.sessions.map((session) => {
      if (session.id) return session;
      const tuple = JSON.stringify([session.date, session.minutes]);
      const n = occurrences.get(tuple) ?? 0;
      occurrences.set(tuple, n + 1);
      return { ...session, id: "legacy:" + device + ":" + tuple + ":" + n };
    }),
  };
}
