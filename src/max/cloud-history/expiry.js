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
