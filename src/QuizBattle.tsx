import { useEffect, useRef, useState } from "react";
import { Flag, Timer, Trophy } from "lucide-react";
import type { Quiz } from "./model";
import { countLabel } from "./countLabel";
import {
  battleDurationMs,
  battleQuestions,
  battleScore,
  maxBattleQuestions,
  rankRacers,
  type BattleQuestion,
  type Racer,
} from "./quiz-battle.js";
import "./quiz-battle.css";

type Prompt = Omit<BattleQuestion, "answer">;
type Standings = ReturnType<typeof rankRacers>;
type Battle = {
  id: string;
  title: string;
  questionCount: number;
  phase: "ready" | "racing" | "finished" | "expired";
  remainingMs: number;
  questions: Prompt[];
  standings: Standings;
};
type BattleView = { topic: string | null; week: number; battle: Battle | null };
type User = { getIdToken: () => Promise<string> };

async function request(
  user: User,
  classId: string,
  data: object,
  signal?: AbortSignal,
) {
  const token = await user.getIdToken();
  const sentAt = performance.now();
  const response = await fetch("/api/quiz-battle", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ classId, ...data }),
    signal,
  });
  const value = await response.json().catch(() => null);
  if (!response.ok || !value)
    throw Error(
      value?.error ??
        (response.status === 413
          ? "This quiz is too large to post as a battle."
          : "Quiz Battle is unavailable right now."),
    );
  const view = value as BattleView;
  return { view, deadline: sentAt + (view.battle?.remainingMs ?? 0) };
}

function BattleHeader({ topic, demo }: { topic: string; demo?: boolean }) {
  return (
    <header className="battle-banner">
      <Trophy aria-hidden="true" size={24} />
      <div>
        <span className="tiny-caps">
          {demo
            ? "Demo race · Simulated rivals"
            : "This week’s class challenge"}
        </span>
        <h2>Quiz Battle</h2>
        <p>{topic}</p>
      </div>
    </header>
  );
}

function Leaderboard({
  standings,
  total,
  demo,
}: {
  standings: Standings;
  total: number;
  demo?: boolean;
}) {
  const leader = standings[0];
  return (
    <div className="battle-leaderboard">
      <h3>Leaderboard</h3>
      {!leader ? (
        <p className="muted">No scores yet. Grab first place!</p>
      ) : (
        <>
          <p className="battle-leader">
            <Trophy size={16} aria-hidden="true" />
            {standings[1]?.rank === 1
              ? "Tied for first"
              : demo
                ? `${leader.you ? "You win" : leader.nickname + " wins"}!`
                : `${leader.you ? "You’re" : leader.nickname + " is"} in the lead!`}
          </p>
          <ol>
            {standings.map(
              ({ racer, nickname, score, elapsedMs, rank, you }) => (
                <li key={racer} className={you ? "battle-you" : undefined}>
                  <span>
                    #{rank}{" "}
                    <strong>
                      {nickname}
                      {you ? " (you)" : ""}
                    </strong>
                  </span>
                  <span>
                    {score}/{total} · {(elapsedMs / 1000).toFixed(2)}s
                  </span>
                </li>
              ),
            )}
          </ol>
        </>
      )}
    </div>
  );
}

