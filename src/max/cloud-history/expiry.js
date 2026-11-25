export function scheduleExpiry(
  exam,
  save,
  now = Date.now,
  timers = globalThis,
) {
  if (!exam || exam.submitted || exam.expired || exam.deadline <= now())
    return () => {};
  let timer;
  function check() {
    const remaining = exam.deadline - now();
    if (remaining <= 0) save();
    else timer = timers.setTimeout(check, Math.min(remaining, 2147483647));
  }
  check();
  return () => timers.clearTimeout(timer);
}

export function scheduleBackup(
  enabled,
  previous,
  exam,
  save,
  delay,
  timers = globalThis,
) {
  if (!enabled) return;
  if (exam?.submitted && !(previous?.submitted && previous.id === exam.id)) {
    save();
    return;
  }
  const timer = timers.setTimeout(save, delay);
  const cancelExpiry = scheduleExpiry(exam, save, Date.now, timers);
  return () => {
    timers.clearTimeout(timer);
    cancelExpiry();
  };
}
