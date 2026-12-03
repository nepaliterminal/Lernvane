import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import AnswerMarkdown from "../../AnswerMarkdown";
import type { Note } from "../../model";
import StudyVoiceControls from "../../StudyVoiceControls";
import { useStudyNarration } from "../../useStudyNarration";
import { askVoiceTutor, type Turn, type TutorAI } from "./requests";
import { dictate, recognitionAPI } from "./speech";

export default function VoiceTutor({
  ai,
  notes,
  visible,
}: {
  ai: TutorAI;
  notes: Note[];
  visible: boolean;
}) {
  const [noteId, setNoteId] = useState("");
  const [passage, setPassage] = useState("");
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [error, setError] = useState("");
  const reader = useRef<{ text: string; stop?: () => void } | null>(null);
  const mic = useRef<(() => void) | null>(null);
  const active = useRef(false);
  const onScreen = useRef(visible);
  useEffect(() => {
    onScreen.current = visible;
    if (!visible) {
      reader.current?.stop?.();
      reader.current = null;
      mic.current?.();
      setReading(false);
      setListening(false);
    }
  }, [visible]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      reader.current?.stop?.();
      mic.current?.();
    };
  }, []);
  const narration = useStudyNarration();
  const canRead = narration.canRead;
  const recognition = recognitionAPI(window);
  const material = noteId
    ? notes.find((n) => n.id === noteId)?.body || ""
    : passage;
  function stopReading() {
    reader.current?.stop?.();
    reader.current = null;
    setReading(false);
  }
  function speak(text: string) {
    if (!canRead || !text.trim()) return;
    stopReading();
    setReading(true);
    setError("");
    narration.prepare();
    const request: NonNullable<typeof reader.current> = { text };
    reader.current = request;
    request.stop = narration.read(text, 1, (msg) => {
      if (reader.current !== request) return;
      reader.current = null;
      setReading(false);
      if (msg) setError(msg);
    });
  }
  function toggleMic() {
    if (listening) {
      mic.current?.();
      setListening(false);
    } else if (recognition) {
      stopReading();
      setError("");
      setListening(true);
      try {
        mic.current = dictate(
          recognition,
          document.documentElement.lang || navigator.language,
          (words) =>
            setQuestion((q) =>
              [q.trim(), words].filter(Boolean).join(" ").slice(0, 6000),
            ),
          (msg) => {
            setListening(false);
            if (msg) setError(msg);
          },
        );
      } catch {
        setListening(false);
        setError("Dictation could not start. Type your question instead.");
      }
    }
  }
  async function ask() {
    if (busy || listening || !question.trim()) return;
    stopReading();
    setBusy(true);
    setError("");
    if (speakReplies) narration.prepare();
    try {
      const answer = await askVoiceTutor(ai, question, material, turns);
      if (!active.current) return;
      setTurns((old) => [...old, { question, answer }]);
      setQuestion("");
      if (speakReplies && onScreen.current) speak(answer);
    } catch (e) {
      if (active.current)
        setError(
          e instanceof Error
            ? e.message
            : "The tutor could not answer. Try again.",
        );
    } finally {
      if (active.current) setBusy(false);
    }
  }
  return (
    <div>
      <h3>Listen and talk it through</h3>
      <p>
        Read a passage aloud, or discuss it with the tutor. You can always type
        instead of speaking.
      </p>
      {notes.length > 0 && (
        <label className="field">
          Study material
          <select
            value={noteId}
            disabled={busy}
            onChange={(e) => {
              stopReading();
              setNoteId(e.target.value);
            }}
          >
            <option value="">Use my own text</option>
            {notes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        {noteId ? "Selected note" : "Passage (optional)"}
        <textarea
          value={material}
          rows={4}
          maxLength={40000}
          readOnly={!!noteId}
          disabled={busy}
          onChange={(e) => {
            stopReading();
            setPassage(e.target.value);
          }}
        />
      </label>
      {material.length > 40000 && (
        <p className="max-tutor-hint">
          Read aloud uses the whole note. Questions use the first 40,000
          characters.
        </p>
      )}
      {canRead ? (
        <>
          <StudyVoiceControls
            narration={narration}
            disabled={listening || busy}
            onChange={(voice) => {
              const text = reader.current?.text;
              narration.select(voice);
              if (text) speak(text);
            }}
          />
          <div className="row wrap">
            <button
              type="button"
              disabled={!material.trim() || listening || busy}
              onClick={() => speak(material)}
            >
              <Volume2 size={16} />
              Read passage aloud
            </button>
            {reading && (
              <button type="button" onClick={stopReading}>
                <Square size={14} />
                Stop reading
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="max-tutor-hint">
          Read aloud is unavailable in this browser. Tutor replies still appear
          as text.
        </p>
      )}
      {turns.map(({ question, answer }, index) => (
        <div className="answer-block" key={index}>
          <h4 className="max-tutor-text">{question}</h4>
          <AnswerMarkdown>{answer}</AnswerMarkdown>
          {canRead && (
            <button
              type="button"
              disabled={listening || busy}
              aria-label={"Read reply " + (index + 1)}
              onClick={() => speak(answer)}
            >
              Read reply aloud
            </button>
          )}
        </div>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <label className="field">
          Your question
          <textarea
            rows={3}
            maxLength={6000}
            value={question}
            disabled={busy}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about a passage or start a new topic…"
          />
        </label>
        {canRead && (
          <label className="row">
            <input
              type="checkbox"
              checked={speakReplies}
              disabled={busy}
              onChange={(e) => setSpeakReplies(e.target.checked)}
            />
            Read new replies aloud
          </label>
        )}
        <p className="max-tutor-hint">
          {recognition
            ? "Dictation uses your browser’s speech service. Review your words before sending."
            : "Dictation isn’t available in this browser. You can still type a question."}
        </p>
        <div className="row wrap">
          {recognition && (
            <button
              type="button"
              disabled={busy}
              aria-pressed={listening}
              onClick={toggleMic}
            >
              <Mic size={16} />
              {listening ? "Cancel dictation" : "Dictate question"}
            </button>
          )}
          <button
            className="primary"
            disabled={busy || listening || !question.trim()}
          >
            {busy ? "Working…" : "Ask tutor"}
          </button>
        </div>
        <p role="status">
          {listening ? "Listening…" : busy ? "The tutor is replying…" : ""}
        </p>
        {error && <p role="alert">{error}</p>}
      </form>
    </div>
  );
}