function BattleRound({
  questions,
  deadline,
  busy,
  submit,
  expire,
}: {
  questions: Prompt[];
  deadline: number;
  busy?: boolean;
  submit: (picks: number[]) => void;
  expire?: () => void;
}) {
  const [picks, setPicks] = useState<(number | null)[]>(() =>
    questions.map(() => null),
  );
  const [clock, setClock] = useState(() => performance.now());
  const seconds = Math.max(0, Math.ceil((deadline - clock) / 1000));
  useEffect(() => {
    const interval = window.setInterval(() => setClock(performance.now()), 200);
    return () => window.clearInterval(interval);
  }, []);
  useEffect(() => {
    if (!seconds) expire?.();
  }, [seconds, expire]);
  const index = picks.indexOf(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const current = questions[questionIndex];
  return (
    <form
      className="battle-round"
      onSubmit={(event) => {
        event.preventDefault();
        if (
          !busy &&
          questionIndex + 1 === questions.length &&
          index === -1 &&
          performance.now() < deadline
        )
          submit(picks as number[]);
      }}
    >
      <div className="battle-progress">
        <strong>
          Question {questionIndex + 1} of {questions.length}
        </strong>
        <span role="timer" aria-label="Time remaining">
          <Timer size={17} aria-hidden="true" /> {seconds}s left
        </span>
      </div>
      {!seconds && <p role="status">Time’s up!</p>}
      <fieldset disabled={busy || !seconds}>
        <legend>{current.prompt}</legend>
        {current.options.map((option, i) => (
          <label key={i}>
            <input
              type="radio"
              name="battle-option"
              checked={picks[questionIndex] === i}
              onChange={() =>
                setPicks((old) =>
                  old.map((pick, j) => (questionIndex === j ? i : pick)),
                )
              }
            />
            {option}
          </label>
        ))}
      </fieldset>
      <div className="battle-actions">
        <button
          type="button"
          disabled={busy || questionIndex === 0 || !seconds}
          onClick={() => setQuestionIndex(questionIndex - 1)}
        >
          Back
        </button>
        {questionIndex + 1 < questions.length ? (
          <button
            className="primary"
            type="button"
            disabled={busy || picks[questionIndex] === null || !seconds}
            onClick={() => setQuestionIndex(questionIndex + 1)}
          >
            Next question
          </button>
        ) : (
          <button
            className="primary"
            disabled={busy || index !== -1 || !seconds}
          >
            <Flag size={16} aria-hidden="true" />{" "}
            {busy ? "Submitting…" : "Finish race"}
          </button>
        )}
      </div>
    </form>
  );
}

export function ClassQuizBattle({
  user,
  classId,
  owner,
  topic,
  week,
  quizzes,
}: {
  user: User;
  classId: string;
  owner: boolean;
  topic: string;
  week: number;
  quizzes: Quiz[];
}) {
  const [view, setView] = useState<BattleView>();
  const [deadline, setDeadline] = useState(0);
  const [issue, setIssue] = useState("");
  const [refreshIssue, setRefreshIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState("");
  const [nickname, setNickname] = useState("");
  const version = useRef(0);
  const mutating = useRef(false);

  function show(next: Awaited<ReturnType<typeof request>>) {
    setView(next.view);
    setDeadline(next.deadline);
  }

  useEffect(() => {
    const controller = new AbortController();
    let reading = false;
    async function refresh() {
      if (reading || mutating.current || document.hidden) return;
      reading = true;
      const currentVersion = version.current;
      try {
        const next = await request(
          user,
          classId,
          { action: "view" },
          controller.signal,
        );
        if (!controller.signal.aborted && currentVersion === version.current) {
          show(next);
          setRefreshIssue("");
        }
      } catch (error) {
        if (!controller.signal.aborted && currentVersion === version.current)
          setRefreshIssue((error as Error).message);
      } finally {
        reading = false;
      }
    }
    void refresh();
    const interval = window.setInterval(refresh, 8_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user, classId]);

  async function act(data: object) {
    if (mutating.current) return;
    mutating.current = true;
    version.current++;
    setBusy(true);
    setIssue("");
    try {
      show(await request(user, classId, data));
      setRefreshIssue("");
    } catch (error) {
      setIssue((error as Error).message);
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  }

  const battle = view?.battle;
  const options =
    owner && view && !battle
      ? quizzes.flatMap((quiz) => {
          const questions = battleQuestions(
            quiz.questions.slice(0, maxBattleQuestions),
          );
          const title = quiz.title.trim();
          return questions && title && title.length <= 120
            ? [{ id: quiz.id, title, questions }]
            : [];
        })
      : [];
  const quiz = options.find((item) => item.id === selected);
  return (
    <section className="panel quiz-battle" aria-label="Quiz Battle">
      <BattleHeader topic={view?.topic ?? topic} />
      {issue && <p role="alert">{issue}</p>}
      {refreshIssue && <p role="status">{refreshIssue}</p>}
      {!view ? (
        !refreshIssue && <p role="status">Loading the challenge…</p>
      ) : !view.topic ? (
        <p>No topic is scheduled for this week.</p>
      ) : !battle ? (
        owner ? (
          <form
            className="battle-setup"
            onSubmit={(event) => {
              event.preventDefault();
              if (quiz)
                void act({
                  action: "publish",
                  week,
                  topic,
                  title: quiz.title,
                  questions: quiz.questions,
                });
            }}
          >
            <p>
              Post a quiz that matches this week’s topic. The first{" "}
              {maxBattleQuestions} questions at most will be shared with this
              class. You host; your classmates race.
            </p>
            {options.length ? (
              <>
                <label>
                  Quiz for this topic
                  <select
                    required
                    value={selected}
                    disabled={busy}
                    onChange={(event) => setSelected(event.target.value)}
                  >
                    <option value="">Choose one of your quizzes</option>
                    {options.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} · {countLabel(item.questions.length, "question")}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="primary" disabled={busy || !quiz}>
                  {busy ? "Posting…" : "Post battle"}
                </button>
              </>
            ) : (
              <p className="muted">
                Create a multiple-choice quiz in Quizzes, then come back to post
                it.
              </p>
            )}
          </form>
        ) : (
          <p>
            No battle posted yet. Check back after your class owner picks a
            quiz.
          </p>
        )
      ) : (
        <>
          <p>
            <strong>{battle.title}</strong> · {countLabel(battle.questionCount, "question")} ·{" "}
            {battleDurationMs / 1000}s
          </p>
          {battle.phase === "ready" && !owner && (
            <form
              className="battle-setup"
              onSubmit={(event) => {
                event.preventDefault();
                void act({ action: "start", battleId: battle.id, nickname });
              }}
            >
              <p>
                One shot! Most correct wins. If scores match, faster wins. The
                timer keeps running if you leave the page.
              </p>
              <label>
                Racing nickname (shown to this class)
                <input
                  required
                  maxLength={24}
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder="e.g. SpeedyPanda"
                />
              </label>
              <button className="primary" disabled={busy || !nickname.trim()}>
                <Flag size={16} aria-hidden="true" />{" "}
                {busy ? "Starting…" : "Start race"}
              </button>
            </form>
          )}
          {battle.phase === "racing" && (
            <BattleRound
              key={battle.id}
              questions={battle.questions}
              deadline={deadline}
              busy={busy}
              submit={(picks) =>
                void act({ action: "finish", battleId: battle.id, picks })
              }
            />
          )}
          {battle.phase === "finished" && (
            <p role="status">
              Race finished! Your score is on the leaderboard.
            </p>
          )}
          {battle.phase === "expired" && (
            <p role="status">
              Time’s up! This week’s attempt didn’t make the leaderboard.
            </p>
          )}
          <Leaderboard
            standings={battle.standings}
            total={battle.questionCount}
          />
        </>
      )}
    </section>
  );
}

const demoRivals: Racer[] = [
  {
    racer: "jay",
    nickname: "TurboJay",
    score: 4,
    elapsedMs: 24_500,
    you: false,
  },
  {
    racer: "sam",
    nickname: "FlashSam",
    score: 3,
    elapsedMs: 17_200,
    you: false,
  },
];

export function DemoQuizBattle({ quiz, topic }: { quiz: Quiz; topic: string }) {
  const [started, setStarted] = useState<number>();
  const [entry, setEntry] = useState<Racer>();
  const [expired, setExpired] = useState(false);
  const questions = quiz.questions.slice(0, maxBattleQuestions);
  const standings = rankRacers(entry ? [...demoRivals, entry] : demoRivals);
  return (
    <section className="panel quiz-battle" aria-label="Quiz Battle">
      <BattleHeader topic={topic} demo />
      <p>
        <strong>{quiz.title}</strong> · {countLabel(questions.length, "question")} ·{" "}
        {battleDurationMs / 1000}s
      </p>
      {started === undefined ? (
        <>
          <p>
            Can you beat the sample scores? Most correct wins; the clock breaks
            ties.
          </p>
          <button
            className="primary"
            onClick={() => setStarted(performance.now())}
          >
            <Flag size={16} aria-hidden="true" /> Start demo race
          </button>
        </>
      ) : entry || expired ? (
        <>
          <p role="status">
            {expired
              ? "Time’s up!"
              : `You got ${entry?.score} of ${questions.length} right.`}
          </p>
          <button
            onClick={() => {
              setEntry(undefined);
              setExpired(false);
              setStarted(performance.now());
            }}
          >
            Race again
          </button>
        </>
      ) : (
        <BattleRound
          questions={questions}
          deadline={started + battleDurationMs}
          expire={() => setExpired(true)}
          submit={(picks) => {
            const score = battleScore(questions, picks);
            if (score !== null)
              setEntry({
                racer: "you",
                nickname: "Maya",
                score,
                elapsedMs: Math.floor(performance.now() - started),
                you: true,
              });
          }}
        />
      )}
      <Leaderboard
        standings={standings}
        total={questions.length}
        demo={!!entry}
      />
    </section>
  );
}
