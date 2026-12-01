import {
  ArrowUpRight,
  GraduationCap,
  NotebookPen,
  Sparkles,
} from "lucide-react";

/** Decorative paper illustration; no example metrics or pretend workspace data. */
export function FocusIllustration() {
  return (
    <div className="focus-illustration" aria-hidden="true">
      <div className="focus-orbit focus-orbit-outer" />
      <div className="focus-orbit focus-orbit-inner" />
      <span className="focus-spark">
        <Sparkles size={22} />
      </span>
      <div className="focus-paper focus-paper-back" />
      <div className="focus-paper focus-paper-front">
        <span className="focus-paper-label">ONE STEP AT A TIME</span>
        <span className="focus-paper-title">
          Learn.
          <br />
          <em>Recall.</em>
          <br />
          Grow.
        </span>
        <span className="focus-paper-line" />
        <span className="focus-paper-line short" />
      </div>
      <span className="focus-bookmark" />
      <span className="focus-illustration-caption">
        a fresh page, every day
      </span>
    </div>
  );
}

export function StudyShortcuts({ go }: { go: (page: string) => void }) {
  return (
    <nav className="study-launchpad" aria-label="Study starting points">
      <button onClick={() => go("Curriculum coach")}>
        <span className="launchpad-icon sage">
          <GraduationCap size={21} aria-hidden="true" />
        </span>
        <span>
          <strong>In step with your class</strong>
          <small>Open curriculum coach</small>
        </span>
        <ArrowUpRight size={18} aria-hidden="true" />
      </button>
      <button onClick={() => go("Notes")}>
        <span className="launchpad-icon lavender">
          <NotebookPen size={20} aria-hidden="true" />
        </span>
        <span>
          <strong>Make space for an idea</strong>
          <small>Write or import notes</small>
        </span>
        <ArrowUpRight size={18} aria-hidden="true" />
      </button>
    </nav>
  );
}
