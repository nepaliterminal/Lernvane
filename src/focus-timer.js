import { localDay } from "./learning.js";

export function idleTimer(mode = "focus", duration = 25) {
  return { mode, duration, remainingMs: duration * 60_000, deadline: null };
}

export function timerRemaining(timer, now) {
  return timer.deadline === null
    ? timer.remainingMs
    : Math.max(0, timer.deadline - now);
}

export function toggleTimer(timer, now) {
  if (timer.deadline === null) {
    return {
      ...timer,
      deadline: now + (timer.remainingMs || timer.duration * 60_000),
    };
  }
  const remainingMs = timerRemaining(timer, now);
  // If time just ran out, let completion credit the session instead of pausing it.
  return remainingMs ? { ...timer, remainingMs, deadline: null } : timer;
}

export function finishTimer(state, deadline, now) {
  const timer = state.focusTimer;
  if (
    !timer ||
    deadline === null ||
    timer.deadline !== deadline ||
    now < deadline
  )
    return state;
  const { rewardId, planSubject, ...finished } = timer;
  return {
    ...state,
    ...(timer.mode === "focus" && rewardId
      ? { pendingFocusReward: rewardId }
      : {}),
    focusTimer: { ...finished, deadline: null, remainingMs: 0 },
    sessions:
      timer.mode === "focus"
        ? [
            ...state.sessions,
            {
              id: "timer:" + deadline,
              date: localDay(new Date(deadline)),
              minutes: timer.duration,
            },
          ]
        : state.sessions,
  };
}

export function withoutTimer({ focusTimer, pendingFocusReward, ...studyData }) {
  return studyData;
}
