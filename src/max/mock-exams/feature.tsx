import { useState } from "react";
import type { MaxToolProps } from "../../maxTools";
import MockExamPanel from "./MockExam";
import Teacher from "./Teacher";
import "./mock-exams.css";

export const title = "Mock exams & teacher mode";

export default function ExamStudio(props: MaxToolProps) {
  return <Studio key={props.user.uid} {...props} />;
}

function Studio(props: MaxToolProps) {
  const [teacher, setTeacher] = useState(false);
  return (
    <div className="mock-studio mock-stack">
      <div className="mock-controls" role="group" aria-label="Practice mode">
        <button aria-pressed={!teacher} onClick={() => setTeacher(false)}>
          Timed mock exam
        </button>
        <button aria-pressed={teacher} onClick={() => setTeacher(true)}>
          Teacher mode
        </button>
      </div>
      <div hidden={teacher}>
        <MockExamPanel {...props} />
      </div>
      <div hidden={!teacher}>
        <Teacher {...props} />
      </div>
    </div>
  );
}
