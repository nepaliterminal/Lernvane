const prefix = (uid) => "cramly:paid-results:" + encodeURIComponent(uid) + ":";
export const resultKey = (uid, id) => prefix(uid) + id;

export function clearPaidResults(storage, uid) {
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (key?.startsWith(prefix(uid))) storage.removeItem(key);
  }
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
  // Write before charging: closing the tab or changing accounts cannot discard paid output.
  const key = resultKey(uid, id);
  const record = { id, output, at: Date.now(), paid: false };
  storage.setItem(key, JSON.stringify(record));
  changed();
  await charge();
  markPaid(storage, uid, id);
  changed();
}
