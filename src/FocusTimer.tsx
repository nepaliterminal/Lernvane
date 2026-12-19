import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { idleTimer, timerRemaining, toggleTimer } from "./focus-timer.js";
import { uid, type State } from "./model";

type Timer = NonNullable<State["focusTimer"]>;
export type FocusReward = (
  action: "focus-start" | "focus-finished",
  id: string,
  minutes?: number,
) => Promise<boolean>;

type Props = {
  s: State;
  set: (update: (old: State) => State) => void;
  reward: FocusReward;
  onFocusElapsed: (deadline: number, time: number) => void;
};

// Both screens use the same clock, pending reward request and completion handler.
function useClock({ s, set, reward, onFocusElapsed }: Props) {
  const pendingStart = useRef<string | null>(null);
  const [starting, setStarting] = useState(false);
  const timer: Timer = s.focusTimer ?? idleTimer();
  const { mode, duration, deadline, remainingMs } = timer;
  const [now, setNow] = useState(Date.now);
  const seconds = Math.ceil(timerRemaining(timer, now) / 1000);
  const occupied =
    deadline !== null ||
    timer.planSubject !== undefined ||
    !!timer.rewardId ||
    (remainingMs > 0 && remainingMs < duration * 60_000);

  useEffect(() => {
    if (deadline === null) return;
    let finished = false;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline && !finished) {
        finished = true;
        onFocusElapsed(deadline, time);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deadline, onFocusElapsed]);

  useEffect(
    () => () => {
      pendingStart.current = null;
    },
    [],
  );

  function reset(nextMode: Timer["mode"] = mode, nextDuration = duration) {
    pendingStart.current = null;
    setStarting(false);
    set((old) => ({ ...old, focusTimer: idleTimer(nextMode, nextDuration) }));
  }

  async function toggle(plan?: { subject: string; minutes: number }) {
    if (pendingStart.current || (plan && occupied)) return;
    const next: Timer = plan
      ? { ...idleTimer("focus", plan.minutes), planSubject: plan.subject }
      : timer;
    let rewardId = next.rewardId;
    if (
      next.deadline === null &&
      next.mode === "focus" &&
      (next.remainingMs === 0 || next.remainingMs === next.duration * 60_000) &&
      !rewardId
    ) {
      const id = uid();
      pendingStart.current = id;
      setStarting(true);
      // Starting a new server timer replaces the previous one. Claim that one first.
      const ready =
        !s.pendingFocusReward ||
        (await reward("focus-finished", s.pendingFocusReward));
      if (
        pendingStart.current === id &&
        ready &&
        (await reward("focus-start", id, next.duration))
      )
        rewardId = id;
      if (pendingStart.current !== id) return;
      pendingStart.current = null;
      setStarting(false);
    }
    const time = Date.now();
    setNow(time);
    set((old) =>
      old.focusTimer !== s.focusTimer
        ? old
        : {
            ...old,
            focusTimer: toggleTimer(
              rewardId ? { ...next, rewardId } : next,
              time,
            ),
          },
    );
  }
  return { timer, seconds, starting, occupied, reset, toggle };
}

const Clock = createContext<ReturnType<typeof useClock> | null>(null);

export function FocusTimerProvider({
  children,
  ...props
}: Props & { children: ReactNode }) {
  const clock = useClock(props);
  return <Clock.Provider value={clock}>{children}</Clock.Provider>;
}

export function useFocusTimer() {
  const clock = useContext(Clock);
  if (!clock) throw new Error("Missing focus timer provider");
  return clock;
}
