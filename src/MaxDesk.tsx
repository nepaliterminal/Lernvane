import { useState, type ComponentType } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Cloud,
  FileScan,
  LifeBuoy,
  Mic,
  Sparkles,
  Users,
  Video,
  Youtube,
} from "lucide-react";
import type { MaxToolProps } from "./maxTools";
import "./max.css";

type Feature = {
  title: string;
  default: ComponentType<MaxToolProps>;
  Background?: ComponentType<MaxToolProps>;
};
const features = Object.entries(
  import.meta.glob<Feature>("./max/*/feature.tsx", { eager: true }),
).sort(([, a], [, b]) => a.title.localeCompare(b.title));

function toolMeta(id: string) {
  if (id.includes("tutors"))
    return { Icon: Sparkles, desc: "Step-by-step homework, essay & voice help" };
  if (id.includes("mock-exams"))
    return { Icon: BookOpen, desc: "Mock exams & Teacher Mode worksheets" };
  if (id.includes("chapter-scan"))
    return { Icon: FileScan, desc: "Scan textbook pages & review packets" };
  if (id.includes("study-plan"))
    return { Icon: CalendarDays, desc: "Adaptive schedules & reminders" };
  if (id.includes("lecture-recording"))
    return { Icon: Mic, desc: "Record & transcribe class lectures" };
  if (id.includes("capture"))
    return { Icon: Video, desc: "Analyze hosted audio & video lessons" };
  if (id.includes("youtube"))
    return { Icon: Youtube, desc: "Turn YouTube lessons into study notes" };
  if (id.includes("study-groups"))
    return { Icon: Users, desc: "Shared decks & group study rooms" };
  if (id.includes("cloud-history"))
    return { Icon: Cloud, desc: "Private cloud backups & history" };
  if (id.includes("support"))
    return { Icon: LifeBuoy, desc: "Priority owner support queue" };
  return { Icon: Sparkles, desc: "Open this Max workspace tool" };
}

export function MaxBackground(props: MaxToolProps) {
  return (
    <>
      {features.map(([id, { Background }]) =>
        Background ? <Background key={id} {...props} /> : null,
      )}
    </>
  );
}

export default function MaxDesk(props: MaxToolProps) {
  const [selected, select] = useState("");
  const [visited, setVisited] = useState<string[]>([]);
  function openTool(id: string) {
    if (id === selected) return;
    if (!props.toolExit.canLeave()) return;
    const leavingLecture = selected.includes("lecture-recording");
    select(id);
    setVisited((old) => {
      const base = leavingLecture ? old.filter((v) => v !== selected) : old;
      return id && !base.includes(id) ? [...base, id] : base;
    });
  }
  return (
    <>
      <section className="max-intro">
        <div className="max-intro-head">
          <div>
            <span className="tiny-caps">Lernvane Max</span>
            <h2>Your Max study desk</h2>
            <p>
              No daily cap on text AI · 4/day hosted audio &amp; video analyses ·
              Double crams on study rewards. Shared capacity applies.
            </p>
          </div>
          <button onClick={() => props.go("AI studio")}>
            Open AI studio <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </section>
      {features.length > 0 && (
        <section className="panel max-launcher-panel" aria-label="Max tools">
          <div className="max-launcher-grid" role="group" aria-label="Choose a Max tool">
            {features.map(([id, tool]) => {
              const { Icon, desc } = toolMeta(id);
              const active = selected === id;
              return (
                <button
                  type="button"
                  key={id}
                  className={active ? "max-tool-card active" : "max-tool-card"}
                  aria-pressed={active}
                  onClick={() => openTool(id)}
                >
                  <span className="max-tool-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span className="max-tool-copy">
                    <strong>{tool.title}</strong>
                    <small>{desc}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      {features.map(([id, tool]) =>
        visited.includes(id) ? (
          <div key={id} hidden={selected !== id}>
            <tool.default {...props} />
          </div>
        ) : null,
      )}
    </>
  );
}
