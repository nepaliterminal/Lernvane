import React, { useEffect, useState } from "react";
import { ArrowRight, Check, Shuffle } from "lucide-react";
import {
  changeTeacherOrder,
  curriculumPeriod,
  currentCurriculumUnits,
  overlappingOrderUnits,
  unitPeriodLabel,
  type CurriculumProfile,
} from "./curriculum";
import { today, uid } from "./model";

export default function TeacherOrderChange({
  profile: p,
  save,
  cancel,
}: {
  profile: CurriculumProfile;
  save: (next: CurriculumProfile) => void;
  cancel: () => void;
}) {
  const day = today();
  const period = curriculumPeriod(p, day);
  const skipped = currentCurriculumUnits(p, day)[0];
  const upcoming = p.units.find(
    (u) =>
      u.id !== skipped?.id &&
      (u.quarter > period.quarter ||
        (u.quarter === period.quarter && u.startWeek > period.week)),
  );
  const [studyingId, setStudyingId] = useState(upcoming?.id ?? "");
  const [deferredId, setDeferredId] = useState(skipped?.id ?? "");
  const [studyingTitle, setStudyingTitle] = useState("");
  const [deferredTitle, setDeferredTitle] = useState("");
  const [studyingWeeks, setStudyingWeeks] = useState(
    upcoming ? upcoming.endWeek - upcoming.startWeek + 1 : 1,
  );
  const [deferredWeeks, setDeferredWeeks] = useState(
    skipped ? skipped.endWeek - skipped.startWeek + 1 : 1,
  );
  const [returnQuarter, setReturnQuarter] = useState(
    Math.min(4, period.quarter + 1),
  );
  const [returnWeek, setReturnWeek] = useState(1);
  const [newIds] = useState(() => [uid(), uid()]);
  const [shareWeeks, setShareWeeks] = useState(false);
  useEffect(() => {
    setShareWeeks(false);
  }, [
    studyingId,
    deferredId,
    studyingTitle,
    deferredTitle,
    studyingWeeks,
    deferredWeeks,
    returnQuarter,
    returnWeek,
  ]);
  let preview: CurriculumProfile | undefined;
  let problem = "";
  try {
    let index = 0;
    preview = changeTeacherOrder(
      p,
      {
        studying: { id: studyingId || undefined, title: studyingTitle },
        deferred: { id: deferredId || undefined, title: deferredTitle },
        studyingWeeks,
        deferredWeeks,
        returnQuarter,
        returnWeek,
        shareWeeks: true,
      },
      day,
      () => newIds[index++],
    );
  } catch (e) {
    problem = (e as Error).message;
  }
  const earlier = preview?.units.find(
    (u) => u.id === preview.orderChange!.studyingId,
  );
  const later = preview?.units.find(
    (u) => u.id === preview.orderChange!.deferredId,
  );
  const overlaps = preview ? overlappingOrderUnits(preview) : [];
  const canSave = !!preview && (!overlaps.length || shareWeeks);
  return (
    <form
      className="panel curriculum-editor curriculum-order-editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (preview && canSave) save(preview);
      }}
    >
      <div className="section-head">
        <h2>
          <Shuffle size={18} /> My teacher changed the order
        </h2>
        <span className="tag">No AI needed</span>
      </div>
      <p className="muted">
        Study the unit your teacher chose now, and keep the skipped unit on your
        schedule for later. You don’t need to edit each unit’s weeks by hand.
      </p>
      <fieldset>
        <legend>What are you learning now?</legend>
        <div className="curriculum-fields">
          <label>
            Unit to study now
            <select
              value={studyingId}
              onChange={(e) => {
                const id = e.target.value;
                setStudyingId(id);
                const u = p.units.find((u) => u.id === id);
                setStudyingWeeks(u ? u.endWeek - u.startWeek + 1 : 1);
              }}
            >
              <option value="">Add a unit by name</option>
              {p.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.title} · {unitPeriodLabel(u)}
                </option>
              ))}
            </select>
          </label>
          {!studyingId && (
            <label>
              Unit name
              <input
                required
                maxLength={300}
                value={studyingTitle}
                onChange={(e) => setStudyingTitle(e.target.value)}
                placeholder="e.g. Unit 5 — Linear equations"
              />
            </label>
          )}
          <label>
            Weeks on this unit
            <input
              type="number"
              required
              min={1}
              max={p.weeksPerQuarter}
              value={studyingWeeks}
              onChange={(e) => setStudyingWeeks(Number(e.target.value))}
            />
          </label>
        </div>
        <p className="small muted">
          Starts in{" "}
          {period.outsideYear
            ? "your current week (set pacing first)"
            : `Quarter ${period.quarter}, week ${period.week}`}
          .{" "}
          {p.currentTopic && "This replaces your current-topic text override."}
        </p>
      </fieldset>
      <fieldset>
        <legend>Bring the skipped unit back later</legend>
        <div className="curriculum-fields">
          <label>
            Skipped unit
            <select
              value={deferredId}
              onChange={(e) => {
                const id = e.target.value;
                setDeferredId(id);
                const u = p.units.find((u) => u.id === id);
                setDeferredWeeks(u ? u.endWeek - u.startWeek + 1 : 1);
              }}
            >
              <option value="">Add a unit by name</option>
              {p.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.title} · {unitPeriodLabel(u)}
                </option>
              ))}
            </select>
          </label>
          {!deferredId && (
            <label>
              Skipped unit name
              <input
                required
                maxLength={300}
                value={deferredTitle}
                onChange={(e) => setDeferredTitle(e.target.value)}
                placeholder="e.g. Unit 4 — Inequalities"
              />
            </label>
          )}
          <label>
            Return quarter
            <select
              value={returnQuarter}
              onChange={(e) => setReturnQuarter(Number(e.target.value))}
            >
              {[1, 2, 3, 4].map((q) => (
                <option key={q} value={q}>
                  Quarter {q}
                </option>
              ))}
            </select>
          </label>
          <label>
            Return week
            <input
              type="number"
              required
              min={1}
              max={p.weeksPerQuarter}
              value={returnWeek}
              onChange={(e) => setReturnWeek(Number(e.target.value))}
            />
          </label>
          <label>
            Weeks on skipped unit
            <input
              type="number"
              required
              min={1}
              max={p.weeksPerQuarter}
              value={deferredWeeks}
              onChange={(e) => setDeferredWeeks(Number(e.target.value))}
            />
          </label>
        </div>
      </fieldset>
      {earlier && later ? (
        <div className="curriculum-order-preview" aria-live="polite">
          <h3>Here’s the new order</h3>
          <p>
            <strong>{earlier.title}</strong>
            <span>
              <ArrowRight size={14} /> {unitPeriodLabel(earlier)}
            </span>
          </p>
          <p>
            <strong>{later.title}</strong>
            <span>
              <ArrowRight size={14} /> {unitPeriodLabel(later)}
            </span>
          </p>
          <small>
            The skipped unit becomes your focus when your selected week reaches
            its new range. Other mapped units and existing Planner sessions stay
            unchanged.
          </small>
        </div>
      ) : (
        <p className="curriculum-order-hint" role="status">
          {problem}
        </p>
      )}
      {overlaps.length > 0 && (
        <div className="curriculum-order-overlap">
          <p>
            <strong>Other topics already use these weeks:</strong>{" "}
            {overlaps
              .map((u) => `${u.title} (${unitPeriodLabel(u)})`)
              .join("; ")}
            . Choose different weeks, or confirm that your class is covering
            these together.
          </p>
          <label>
            <input
              type="checkbox"
              checked={shareWeeks}
              onChange={(e) => setShareWeeks(e.target.checked)}
            />{" "}
            Keep these topics together in this week’s focus
          </label>
        </div>
      )}
      <div className="curriculum-actions">
        <button className="primary" disabled={!canSave}>
          <Check size={16} /> Save teacher’s order
        </button>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
