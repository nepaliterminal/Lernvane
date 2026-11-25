import { useState } from "react";
import { ListOrdered, PenLine, AudioLines } from "lucide-react";
import type { MaxToolProps } from "../../maxTools";
import WritingTutor from "./WritingTutor";
import VoiceTutor from "./VoiceTutor";
import "./tutors.css";

export const title = "Homework, essay & voice tutors";
const tools = [
  ["homework", "Homework help", ListOrdered],
  ["essay", "Essay grader", PenLine],
  ["voice", "Voice tutor", AudioLines],
] as const;
type Mode = (typeof tools)[number][0];

export default function Tutors(props: MaxToolProps) {
  return (
    <TutorDesk
      key={JSON.stringify([props.user.uid, props.subject])}
      {...props}
    />
  );
}
function TutorDesk({ s, subject, runAI, settings }: MaxToolProps) {
  const [mode, setMode] = useState<Mode>("homework");
  const notes = s.notes.filter(
    (note) =>
      (subject === "all" || note.subject === subject) && note.body.trim(),
  );
  return (
    <div className="max-tutors">
      <div className="row wrap" role="group" aria-label="Choose a tutor">
        {tools.map(([id, label, Icon]) => (
          <button
            type="button"
            key={id}
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
          >
            <Icon size={16} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <p className="max-tutor-hint">
        {settings.provider === "offline"
          ? "Read aloud works without cloud AI. To ask a tutor, choose a cloud provider in Settings."
          : "Asking a tutor sends your question and the study material you include to your selected AI provider."}
      </p>
      <div hidden={mode !== "homework"}>
        <WritingTutor kind="homework" ai={runAI} />
      </div>
      <div hidden={mode !== "essay"}>
        <WritingTutor kind="essay" ai={runAI} />
      </div>
      <div hidden={mode !== "voice"}>
        <VoiceTutor visible={mode === "voice"} notes={notes} ai={runAI} />
      </div>
    </div>
  );
}
