import React from "react";

// A minute scale with a second hand. The numerals remain legible at every angle.
export function Dial({
  session,
}: {
  session: {
    percent: number;
    duration: number;
    display: string;
    running: boolean;
    paused: boolean;
    done: boolean;
  };
}) {
  const { percent, display, duration, running, paused, done } = session;
  const elapsed = (percent / 100) * duration * 60;
  return (
    <div className="dial">
      <svg viewBox="0 0 224 224" aria-hidden="true">
        {Array.from({ length: 60 }, (_, i) => (
          <path
            key={i}
            d={i % 5 === 0 ? "M112 6V20" : "M112 6V13"}
            stroke={
              i / 60 < percent / 100
                ? "var(--accent)"
                : i % 5 === 0
                  ? "#929793"
                  : "#555854"
            }
            strokeWidth={i % 5 === 0 ? 2.5 : 1.6}
            transform={`rotate(${i * 6} 112 112)`}
          />
        ))}
        <circle
          cx="112"
          cy="13"
          r="5"
          transform={`rotate(${Math.round(elapsed) * 6} 112 112)`}
          fill="var(--accent)"
        />
      </svg>
      <div>
        <strong role="timer">{display}</strong>
        <span>
          {done
            ? "Finished"
            : paused
              ? "Paused"
              : running
                ? "Focusing"
                : "Minutes"}
        </span>
      </div>
    </div>
  );
}
