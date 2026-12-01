import { useRef, type CSSProperties, type ReactNode } from "react";
import { Expand, X } from "lucide-react";
import "./focus-room.css";

export default function FocusRoom({
  mode,
  duration,
  seconds,
  subject,
  saveLabel,
  control,
}: {
  mode: "focus" | "break";
  duration: number;
  seconds: number;
  subject?: string;
  saveLabel: string;
  control: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const elapsed = Math.max(0, Math.min(1, 1 - seconds / (duration * 60)));
  const time = [Math.floor(seconds / 60), seconds % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
  return (
    <>
      <button
        className="room-entry"
        ref={trigger}
        onClick={() => dialog.current?.showModal()}
      >
        <Expand size={16} aria-hidden="true" /> Open focus room
      </button>
      <dialog
        ref={dialog}
        className="focus-room"
        aria-labelledby="room-heading"
        onClose={() => trigger.current?.focus()}
      >
        <div className="room-frame">
          <header>
            <span>LERNVANE PRO · FOCUS ROOM</span>
            <button onClick={() => dialog.current?.close()}>
              <X size={16} aria-hidden="true" /> Leave room
            </button>
          </header>
          <div className="room-center">
            <p>
              {duration}-minute {mode === "focus" ? "focus session" : "break"}
            </p>
            <h2 id="room-heading">
              {mode === "focus"
                ? subject || "General study"
                : "Time to recharge"}
            </h2>
            <div
              className="room-dial"
              style={{ "--elapsed": elapsed + "turn" } as CSSProperties}
            >
              <span role="timer" aria-label="Time remaining">
                {time}
              </span>
            </div>
            {control}
            <p className="room-hint" role="status">
              {seconds === 0
                ? "Session complete."
                : "Leaving the room won’t change your timer."}
            </p>
            <p className="room-hint" role="status">
              {saveLabel}
            </p>
          </div>
        </div>
      </dialog>
    </>
  );
}
