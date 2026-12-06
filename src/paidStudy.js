const prefix = (uid) => "cramly:paid-results:" + encodeURIComponent(uid) + ":";
export const resultKey = (uid, id) => prefix(uid) + id;
export const paidResultsEvent = "cramly:paid-results";

export function paidResultsChanged() {
  window.dispatchEvent(new Event(paidResultsEvent));
}

const active = new Set();
const busyMessage =
  "A paid study result is being saved. Wait for it before clearing this workspace.";

export function whenPurchasesIdle(uid, clear) {
  if (globalThis.navigator?.locks) {
    return navigator.locks.request(
      prefix(uid),
      { ifAvailable: true },
      (lock) => {
        if (!lock) throw Error(busyMessage);
        return clear();
      },
    );
  }
  if (active.has(uid)) throw Error(busyMessage);
  return clear();
}

export function clearPaidResults(storage, uid) {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  for (const key of keys)
    if (key?.startsWith(prefix(uid))) storage.removeItem(key);
}

export function markPaid(storage, uid, id) {
  const key = resultKey(uid, id);
  const current = storage.getItem(key);
  if (current !== null)
    storage.setItem(
      key,
      JSON.stringify({ ...JSON.parse(current), paid: true }),
    );
}

export function savedResults(storage, uid) {
  const results = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix(uid))) continue;
    try {
      const result = JSON.parse(storage.getItem(key));
      if (
        key === resultKey(uid, result.id) &&
        ["tutor", "quiz"].includes(result.output.kind)
      )
        results.push(result);
    } catch {
      /* An unreadable local record needn't hide other results. */
    }
  }
  return results.sort((a, b) => b.at - a.at);
}

export async function chargeStudyResult(
  storage,
  uid,
  id,
  output,
  charge,
  changed,
) {
  const save = async () => {
    // Write before charging; the account's reset cannot run until delivery settles.
    const key = resultKey(uid, id);
    const record = { id, output, at: Date.now(), paid: false };
    storage.setItem(key, JSON.stringify(record));
    changed();
    await charge();
    markPaid(storage, uid, id);
    changed();
  };
  if (globalThis.navigator?.locks) {
    return navigator.locks.request(
      prefix(uid),
      { mode: "shared", ifAvailable: true },
      (lock) => {
        if (!lock) throw Error("Workspace is being cleared. No crams spent.");
        return save();
      },
    );
  }
  if (active.has(uid)) throw Error("Wait for your current purchase to finish.");
  active.add(uid);
  try {
    return await save();
  } finally {
    active.delete(uid);
  }
}
