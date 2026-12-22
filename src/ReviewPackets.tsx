import {
  selectablePacketQuestions,
  togglePacketStar,
} from "./packetQuestions";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowRight, FileText, Plus, Upload } from "lucide-react";
import type { Subject } from "./model";
import { uid } from "./model";
import { chapterError, maxPages } from "./max/chapter-scan/limits";
import {
  packetLimit,
  packetTextLimit,
  packetTitleLimit,
  packetTopicLimit,
  validReviewPacket,
} from "./review-packet-schema.js";
import { packetTopics, suggestPacketTopics } from "./reviewPacket";
import type { ReviewPacket } from "./reviewPacket";
import PacketPhoneTransfer, { type PacketPhoneUser } from "./PacketPhoneTransfer";
import "./review-packets.css";

type PacketProps = {
  packets: ReviewPacket[];
  subjects: Subject[];
  defaultSubject?: string | null;
  today: string;
  startAdding?: boolean;
  initialPacketId?: string;
  save: (packet: ReviewPacket) => string | undefined;
  remove: (id: string) => string | undefined;
  openSubjects: () => void;
  phoneUser?: PacketPhoneUser;
};

export default function ReviewPackets({
  packets,
  subjects,
  defaultSubject,
  startAdding, initialPacketId,
  today,
  save,
  remove,
  openSubjects,
  phoneUser,
}: PacketProps) {
  const heading = useId();
  function newPacket(): ReviewPacket | undefined {
    const subject = subjects.find(s => s.id === defaultSubject) ?? subjects[0];
    if (!subject || packets.length >= packetLimit) return;
    return { id: uid(), subject: subject.id, testDate: subject.exam >= today ? subject.exam : "", title: "", text: "", topics: [] };
  }
  const [draft, setDraft] = useState<ReviewPacket | undefined>(() =>
    startAdding ? newPacket() : packets.find(packet => packet.id === initialPacketId)
  );
  const [saved, setSaved] = useState("");
  const [removing, setRemoving] = useState("");
  const sorted = [...packets].sort(
    (a, b) =>
      Number(a.testDate < today) - Number(b.testDate < today) ||
      a.testDate.localeCompare(b.testDate),
  );

  return (
    <section className="panel review-packets" aria-labelledby={heading}>
      <div className="section-head">
        <h2 id={heading}>
          <FileText size={19} aria-hidden="true" /> Review packets
        </h2>
        {!draft && !!subjects.length && (
          <button
            type="button"
            disabled={packets.length >= packetLimit}
            onClick={() => {
              setSaved("");
              setRemoving("");
              setDraft(newPacket());
            }}
          >
            <Plus size={16} aria-hidden="true" /> Add review packet
          </button>
        )}
      </div>
      <p className="muted">
        Add your teacher’s review packet to ground the coach, next-test forecast
        and Lazy mode.
      </p>
      {!subjects.length && (
        <button type="button" onClick={openSubjects}>
          Add a subject first <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}
      {packets.length >= packetLimit && (
        <p className="small muted">Remove an old packet to add another.</p>
      )}
      {saved && <p role="status">{saved}</p>}
      {draft && (
        <PacketEditor
          key={draft.id}
          draft={draft}
          subjects={subjects}
          phoneUser={phoneUser}
          save={(packet) => {
            const issue = save(packet);
            if (issue) return issue;
            setSaved(
              `Saved “${packet.title}”. Use it in the forecast or select it in the coach.`,
            );
            setDraft(undefined);
            return undefined;
          }}
          cancel={() => setDraft(undefined)}
        />
      )}
      {!!sorted.length && !draft && (
        <ul className="review-packet-list">
          {sorted.map((packet) => (
            <li key={packet.id}>
              <div>
                <strong>{packet.title}</strong>
                <p className="small muted">
                  {subjects.find((s) => s.id === packet.subject)?.name} ·{" "}
                  <time dateTime={packet.testDate}>{packet.testDate}</time>
                  {packet.testDate < today ? " · Past test" : ""}
                </p>
              </div>
              <div className="row">
                {removing === packet.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const issue = remove(packet.id);
                        if (issue) {
                          setSaved(issue);
                          return;
                        }
                        setRemoving("");
                        setSaved(`Removed “${packet.title}”.`);
                      }}
                    >
                      Confirm removal
                    </button>
                    <button type="button" onClick={() => setRemoving("")}>
                      Keep packet
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      aria-label={`Edit ${packet.title}`}
                      onClick={() => {
                        setSaved("");
                        setRemoving("");
                        setDraft(packet);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${packet.title}`}
                      onClick={() => setRemoving(packet.id)}
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PacketEditor({
  draft,
  subjects,
  save,
  cancel,
  phoneUser,
}: Pick<PacketProps, "subjects" | "save" | "phoneUser"> & {
  draft: ReviewPacket;
  cancel: () => void;
}) {
  const [title, setTitle] = useState(draft.title);
  const [subject, setSubject] = useState(draft.subject);
  const [testDate, setTestDate] = useState(draft.testDate);
  const [text, setText] = useState(draft.text);
  const [topics, setTopics] = useState(draft.topics.join("\n"));
  const [files, setFiles] = useState<File[]>([]);
  const [phoneActive, setPhoneActive] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const active = useRef<AbortController>();
  useEffect(() => () => active.current?.abort(), []);
  const receivePhotos = useCallback((photos: File[]) => {
    setFiles(photos);
    setError("");
    setStatus("");
  }, []);

  async function read() {
    if (active.current || !files.length) return;
    const ctl = new AbortController();
    active.current = ctl;
    setError("");
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      clearTimeout(timeout);
      if (active.current === ctl) active.current = undefined;
    };
    ctl.signal.addEventListener("abort", stop, { once: true });
    const progress = (message: string) => {
      if (ctl.signal.aborted) return;
      setStatus(message);
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        ctl.abort();
        setStatus("");
        setError("A page took too long. Try a clearer scan or a smaller PDF.");
      }, 120000);
    };
    progress("Opening review packet…");
    try {
      const { scanChapter } = await import("./max/chapter-scan/scan");
      const skipped: number[] = [];
      const result = await scanChapter(
        files,
        ctl.signal,
        progress,
        packetTextLimit,
        { packet: true, skipped: (n) => skipped.push(n) },
      );
      if (ctl.signal.aborted) return;
      setText(result);
      setTopics(suggestPacketTopics(result).join("\n"));
      if (!title.trim())
        setTitle(
          files[0].name.replace(/\.[^.]+$/, "").slice(0, packetTitleLimit),
        );
      setStatus(skipped.length
        ? "No text found on page(s) " + skipped.join(", ") + ". Check those pages and add any missing questions below."
        : "Check the text, stars and topics before saving.");
    } catch (e) {
      if (!ctl.signal.aborted) {
        setError(
          e instanceof Error ? e.message : "Could not read this packet.",
        );
        setStatus("");
      }
    } finally {
      ctl.signal.removeEventListener("abort", stop);
      stop();
    }
  }

  const onScan = !!active.current;
  const cleanedTopics = packetTopics(topics);
  const questions = selectablePacketQuestions(text);
  const count = questions.filter((q) => q.starred).length;
  return (
    <form
      className="review-packet-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (active.current || phoneActive) return;
        const packet = {
          ...draft,
          title: title.trim(),
          subject,
          testDate,
          text: text.trim(),
          topics: cleanedTopics,
        };
        if (!validReviewPacket(packet)) {
          setError(
            `Enter a title, test date, packet text and 1–${packetTopicLimit} topics (${packetTitleLimit} characters each).`,
          );
          return;
        }
        if (!subjects.some((item) => item.id === subject)) {
          setError(
            "This subject was removed. Choose another subject to save your packet.",
          );
          return;
        }
        setError(save(packet) ?? "");
      }}
    >
      <div className="review-packet-fields">
        <label className="field">
          Packet title
          <input
            required
            value={title}
            maxLength={packetTitleLimit}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="field">
          Subject
          <select
            value={subjects.some((item) => item.id === subject) ? subject : ""}
            required
            onChange={(e) => setSubject(e.target.value)}
          >
            <option value="" disabled>
              Choose a subject
            </option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Test date
          <input
            type="date"
            required
            value={testDate}
            onChange={(e) => setTestDate(e.target.value)}
          />
        </label>
      </div>
      <p className="small muted">
        Choose one PDF or up to {maxPages} JPEG, PNG or WebP page photos, or
        paste text below. Draw a clear five-point star beside a question for extra help. Printed English reads best. Files chosen here stay on
        this device; phone photos use a temporary encrypted transfer. Saved text
        is included in workspace backups and shared with the coach only when you ask.
      </p>
      <label className="field">
        Packet files
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
          disabled={onScan || phoneActive}
          onChange={(e) => {
            const chosen = Array.from(e.currentTarget.files ?? []);
            const issue = chosen.length ? chapterError(chosen) : "";
            e.currentTarget.value = "";
            setFiles(issue ? [] : chosen);
            setError(issue);
            setStatus("");
          }}
        />
      </label>
      {phoneUser && (
        <PacketPhoneTransfer
          user={phoneUser}
          disabled={onScan || !!files.length}
          onPhotos={receivePhotos}
          setActive={setPhoneActive}
        />
      )}
      {!!files.length && (
        <ol
          className="review-packet-pages"
          aria-label="Selected files in reading order"
        >
          {files.map((file, i) => (
            <li key={i}>
              {file.name}
              {i > 0 && (
                <button
                  type="button"
                  disabled={onScan}
                  aria-label={`Move page ${i + 1} earlier`}
                  onClick={() => {
                    const next = [...files];
                    [next[i - 1], next[i]] = [next[i], next[i - 1]];
                    setFiles(next);
                  }}
                >
                  Move up
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      <div className="row">
        <button type="button" disabled={!files.length || onScan} onClick={read}>
          <Upload size={16} aria-hidden="true" />{" "}
          {text.trim() ? "Read files and replace text" : "Read packet"}
        </button>
        {!!files.length && !onScan && (
          <button type="button" onClick={() => { setFiles([]); setStatus(""); setError(""); }}>
            Clear files
          </button>
        )}
        {onScan && (
          <button
            type="button"
            onClick={() => {
              active.current?.abort();
              setStatus("Reading canceled.");
            }}
          >
            Cancel reading
          </button>
        )}
      </div>
      <div role="status">{status}</div>
      <label className="field">
        Packet text
        <textarea
          required
          rows={8}
          maxLength={packetTextLimit}
          value={text}
          disabled={onScan}
          placeholder="Review the extracted text or paste the packet here."
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {!!questions.length && (
        <section className="packet-stars" aria-label="Check starred questions">
          <div className="packet-summary-strip" aria-live="polite">
            <span>{questions.length} question{questions.length === 1 ? "" : "s"} detected</span>
            <span>{cleanedTopics.length} topic{cleanedTopics.length === 1 ? "" : "s"}</span>
            <span>★ {count} starred</span>
          </div>
          <p className="small muted">Tap a question to change its star. The coach will start with these. If two questions run together, put each on its own numbered line above.</p>
          <div>
            {questions.map(({line,label,starred}) => (
              <button type="button" key={line} disabled={onScan} aria-pressed={starred}
                onClick={() => {
                  const next = togglePacketStar(text,line);
                  if (next.length > packetTextLimit) {
                    setError("Shorten the packet text to leave room for a star.");
                    return;
                  }
                  setError("");
                  setText(next);
                }}>
                <span aria-hidden="true">{starred ? "★" : "☆"}</span>{label}
              </button>
            ))}
          </div>
          <button type="button" disabled={onScan || !suggestPacketTopics(text).length}
            onClick={() => setTopics(suggestPacketTopics(text).join("\n"))}>
            {topics.trim() ? "Replace topics from text" : "Suggest topics from text"}
          </button>
        </section>
      )}
      <label className="field">
        Test topics (one per line, up to {packetTopicLimit})
        <textarea
          required
          rows={4}
          value={topics}
          disabled={onScan}
          maxLength={packetTopicLimit * (packetTitleLimit + 1)}
          onChange={(e) => setTopics(e.target.value)}
        />
        <span className="small muted">
          Check the suggestions or enter short topics of your own. These drive
          the offline study plans.
        </span>
      </label>
      {error && (
        <p className="curriculum-error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="primary" type="submit" disabled={onScan || phoneActive}>
          Save review packet
        </button>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
