import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  GraduationCap,
  MessageCircle,
  Trash2,
  NotebookPen,
  Brain,
  Download,
  Lock,
} from "lucide-react";
import { uid, today, mastery } from "./model";
import { AI_LIMITS } from "../docs/ai-policy.js";
import { studioRequest, type StudioTool } from "./studioAI";
import StudioPrivacyNotice from "./StudioPrivacyNotice";
import { countLabel } from "./countLabel";
import {
  AnswerMarkdown,
  useApp,
  subjectName,
  dateLabel,
  Tag,
  Section,
  ProGate,
} from "./WorkspaceUI";
import { downloadNote } from "./workspaceFiles";

function TypingIndicator({ label = "Lernvane is typing" }: { label?: string }) {
  return (
    <div
      className="chat-message assistant typing-indicator"
      role="status"
      aria-label={label}
    >
      <strong aria-hidden="true">Lernvane</strong>
      <span className="typing-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    </div>
  );
}

const studioContextMemory = new Map<string, string>();

export function Studio() {
  const {
    signedIn,
    s,
    set,
    subject,
    pro,
    max,
    notify,
    runAI,
    makeSet,
    remainingAI,
    settings,
    demo,
  } = useApp();
  const [tool, setTool] = useState<StudioTool>("tutor");
  const [noteId, setNoteId] = useState(
    () => studioContextMemory.get(subject) ?? "",
  );
  useEffect(() => {
    setNoteId(studioContextMemory.get(subject) ?? "");
  }, [subject]);
  function chooseNote(next: string) {
    studioContextMemory.set(subject, next);
    setNoteId(next);
  }
  const [message, setMessage] = useState("");
  const [hintMode, setHintMode] = useState(false);
  const [output, setOutput] = useState("");
  const [writingError, setWritingError] = useState<{
    tool: string;
    message: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [chat, setChat] = useState<{ role: string; text: string }[]>([]);
  const chatLog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chatLog.current)
      chatLog.current.scrollTop = chatLog.current.scrollHeight;
  }, [busy, chat, tool]);
  const notes = s.notes.filter(
    (n) => subject === "all" || n.subject === subject,
  );
  const note =
    noteId === "none"
      ? undefined
      : notes.find((n) => n.id === noteId) || notes[0];
  const weak = mastery(s.attempts)
    .filter((t) => t.value < 70)
    .map((t) => t.topic);
  const tools = [
    ["tutor", "AI tutor", MessageCircle],
    ["guide", "Study guides", BookOpen],
    ["summary", "Summarize notes", NotebookPen],
    ["essay", "Essay reviewer", GraduationCap],
    ["practice", "Personalized practice", Brain],
  ] as const;
  async function run() {
    if (busy) return;
    if (!pro && tool !== "tutor") {
      notify("This tool requires Pro.");
      return;
    }
    if (["guide", "summary", "practice"].includes(tool) && !note?.body.trim()) {
      notify("Select a note with study material first.");
      return;
    }
    if (["tutor", "essay"].includes(tool) && !message.trim()) {
      notify(
        tool === "essay"
          ? "Paste your essay to review."
          : "Ask a question to begin.",
      );
      return;
    }
    setBusy(true);
    setOutput("");
    setWritingError(null);
    try {
      if (tool === "practice") {
        await makeSet(note!.body, note!.subject, note!.title, true, note!.id);
      } else {
        const request = studioRequest(
          tool,
          note?.body || "",
          message,
          chat,
          hintMode,
          pro ? weak : [],
        );
        const answer = await runAI(
          request.kind,
          request.context,
          request.message,
        );
        if (tool === "tutor") {
          setChat((c) => [
            ...c,
            { role: "You", text: message },
            { role: "Lernvane", text: answer },
          ]);
          setMessage("");
        } else {
          setOutput(answer);
          if (tool === "guide" || tool === "summary")
            set((old) => ({
              ...old,
              guides: [
                ...old.guides,
                {
                  id: uid(),
                  subject: note!.subject,
                  title:
                    (tool === "summary" ? "Summary: " : "Study guide: ") +
                    note!.title,
                  body: answer,
                  updated: today(),
                },
              ],
            }));
        }
      }
    } catch (e) {
      if (tool === "guide" || tool === "essay")
        setWritingError({ tool, message: (e as Error).message });
      else notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const allowance =
    settings.provider === "cloud"
      ? remainingAI(tool === "practice" ? "quiz" : tool)
      : undefined;
  return (
    <>
      <div className="studio-tools">
        {tools.map(([id, label, Icon]) => (
          <button
            key={id}
            className={tool === id ? "selected" : ""}
            onClick={() => {
              setTool(id);
              setOutput("");
            }}
          >
            <Icon size={19} />
            {label}
            {id !== "tutor" && !pro && <Lock size={13} />}
          </button>
        ))}
      </div>
      <div className="studio-layout">
        <Section
          title={tools.find((t) => t[0] === tool)?.[1] || "AI tutor"}
          action={
            <Tag color="lavender">
              {max
                ? "Max tools"
                : pro
                  ? "Pro tools"
                  : `${AI_LIMITS.free.tutor} messages / day`}
            </Tag>
          }
        >
          {tool === "tutor" || pro ? (
            <>
              <label className="field">
                Study context
                <select
                  value={noteId === "none" ? "none" : note?.id || "none"}
                  onChange={(e) => chooseNote(e.target.value)}
                >
                  <option value="none">No study context (general)</option>
                  {notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              </label>
              {!demo && settings.provider === "cloud" ? (
                <StudioPrivacyNotice />
              ) : (
                <p className="muted small">
                  {demo
                    ? "Create a free account to use Lernvane AI tools."
                    : "Turn on Lernvane AI in Settings to use this tool."}
                </p>
              )}
              {tool === "tutor" && (
                <div className="chat-log" aria-live="polite" ref={chatLog}>
                  {!chat.length && !busy && (
                    <div className="tutor-welcome">
                      <span className="tutor-icon">
                        <MessageCircle size={25} />
                      </span>
                      <h2>What do you want to understand?</h2>
                      <p>
                        Ask for a clearer explanation, a worked example, or a
                        hint to help you get unstuck.
                      </p>
                      <div className="row wrap center">
                        {[
                          "Explain the key ideas simply",
                          "Test my understanding",
                          "Walk me through an example",
                        ].map((t) => (
                          <button
                            key={t}
                            disabled={
                              demo ||
                              !signedIn ||
                              settings.provider === "offline"
                            }
                            onClick={() => setMessage(t)}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {chat.map((c, i) => (
                    <div
                      key={i}
                      className={
                        "chat-message " +
                        (c.role === "You" ? "user" : "assistant")
                      }
                    >
                      <strong>{c.role}</strong>
                      {c.role === "You" ? (
                        <p>{c.text}</p>
                      ) : (
                        <AnswerMarkdown>{c.text}</AnswerMarkdown>
                      )}
                    </div>
                  ))}
                  {busy && <TypingIndicator />}
                </div>
              )}
              {tool === "practice" && (
                <div className="answer-block">
                  <h3>Practice that meets you where you are.</h3>
                  <p>
                    Your recent scores set foundational, standard or advanced
                    difficulty. Topics under 70% receive extra attention.
                  </p>
                  <p>
                    {weak.length
                      ? "Topics to revisit: " + weak.join(", ")
                      : "Complete a quiz to identify weak topics, or start with standard practice."}
                  </p>
                </div>
              )}
              {(tool === "tutor" || tool === "essay") && (
                <label className="field">
                  {tool === "essay"
                    ? "Your essay"
                    : "What are you working through?"}
                  <textarea
                    rows={tool === "essay" ? 12 : 3}
                    value={message}
                    maxLength={12000}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      tool === "essay"
                        ? "Paste your draft here…"
                        : "Ask about a concept or paste a question…"
                    }
                  />
                </label>
              )}
              {tool === "tutor" && (
                <label className="row studio-hint-mode">
                  <input
                    type="checkbox"
                    checked={hintMode}
                    disabled={busy}
                    onChange={(e) => setHintMode(e.target.checked)}
                  />
                  Hint mode
                </label>
              )}
              <div className="toolbar">
                <span className="muted small">
                  {allowance === null
                    ? "No fixed daily cap"
                    : allowance !== undefined
                      ? `${countLabel(allowance, tool === "tutor" ? "message" : "request")} left today`
                      : ""}
                </span>
                <button className="primary" disabled={busy} onClick={run}>
                  <MessageCircle size={16} />
                  {tool === "tutor"
                    ? "Send message"
                    : tool === "practice"
                      ? "Create practice"
                      : tool === "essay"
                        ? "Review essay"
                        : tool === "summary"
                          ? "Summarize note"
                          : "Create study guide"}
                </button>
              </div>
              {output && (
                <div className="ai-output" aria-live="polite">
                  <AnswerMarkdown>{output}</AnswerMarkdown>
                </div>
              )}
              {writingError?.tool === tool && (
                <p className="notice small" role="alert">
                  {writingError.message}
                </p>
              )}
              {busy && tool !== "tutor" && (
                <TypingIndicator label="Lernvane is preparing your response" />
              )}
            </>
          ) : (
            <ProGate title="Study guides and review tools with Pro">
              <span />
            </ProGate>
          )}
        </Section>
        <div>
          <Section title="Using AI with your notes">
            <div className="tip">
              <NotebookPen size={20} />
              <p>
                <strong>Start with your own notes.</strong> The best answers
                begin with your class material.
              </p>
            </div>
            <div className="tip">
              <MessageCircle size={20} />
              <p>
                <strong>Ask a follow-up.</strong> Tell your tutor what’s still
                unclear.
              </p>
            </div>
            <div className="tip">
              <Check size={20} />
              <p>
                <strong>Stay curious.</strong> AI can be wrong. Your sources
                come first.
              </p>
            </div>
          </Section>
          <div className="notice small">
            {max
              ? "Max has no fixed daily AI cap. Shared capacity and burst limits apply."
              : pro
                ? "Pro: 10 study sets, 30 tutor messages, and 5 writing requests per day."
                : "Free: 3 study sets and 10 tutor messages per day. Guests share one Free allowance."}{" "}
            Daily allowances reset at midnight UTC. Local generation uses no
            allowance.
          </div>
        </div>
      </div>
      <Section
        title="Your study guides"
        action={<Tag color="lavender">{max ? "Max" : "Pro"}</Tag>}
      >
        <ProGate>
          {s.guides
            .filter((g) => subject === "all" || g.subject === subject)
            .map((g) => (
              <details className="guide" key={g.id}>
                <summary>
                  {g.title}
                  <span>
                    {subjectName(s, g.subject)} · {dateLabel(g.updated)}
                  </span>
                </summary>
                <div className="ai-output">
                  <AnswerMarkdown>{g.body}</AnswerMarkdown>
                </div>
                <div className="row">
                  <button onClick={() => downloadNote(g)}>
                    <Download size={15} />
                    Export guide
                  </button>
                  <button
                    className="icon-button"
                    aria-label={"Delete " + g.title}
                    onClick={() =>
                      set((old) => ({
                        ...old,
                        guides: old.guides.filter((x) => x.id !== g.id),
                      }))
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </details>
            ))}
          {!s.guides.length && (
            <p className="muted">
              Your generated guides and summaries will be saved here.
            </p>
          )}
        </ProGate>
      </Section>
    </>
  );
}
