import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, Layers, Plus, Users } from "lucide-react";
import type { MaxToolProps } from "../../maxTools";
import { countLabel } from "../../countLabel";
import "./groups.css";

export const title = "Study groups";
type Summary = { id: string; name: string };
type Group = {
  name: string;
  owner: boolean;
  invite: string | null;
  members: { nickname: string; me: boolean }[];
  decks: {
    id: string;
    title: string;
    author: string;
    count: number;
    total: number;
  }[];
};
type Deck = {
  title: string;
  mine: boolean;
  cards: { front: string; back: string }[];
  questions: { prompt: string; options: string[] }[];
  scores: { nickname: string; correct: number; me: boolean }[];
};
type Page =
  | { kind: "list"; groups: Summary[] }
  | { kind: "group"; id: string; group: Group }
  | {
      kind: "deck";
      id: string;
      deckId: string;
      deck: Deck;
      owner: boolean;
      groupName: string;
    };
class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(
  user: MaxToolProps["user"],
  data: Record<string, unknown>,
): Promise<T> {
  const token = await user.getIdToken();
  const r = await fetch("/api/study-groups", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(data),
  });
  const result = await r.json().catch(() => ({}));
  if (!r.ok)
    throw new ApiError(
      r.status,
      result.error || "Could not load study groups.",
    );
  return result;
}
export default function StudyGroups(props: MaxToolProps) {
  return <Groups key={props.user.uid} {...props} />;
}
function Groups({ s, subject, user, notify }: MaxToolProps) {
  const [page, setPage] = useState<Page | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const active = useRef(false),
    locked = useRef(false);
  const [mode, setMode] = useState<"create" | "join">("create");
  const [nickname, setNickname] = useState(""),
    [groupName, setGroupName] = useState(""),
    [code, setCode] = useState("");
  const [subjectId, setSubjectId] = useState(
    subject === "all" ? (s.subjects[0]?.id ?? "") : subject,
  );
  const [batch, setBatch] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  async function doWork(work: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      if (active.current) {
        if (e instanceof ApiError && [401, 403, 404].includes(e.status))
          setPage(null);
        setError(
          e instanceof Error ? e.message : "Could not reach study groups.",
        );
      }
    } finally {
      locked.current = false;
      if (active.current) setBusy(false);
    }
  }
  function show(p: Page) {
    if (!active.current) return;
    setPage(p);
    setConfirm(false);
    setAnswers({});
  }
  async function list() {
    const { groups } = await request<{ groups: Summary[] }>(user, {
      action: "list",
    });
    show({ kind: "list", groups });
  }
  async function openGroup(id: string) {
    const group = await request<Group>(user, { action: "group", groupId: id });
    show({ kind: "group", id, group });
  }
  useEffect(() => {
    active.current = true;
    void doWork(list);
    return () => {
      active.current = false;
    };
  }, []);

  const deckSubject = s.subjects.find((v) => v.id === subjectId);
  const subjectCards = s.cards.filter((v) => v.subject === subjectId);
  const batchIndex = Math.min(
    batch,
    Math.max(0, Math.ceil(subjectCards.length / 50) - 1),
  );
  const shareCards = subjectCards.slice(batchIndex * 50, (batchIndex + 1) * 50);
  const deckTitle =
    (deckSubject?.name ?? "Shared deck").slice(0, 65) +
    (subjectCards.length > 50 ? " · Set " + (batchIndex + 1) : "");
  return (
    <section className="study-groups" aria-label="Study groups">
      <fieldset disabled={busy} aria-busy={busy}>
        {page?.kind === "list" && (
          <>
            <div className="sg-intro">
              <Users aria-hidden="true" />
              <div>
                <h2>Study groups</h2>
                <p>
                  Invite friends on Max to share flashcards and compare quiz
                  scores.
                </p>
              </div>
            </div>
            <section className="panel">
              <h3>Your groups</h3>
              {page.groups.length ? (
                <div className="sg-list">
                  {page.groups.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => doWork(() => openGroup(g.id))}
                    >
                      <Users size={16} />
                      {g.name}
                    </button>
                  ))}
                </div>
              ) : (
                <p>
                  No groups yet. Start one or join with a friend’s invite code.
                </p>
              )}
            </section>
            <section className="panel">
              <div className="sg-row">
                {(["create", "join"] as const).map((m) => (
                  <button
                    key={m}
                    aria-pressed={mode === m}
                    className={mode === m ? "selected" : ""}
                    onClick={() => {
                      setMode(m);
                      setError("");
                    }}
                  >
                    {m === "create" ? "Create a group" : "Join a group"}
                  </button>
                ))}
              </div>
              <form
                className="sg-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void doWork(async () => {
                    const { groupId } = await request<{ groupId: string }>(
                      user,
                      { action: mode, nickname, name: groupName, code },
                    );
                    setGroupName("");
                    setCode("");
                    await openGroup(groupId);
                  });
                }}
              >
                <label>
                  Your group nickname
                  <input
                    required
                    maxLength={32}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="What friends will see"
                  />
                </label>
                {mode === "create" ? (
                  <label>
                    Group name
                    <input
                      required
                      maxLength={60}
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      placeholder="Thursday study club"
                    />
                  </label>
                ) : (
                  <label>
                    Invite code
                    <input
                      required
                      maxLength={32}
                      autoCapitalize="characters"
                      spellCheck={false}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="From the group owner"
                    />
                  </label>
                )}
                <button className="primary" type="submit">
                  {mode === "create" ? "Create group" : "Join with code"}
                </button>
              </form>
            </section>
          </>
        )}
        {page?.kind === "group" && (
          <>
            <button onClick={() => doWork(list)}>
              <ArrowLeft size={16} /> All groups
            </button>
            <div className="sg-intro">
              <Users aria-hidden="true" />
              <div>
                <span className="eyebrow">Study group</span>
                <h2>{page.group.name}</h2>
                <p>
                  {page.group.members.length}{" "}
                  {page.group.members.length === 1 ? "member" : "members"} ·{" "}
                  {page.group.members
                    .map((m) => m.nickname + (m.me ? " (you)" : ""))
                    .join(", ")}
                </p>
              </div>
            </div>
            {page.group.invite && (
              <div className="panel">
                <h3>Invite friends</h3>
                <p>Friends with Max can enter this code under Join a group.</p>
                <div className="sg-row">
                  <code>{page.group.invite}</code>
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(page.group.invite!);
                        notify("Invite code copied.");
                      } catch {
                        notify("Select and copy the code above.");
                      }
                    }}
                  >
                    <Copy size={16} /> Copy code
                  </button>
                </div>
              </div>
            )}
            <section className="panel">
              <div className="sg-row">
                <h3>Shared decks</h3>
                <button onClick={() => doWork(() => openGroup(page.id))}>
                  Refresh
                </button>
              </div>
              {page.group.decks.length ? (
                <div className="sg-list">
                  {page.group.decks.map((d) => (
                    <button
                      key={d.id}
                      onClick={() =>
                        doWork(async () => {
                          const deck = await request<Deck>(user, {
                            action: "deck",
                            groupId: page.id,
                            deckId: d.id,
                          });
                          show({
                            kind: "deck",
                            id: page.id,
                            deckId: d.id,
                            deck,
                            owner: page.group.owner,
                            groupName: page.group.name,
                          });
                        })
                      }
                    >
                      <Layers size={18} />
                      <span>
                        {d.title}
                        <small>
                          {countLabel(d.count, "card")} · {countLabel(d.total, "quiz question")} ·{" "}
                          {d.author}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p>
                  No decks shared yet. Add one below to start studying together.
                </p>
              )}
            </section>
            <section className="panel">
              <h3>Share flashcards</h3>
              <p>
                Share a copy of one subject’s cards. Notes and study progress
                stay private.
              </p>
              <div className="sg-form">
                <label>
                  Subject
                  <select
                    value={subjectId}
                    onChange={(e) => {
                      setSubjectId(e.target.value);
                      setBatch(0);
                    }}
                  >
                    <option value="">Choose a subject</option>
                    {s.subjects.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </label>
                {subjectCards.length > 50 && (
                  <label>
                    Cards to share
                    <select
                      value={batchIndex}
                      onChange={(e) => setBatch(Number(e.target.value))}
                    >
                      {Array.from(
                        { length: Math.ceil(subjectCards.length / 50) },
                        (_, i) => (
                          <option key={i} value={i}>
                            Cards {i * 50 + 1}–
                            {Math.min((i + 1) * 50, subjectCards.length)}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                )}
                {shareCards.length ? (
                  <details>
                    <summary>Preview {countLabel(shareCards.length, "card")}</summary>
                    <dl>
                      {shareCards.map((c) => (
                        <div key={c.id}>
                          <dt>{c.front}</dt>
                          <dd>{c.back}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                ) : (
                  <p>Add flashcards to this subject in your workspace first.</p>
                )}
                <button
                  disabled={!shareCards.length}
                  onClick={() =>
                    doWork(async () => {
                      await request(user, {
                        action: "share",
                        groupId: page.id,
                        title: deckTitle,
                        cards: shareCards.map(({ front, back }) => ({
                          front,
                          back,
                        })),
                      });
                      await openGroup(page.id);
                    })
                  }
                >
                  <Plus size={16} /> Share {shareCards.length || ""}{" "}
                  {shareCards.length === 1 ? "card" : "cards"} with group
                </button>
              </div>
            </section>
            {!confirm ? (
              <button onClick={() => setConfirm(true)}>
                {page.group.owner ? "Delete group" : "Leave group"}
              </button>
            ) : (
              <div className="panel">
                <p>
                  {page.group.owner
                    ? "Delete this group, its shared decks and all scores for everyone?"
                    : "Leave this group and remove your shared decks and scores?"}
                </p>
                <div className="sg-row">
                  <button onClick={() => setConfirm(false)}>Cancel</button>
                  <button
                    onClick={() =>
                      doWork(async () => {
                        await request(user, {
                          action: page.group.owner ? "delete" : "leave",
                          groupId: page.id,
                        });
                        await list();
                      })
                    }
                  >
                    {page.group.owner
                      ? "Yes, delete group"
                      : "Yes, leave group"}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        {page?.kind === "deck" && (
          <>
            <button onClick={() => doWork(() => openGroup(page.id))}>
              <ArrowLeft size={16} /> {page.groupName}
            </button>
            <div className="sg-intro">
              <Layers aria-hidden="true" />
              <div>
                <span className="eyebrow">Group deck</span>
                <h2>{page.deck.title}</h2>
                <p>
                  {countLabel(page.deck.cards.length, "flashcard")} ·{" "}
                  {countLabel(page.deck.questions.length, "quiz question")}
                </p>
              </div>
            </div>
            <section className="panel">
              <h3>Study the cards</h3>
              <p>Open a prompt to reveal its answer.</p>
              {page.deck.cards.map((c, i) => (
                <details key={i}>
                  <summary>{c.front}</summary>
                  <p>{c.back}</p>
                </details>
              ))}
            </section>
            <section className="panel">
              <h3>Group challenge</h3>
              {page.deck.scores.some((v) => v.me) ? (
                <p>
                  You scored{" "}
                  <strong>
                    {page.deck.scores.find((v) => v.me)!.correct} /{" "}
                    {page.deck.questions.length}
                  </strong>
                  . Your score is on the board.
                </p>
              ) : page.deck.questions.length ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void doWork(async () => {
                      const deck = await request<Deck>(user, {
                        action: "submit",
                        groupId: page.id,
                        deckId: page.deckId,
                        answers: page.deck.questions.map((_, i) => answers[i]),
                      });
                      show({ ...page, deck });
                    });
                  }}
                >
                  <p>
                    Everyone gets the same questions. Your first submission
                    counts.
                  </p>
                  {page.deck.questions.map((q, i) => (
                    <fieldset key={i} className="sg-question">
                      <legend>
                        {i + 1}. {q.prompt}
                      </legend>
                      {q.options.map((v, j) => (
                        <label key={j}>
                          <input
                            type="radio"
                            name={"group-q-" + i}
                            checked={answers[i] === j}
                            required
                            onChange={() => setAnswers({ ...answers, [i]: j })}
                          />
                          {v}
                        </label>
                      ))}
                    </fieldset>
                  ))}
                  <button
                    type="submit"
                    className="primary"
                    disabled={
                      Object.keys(answers).length !== page.deck.questions.length
                    }
                  >
                    Submit score
                  </button>
                </form>
              ) : (
                <p>
                  For a quiz, share cards with distinct prompts and at least two
                  different answers.
                </p>
              )}
            </section>
            {!!page.deck.questions.length && (
              <section className="panel">
                <div className="sg-row">
                  <h3>Scoreboard</h3>
                  <button
                    onClick={() =>
                      doWork(async () => {
                        const deck = await request<Deck>(user, {
                          action: "deck",
                          groupId: page.id,
                          deckId: page.deckId,
                        });
                        if (active.current) setPage({ ...page, deck });
                      })
                    }
                  >
                    Refresh scores
                  </button>
                </div>
                {page.deck.scores.length ? (
                  <ol>
                    {page.deck.scores.map((v, i) => (
                      <li key={i}>
                        {v.nickname}
                        {v.me ? " (you)" : ""} ·{" "}
                        <strong>
                          {v.correct} / {page.deck.questions.length}
                        </strong>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>No scores yet.</p>
                )}
              </section>
            )}
            {(page.owner || page.deck.mine) &&
              (!confirm ? (
                <button onClick={() => setConfirm(true)}>Remove deck</button>
              ) : (
                <div className="panel">
                  <p>
                    Remove this shared deck and its scores? Your original cards
                    stay in your workspace.
                  </p>
                  <div className="sg-row">
                    <button onClick={() => setConfirm(false)}>Cancel</button>
                    <button
                      onClick={() =>
                        doWork(async () => {
                          await request(user, {
                            action: "unshare",
                            groupId: page.id,
                            deckId: page.deckId,
                          });
                          await openGroup(page.id);
                        })
                      }
                    >
                      Yes, remove deck
                    </button>
                  </div>
                </div>
              ))}
          </>
        )}
      </fieldset>
      {busy && <p role="status">Loading study groups…</p>}
      {error && (
        <div role="alert">
          <p>{error}</p>
          {!page && (
            <button onClick={() => doWork(list)}>Back to groups</button>
          )}
        </div>
      )}
    </section>
  );
}
