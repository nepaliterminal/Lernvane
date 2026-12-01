import React, { useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  GraduationCap,
  MapPin,
  MessageCircle,
  Plus,
  Send,
  Settings2,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import AnswerMarkdown from "./AnswerMarkdown";
import NextTestForecast from "./NextTestForecast";
import {
  curriculumContext,
  curriculumPeriod,
  curriculumTopic,
  currentCurriculumUnits,
  emptyCurriculum,
  unitPeriodLabel,
  type CurriculumProfile,
  type CurriculumUnit,
} from "./curriculum";
import { validCurriculum } from "./curriculum-schema.js";
import { readStudyFile } from "./studyFile";
import CurriculumScreenshotImport from "./CurriculumScreenshotImport";
import TeacherOrderChange from "./TeacherOrderChange";
import TeachItBack from "./TeachItBack";
import { today, uid } from "./model";
import "./curriculum-coach.css";

type Props = {
  profile?: CurriculumProfile;
  save: (p: CurriculumProfile) => void;
  runAI: (kind: string, context: string, message: string) => Promise<string>;
  allowance: number | null | undefined;
  offline: boolean;
  offlineHint?: string;
  addSession: (title: string) => void;
  sessionTitles: string[];
  openPlanner: () => void;
};
const example = (day: string): CurriculumProfile => ({
  ...emptyCurriculum(day),
  school: "Example High School (fictional)",
  county: "Example County",
  state: "Virginia",
  grade: "9",
  course: "Algebra I",
  quarter: 2,
  week: 3,
  sourceName: "Example Algebra I pacing guide · not an official curriculum",
  material:
    "Example curriculum for trying the coach, not an official school or state guide. Quarter 2, weeks 1–2: slope and rate of change. Weeks 3–4: graphing linear equations in slope-intercept form, interpreting slope and y-intercept in context. Week 5: solving systems of equations.",
  units: [
    {
      id: uid(),
      quarter: 2,
      startWeek: 3,
      endWeek: 4,
      title: "Graphing linear equations",
      detail:
        "Interpret slope and y-intercept. Graph y = mx + b and explain what each part means in a real-world situation.",
    },
  ],
});

export default function CurriculumCoach({
  profile,
  save,
  runAI,
  allowance,
  offline,
  offlineHint = "Turn on Lernvane AI in Settings to use the coach.",
  addSession,
  sessionTitles,
  openPlanner,
}: Props) {
  const day = today();
  const safe = profile && validCurriculum(profile) ? profile : undefined;
  const [editing, setEditing] = useState(!safe);
  const [changingOrder, setChangingOrder] = useState(false);
  const [draft, setDraft] = useState(() => safe ?? emptyCurriculum(day));
  const [chat, setChat] = useState<
    { role: "You" | "Lernvane AI"; text: string }[]
  >([]);
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<"chat" | "teach">("chat");
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [screenshotBusy, setScreenshotBusy] = useState(false);
  const [error, setError] = useState("");
  const [importLabel, setImportLabel] = useState("");
  const questionInput = useRef<HTMLTextAreaElement>(null);
  const p = safe;
  const period = p ? curriculumPeriod(p, day) : null;
  const units = p ? currentCurriculumUnits(p, day) : [];
  const topic = p ? curriculumTopic(p, day) : "";
  const sessionTitle = p ? `Curriculum: ${p.course} — ${topic}` : "";
  const planned = sessionTitles.includes(sessionTitle);
  const deferredUnit = p?.units.find((u) => u.id === p.orderChange?.deferredId);
  const hasMaterial = !!p && !!(p.material.trim() || units.length);
  const update = <K extends keyof CurriculumProfile>(
    key: K,
    value: CurriculumProfile[K],
  ) => setDraft((old) => ({ ...old, [key]: value }));
  async function ask(message = question) {
    if (!p || busy || !message.trim()) return;
    setBusy(true);
    setError("");
    try {
      const context =
        curriculumContext(p, day) +
        "\nRecent conversation (not curriculum evidence):\n" +
        chat
          .slice(-4)
          .map((c) => c.role + ": " + c.text.slice(0, 1000))
          .join("\n");
      const answer = await runAI("curriculum-coach", context, message);
      setChat((old) => [
        ...old,
        { role: "You", text: message },
        { role: "Lernvane AI", text: answer },
      ]);
      setQuestion("");
    } catch (e) {
      setError(
        (e as Error).message || "Could not reach Lernvane AI. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  function edit() {
    setDraft(p ?? emptyCurriculum(day));
    setError("");
    setImportLabel("");
    setEditing(true);
  }
  function unitChange(id: string, patch: Partial<CurriculumUnit>) {
    update(
      "units",
      draft.units.map((u) => (u.id === id ? { ...u, ...patch } : u)),
    );
  }
  return (
    <div className="curriculum-page">
      <section className="curriculum-hero">
        <div>
          <p className="eyebrow">
            <Sparkles size={14} /> A coach that follows your classroom
          </p>
          <h2>
            Your classes.
            <br />
            <em>Your pace.</em>
          </h2>
          <p>
            Bring your curriculum. Tell Lernvane where you are.
            <br />
            Make this week’s learning a little clearer.
          </p>
          {!p ? (
            <button
              onClick={() => {
                setDraft(example(day));
                setError("");
                setEditing(true);
              }}
            >
              <BookOpen size={16} /> Try an example
            </button>
          ) : (
            <button onClick={edit} disabled={busy || editing || changingOrder}>
              <Settings2 size={16} /> Edit curriculum & pacing
            </button>
          )}
        </div>
        <div className="curriculum-period">
          <span className="curriculum-period-icon">
            <CalendarDays size={25} />
          </span>
          <span>{p ? p.course : "Built around your school week"}</span>
          <strong>
            {period && !period.outsideYear
              ? `Quarter ${period.quarter}`
              : "Your next step"}
          </strong>
          <span>
            {period
              ? period.outsideYear
                ? period.label
                : `Week ${period.week} of ${p!.weeksPerQuarter}`
              : "School → curriculum → study plan"}
          </span>
          {period && !period.outsideYear && <small>{period.label}</small>}
        </div>
      </section>

      {p && !editing && !changingOrder && (
        <NextTestForecast profile={p} today={day} />
      )}

      {editing && (
        <form
          className="panel curriculum-editor"
          onSubmit={(e) => {
            e.preventDefault();
            if (busy || importing || screenshotBusy) return;
            const location = draft[draft.scope].trim();
            if (!location || !draft.grade.trim() || !draft.course.trim()) {
              setError(
                "Add your selected school/county/state, grade and course.",
              );
              return;
            }
            const next = { ...draft };
            if (
              next.orderChange &&
              ![next.orderChange.studyingId, next.orderChange.deferredId].every(
                (id) => next.units.some((u) => u.id === id),
              )
            )
              delete next.orderChange;
            if (!validCurriculum(next)) {
              setError(
                "Check your dates and week ranges. Every unit must fit within your quarter length.",
              );
              return;
            }
            save(next);
            setEditing(false);
            setChat([]);
            setError("");
          }}
        >
          <div className="section-head">
            <h2>
              {p ? "Update your learning context" : "Let’s meet your classroom"}
            </h2>
            <span className="tag">Saved in your workspace</span>
          </div>
          <p className="muted">
            Use your school’s syllabus, district pacing guide, or state
            standards. Lernvane uses what you share; it doesn’t automatically look
            up your school.
          </p>
          <fieldset disabled={importing || busy}>
            <legend>1. Your classroom</legend>
            <div className="curriculum-fields">
              <label>
                Align to
                <select
                  value={draft.scope}
                  onChange={(e) =>
                    update(
                      "scope",
                      e.target.value as CurriculumProfile["scope"],
                    )
                  }
                >
                  <option value="school">School curriculum</option>
                  <option value="county">County / district curriculum</option>
                  <option value="state">State / region curriculum</option>
                </select>
              </label>
              <label>
                School
                <input
                  maxLength={300}
                  value={draft.school}
                  onChange={(e) => update("school", e.target.value)}
                  placeholder="Your school name"
                  required={draft.scope === "school"}
                />
              </label>
              <label>
                County / district
                <input
                  maxLength={300}
                  value={draft.county}
                  onChange={(e) => update("county", e.target.value)}
                  placeholder="Your county or district"
                  required={draft.scope === "county"}
                />
              </label>
              <label>
                State / region
                <input
                  maxLength={300}
                  value={draft.state}
                  onChange={(e) => update("state", e.target.value)}
                  placeholder="e.g. Virginia"
                  required={draft.scope === "state"}
                />
              </label>
              <label>
                Grade / year
                <input
                  required
                  maxLength={300}
                  value={draft.grade}
                  onChange={(e) => update("grade", e.target.value)}
                  placeholder="e.g. 9"
                />
              </label>
              <label>
                Course
                <input
                  required
                  maxLength={300}
                  value={draft.course}
                  onChange={(e) => update("course", e.target.value)}
                  placeholder="e.g. Algebra I"
                />
              </label>
            </div>
          </fieldset>
          <fieldset disabled={importing || busy}>
            <legend>2. Where are you now?</legend>
            <div className="curriculum-fields">
              <label>
                Pacing
                <select
                  value={draft.automatic ? "auto" : "manual"}
                  onChange={(e) =>
                    update("automatic", e.target.value === "auto")
                  }
                >
                  <option value="manual">I’ll set my quarter and week</option>
                  <option value="auto">Estimate from school-year start</option>
                </select>
              </label>
              <label>
                Weeks per quarter
                <input
                  type="number"
                  min={1}
                  max={16}
                  required
                  value={draft.weeksPerQuarter}
                  onChange={(e) =>
                    update("weeksPerQuarter", Number(e.target.value))
                  }
                />
              </label>
              {draft.automatic ? (
                <label>
                  First day of school
                  <input
                    type="date"
                    required
                    value={draft.yearStart}
                    onChange={(e) => update("yearStart", e.target.value)}
                  />
                </label>
              ) : (
                <>
                  <label>
                    Current quarter
                    <select
                      value={draft.quarter}
                      onChange={(e) =>
                        update("quarter", Number(e.target.value))
                      }
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          Quarter {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Week in this quarter
                    <input
                      type="number"
                      min={1}
                      max={draft.weeksPerQuarter}
                      required
                      value={draft.week}
                      onChange={(e) => update("week", Number(e.target.value))}
                    />
                  </label>
                </>
              )}
            </div>
            <p className="small muted">
              Calendar estimates use consecutive weeks, not holidays or school
              breaks. Set pacing yourself whenever your class is ahead or
              behind.
            </p>
            <label>
              What are you learning right now?{" "}
              <span className="muted">(optional override)</span>
              <input
                maxLength={300}
                value={draft.currentTopic}
                onChange={(e) => update("currentTopic", e.target.value)}
                placeholder="e.g. We’re a week behind, working on slope"
              />
            </label>
          </fieldset>
          <fieldset disabled={importing || busy}>
            <legend>3. Teach your coach the curriculum</legend>
            <div className="curriculum-fields">
              <label>
                Source name
                <input
                  maxLength={300}
                  value={draft.sourceName}
                  onChange={(e) => update("sourceName", e.target.value)}
                  placeholder="e.g. District Algebra I pacing guide"
                />
              </label>
              <label>
                Source link <span className="muted">(reference only)</span>
                <input
                  type="url"
                  pattern="https?://.*"
                  maxLength={2000}
                  value={draft.sourceUrl}
                  onChange={(e) => update("sourceUrl", e.target.value)}
                  placeholder="https://school.edu/curriculum"
                />
              </label>
            </div>
            <label>
              Curriculum / syllabus text
              <textarea
                rows={6}
                maxLength={40000}
                value={draft.material}
                onChange={(e) => update("material", e.target.value)}
                placeholder="Paste your course outline, weekly pacing guide, standards or teacher’s syllabus here…"
              />
            </label>
            <div className="curriculum-import">
              <label className="button">
                <Upload size={15} /> Import syllabus
                <input
                  type="file"
                  accept=".txt,.md,.pdf"
                  disabled={screenshotBusy}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setImporting(true);
                    setError("");
                    try {
                      const text = await readStudyFile(file, {
                        pages: 100,
                        characters: 40000,
                      });
                      if (!text.trim())
                        throw Error(
                          "This file is empty. Paste or import curriculum text.",
                        );
                      setDraft((old) => ({
                        ...old,
                        material: text,
                        sourceName: old.sourceName || file.name.slice(0, 300),
                      }));
                      setImportLabel(`Imported ${file.name}`);
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setImporting(false);
                    }
                  }}
                />
              </label>
              <span className="small muted">
                {importing
                  ? "Reading on this device…"
                  : importLabel ||
                    "TXT, Markdown or text-based PDF · up to 10 MB"}
              </span>
            </div>
            <p className="small muted">
              Import replaces the text above. Links aren’t fetched. Files are
              read on your device; curriculum and messages are sent to Lernvane’s
              AI provider only when you ask the coach.
            </p>
            <CurriculumScreenshotImport
              draft={draft}
              apply={setDraft}
              disabled={busy || importing}
              onBusy={setScreenshotBusy}
            />
          </fieldset>
          <fieldset disabled={busy || importing}>
            <legend>
              4. Map topics to weeks <span className="muted">(optional)</span>
            </legend>
            <p className="small muted">
              Add your teacher’s pacing to get a matching topic and a local
              study plan, even without AI.
            </p>
            <div className="curriculum-unit-list">
              {draft.units.map((u, i) => (
                <div className="curriculum-unit-editor" key={u.id}>
                  <label>
                    Topic {i + 1}
                    <input
                      required
                      maxLength={300}
                      value={u.title}
                      onChange={(e) =>
                        unitChange(u.id, { title: e.target.value })
                      }
                      placeholder="e.g. Graphing linear equations"
                    />
                  </label>
                  <div className="curriculum-unit-range">
                    <label>
                      Quarter
                      <select
                        value={u.quarter}
                        onChange={(e) =>
                          unitChange(u.id, { quarter: Number(e.target.value) })
                        }
                      >
                        {[1, 2, 3, 4].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      From week
                      <input
                        type="number"
                        required
                        min={1}
                        max={draft.weeksPerQuarter}
                        value={u.startWeek}
                        onChange={(e) =>
                          unitChange(u.id, {
                            startWeek: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      To week
                      <input
                        type="number"
                        required
                        min={u.startWeek}
                        max={draft.weeksPerQuarter}
                        value={u.endWeek}
                        onChange={(e) =>
                          unitChange(u.id, { endWeek: Number(e.target.value) })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Remove topic ${i + 1}`}
                      onClick={() =>
                        update(
                          "units",
                          draft.units.filter((x) => x.id !== u.id),
                        )
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <label>
                    Learning objectives
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={u.detail}
                      onChange={(e) =>
                        unitChange(u.id, { detail: e.target.value })
                      }
                      placeholder="What should you be able to explain or do?"
                    />
                  </label>
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={draft.units.length >= 60}
              onClick={() =>
                update("units", [
                  ...draft.units,
                  {
                    id: uid(),
                    title: "",
                    detail: "",
                    quarter: draft.quarter,
                    startWeek: Math.min(draft.week, draft.weeksPerQuarter),
                    endWeek: Math.min(draft.week, draft.weeksPerQuarter),
                  },
                ])
              }
            >
              <Plus size={15} /> Add a topic
            </button>
          </fieldset>
          {error && (
            <p className="curriculum-error" role="alert">
              {error}
            </p>
          )}
          <div className="curriculum-actions">
            <button
              className="primary"
              disabled={busy || importing || screenshotBusy}
            >
              <Check size={16} /> Save curriculum
            </button>
            {p && (
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setError("");
                }}
                disabled={importing || screenshotBusy}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {p && changingOrder && (
        <TeacherOrderChange
          profile={p}
          cancel={() => setChangingOrder(false)}
          save={(next) => {
            save(next);
            setChangingOrder(false);
            setChat([]);
            setError("");
          }}
        />
      )}

      {p && (
        <div className="curriculum-layout" hidden={editing || changingOrder}>
          <aside className="curriculum-brief">
            <section className="panel">
              <p className="eyebrow">
                <MapPin size={14} /> Your classroom
              </p>
              <h3>{p[p.scope]}</h3>
              <p className="muted">
                {[p.scope !== "state" && p.state, `Grade ${p.grade}`, p.course]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div className="curriculum-source">
                <BookOpen size={17} />
                <div>
                  <strong>
                    {hasMaterial
                      ? "Using your shared curriculum"
                      : "General guidance only"}
                  </strong>
                  <p>{p.sourceName || "No source named"}</p>
                  {p.sourceUrl && (
                    <a href={p.sourceUrl} target="_blank" rel="noreferrer">
                      Open reference source ↗
                    </a>
                  )}
                </div>
              </div>
              <p className="small muted">
                Student-provided, not independently verified.{" "}
                {hasMaterial
                  ? "Your teacher’s latest guidance comes first."
                  : "Add a syllabus or mapped topic for grounded guidance."}
              </p>
            </section>
            <section className="panel curriculum-plan">
              <p className="eyebrow">This week’s focus</p>
              <h3>{topic || "Let’s find your focus"}</h3>
              <button
                className="curriculum-order-button"
                onClick={() => setChangingOrder(true)}
                disabled={busy}
              >
                <Shuffle size={15} /> My teacher changed the order
              </button>
              {deferredUnit && (
                <div className="curriculum-order-note">
                  <strong>Saved teacher’s order</strong>
                  <p>
                    {deferredUnit.title} is scheduled for{" "}
                    {unitPeriodLabel(deferredUnit).toLowerCase()}.
                  </p>
                </div>
              )}
              {p.currentTopic && (
                <span className="tag">Your topic override</span>
              )}
              {!p.currentTopic &&
                units.map(
                  (u) =>
                    u.detail && (
                      <p key={u.id} className="muted">
                        {u.detail}
                      </p>
                    ),
                )}
              {topic ? (
                <>
                  <p className="small muted">
                    A local 25-minute routine for your selected topic, not an
                    AI-generated lesson.
                  </p>
                  <ol className="curriculum-routine">
                    <li>
                      <strong>5 min · Recall</strong>
                      <span>
                        Write what you remember about {topic} without your
                        notes.
                      </span>
                    </li>
                    <li>
                      <strong>15 min · Practice</strong>
                      <span>
                        Work through examples from your class materials. Explain
                        each step.
                      </span>
                    </li>
                    <li>
                      <strong>5 min · Check</strong>
                      <span>
                        Compare with your notes. Write one question about what’s
                        still unclear.
                      </span>
                    </li>
                  </ol>
                  <button
                    onClick={() => {
                      addSession(sessionTitle);
                    }}
                    disabled={planned}
                  >
                    <CalendarDays size={16} />
                    {planned ? "Session added" : "Add session to planner"}
                  </button>
                  {planned && (
                    <button
                      className="curriculum-text-button"
                      onClick={openPlanner}
                    >
                      Open planner <ArrowRight size={14} />
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p className="muted">
                    {period?.outsideYear
                      ? "Set your current quarter and week to resume."
                      : "Map a topic to this week, tell us what your class is learning, or ask the coach to help interpret your syllabus."}
                  </p>
                  <button onClick={edit}>
                    Update this week <ArrowRight size={15} />
                  </button>
                </>
              )}
            </section>
          </aside>
          <section
            className="panel curriculum-chat"
            aria-labelledby="curriculum-chat-title"
          >
            <div className="section-head">
              <h2 id="curriculum-chat-title">
                <Sparkles size={19} /> Your curriculum coach
              </h2>
              <span className="tag">Lernvane AI</span>
            </div>
            <p className="small muted">
              {allowance === null
                ? "No daily tutor cap"
                : allowance === undefined
                  ? "Uses your shared AI tutor allowance"
                  : `${allowance} shared tutor messages left today`}
              .{" "}
              {offline
                ? offlineHint
                : "Answers use your saved curriculum and pacing."}
            </p>
            {import.meta.env.DEV && (
              <p className="curriculum-dev-note">
                Development preview: live answers require the configured Lernvane
                AI server. Curriculum setup and local study plans work without
                it.
              </p>
            )}
            <div className="curriculum-mode" role="group" aria-label="Coach mode">
              <button
                type="button"
                aria-pressed={mode === "chat"}
                onClick={() => setMode("chat")}
              >
                <MessageCircle size={16} /> Ask the coach
              </button>
              <button
                type="button"
                aria-pressed={mode === "teach"}
                onClick={() => setMode("teach")}
              >
                <BookOpen size={16} /> Teach it back
              </button>
            </div>
            <div hidden={mode !== "teach"}>
              <TeachItBack
                key={JSON.stringify([p.course, period?.quarter, period?.week, topic])}
                topic={topic}
                context={() =>
                  `Selected topic: ${JSON.stringify(topic)}\n${curriculumContext(p, day)}`
                }
                runAI={runAI}
                unavailable={offline || allowance === 0}
                editCurriculum={edit}
              />
            </div>
            <div
              className="curriculum-conversation"
              role="log"
              aria-label="Curriculum coach conversation"
              aria-busy={busy}
              hidden={mode !== "chat"}
            >
              {!chat.length && (
                <div className="curriculum-chat-welcome">
                  <span>
                    <GraduationCap size={32} />
                  </span>
                  <h3>What are we learning this week?</h3>
                  <p>
                    I’ll use your course, quarter and shared curriculum to help
                    you understand what’s next.
                  </p>
                  <div className="curriculum-prompts">
                    {[
                      "Make a study plan for this week",
                      "Explain my current topic step by step",
                      "Quiz me on this week’s learning",
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        disabled={busy || offline || allowance === 0}
                        onClick={() => {
                          setQuestion(prompt);
                          questionInput.current?.focus();
                        }}
                      >
                        {prompt}
                        <ArrowRight size={14} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {chat.map((c, i) => (
                <article
                  className={`curriculum-message ${c.role === "You" ? "from-student" : "from-coach"}`}
                  key={i}
                >
                  <strong>{c.role}</strong>
                  <AnswerMarkdown>{c.text}</AnswerMarkdown>
                </article>
              ))}
              {busy && (
                <p role="status">
                  Reading your curriculum and building an answer…
                </p>
              )}
            </div>
            {mode === "chat" && error && (
              <p className="curriculum-error" role="alert">
                {error} Your curriculum is still saved; you can retry.
              </p>
            )}
            <form
              className="curriculum-composer"
              hidden={mode !== "chat"}
              onSubmit={(e) => {
                e.preventDefault();
                void ask();
              }}
            >
              <label htmlFor="curriculum-question">
                Tell your coach what you need
              </label>
              <textarea
                id="curriculum-question"
                ref={questionInput}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={12000}
                rows={3}
                placeholder="We’re in quarter 2, week 3. Help me understand slope…"
                disabled={busy}
              />
              <div>
                <span className="small muted">
                  For a lasting pacing change, edit your curriculum above.
                </span>
                <button
                  className="primary"
                  disabled={
                    busy || offline || allowance === 0 || !question.trim()
                  }
                >
                  <Send size={15} /> Ask coach
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
