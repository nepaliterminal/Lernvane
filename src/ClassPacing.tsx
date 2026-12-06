import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Link2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  MAX_CLASS_NAME,
  MAX_UNIT_TITLE,
  MAX_UNIT_WEEKS,
  MAX_UNITS,
  unitWeeks,
} from "./class-pacing.js";
import type { Quiz } from "./model";
import { ClassQuizBattle, DemoQuizBattle } from "./QuizBattle";
import "./class-pacing.css";

type User = { uid: string; getIdToken: () => Promise<string> };
type Unit = { title: string; weeks: number };
type Draft = { name: string; startDate: string; units: Unit[] };
type ClassItem = { id: string; name: string; owner: boolean };
type Schedule = Draft &
  ClassItem & {
    revision: number;
    week: number;
    invite: string | null;
    inviteExpiresAt: string | null;
    memberId?: string | null;
  };
type Invite = Pick<Schedule, "invite" | "inviteExpiresAt">;
type Member = { id: string };

export const pacingParam = "class-pacing";

class PacingUnavailable extends Error {}
class PacingNotFound extends Error {}

function shareUrl(invite: string) {
  const url = new URL("/", location.origin);
  url.searchParams.set(pacingParam, "");
  url.hash = "invite=" + invite;
  return url.href;
}

function PacingEntry({
  title,
  description,
  status,
  children,
}: {
  title: string;
  description: string;
  status?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="panel pacing-entry">
      <div className="workspace-empty">
        <span className="workspace-empty-icon" aria-hidden="true">
          <CalendarDays size={24} />
        </span>
        <h2 role={status ? "status" : undefined}>{title}</h2>
        <p>{description}</p>
        {children}
      </div>
    </section>
  );
}

async function request<T>(
  user: User,
  data: object,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/class-pacing", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (await user.getIdToken()),
    },
    body: JSON.stringify(data),
    signal,
  });
  const result = await response.json().catch(() => null);
  if (response.status === 503 && result?.code === "class_pacing_unavailable")
    throw new PacingUnavailable(result.error);
  if (response.status === 404)
    throw new PacingNotFound(result?.error ?? "Class schedule not found.");
  if (!response.ok || !result)
    throw Error(
      result?.error ??
        "Class pacing is unavailable right now. Try again shortly.",
    );
  return result;
}

function Editor({
  original,
  save,
  cancel,
}: {
  original?: Schedule;
  save: (draft: Draft) => Promise<void>;
  cancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(
    () =>
      original ?? {
        name: "",
        startDate: new Date().toISOString().slice(0, 10),
        units: [{ title: "", weeks: 1 }],
      },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editUnit = (index: number, patch: Partial<Unit>) =>
    setDraft((d) => ({
      ...d,
      units: d.units.map((unit, i) =>
        i === index ? { ...unit, ...patch } : unit,
      ),
    }));
  const move = (index: number, next: number) =>
    setDraft((d) => {
      const units = [...d.units];
      [units[index], units[next]] = [units[next], units[index]];
      return { ...d, units };
    });
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await save({
        name: draft.name,
        startDate: draft.startDate,
        units: draft.units,
      });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <form className="panel pacing-editor" onSubmit={submit}>
      <div className="section-head">
        <h2>{original ? "Edit shared schedule" : "Create a class schedule"}</h2>
      </div>
      <p className="muted">
        Put units in teaching order. Moving a unit recalculates its weeks and
        updates the schedule for everyone when you save.
      </p>
      <fieldset disabled={busy}>
        <div className="pacing-fields">
          <label>
            Class name
            <input
              required
              maxLength={MAX_CLASS_NAME}
              placeholder="e.g. Year 10 Biology"
              value={draft.name}
              onChange={(event) =>
                setDraft({ ...draft, name: event.target.value })
              }
            />
          </label>
          <label>
            First day of week 1
            <input
              type="date"
              required
              min="1000-01-01"
              max="9999-12-31"
              value={draft.startDate}
              onChange={(event) =>
                setDraft({ ...draft, startDate: event.target.value })
              }
            />
          </label>
        </div>
        <ol className="pacing-units">
          {unitWeeks(draft.units).map((unit, index) => (
            <li key={index}>
              <span className="tag">
                {weekLabel(unit.startWeek, unit.endWeek)}
              </span>
              <label>
                Unit {index + 1}
                <input
                  required
                  maxLength={MAX_UNIT_TITLE}
                  placeholder="e.g. Cells and tissues"
                  value={unit.title}
                  onChange={(event) =>
                    editUnit(index, { title: event.target.value })
                  }
                />
              </label>
              <label>
                Weeks
                <input
                  required
                  type="number"
                  min={1}
                  max={MAX_UNIT_WEEKS}
                  value={unit.weeks || ""}
                  onChange={(event) =>
                    editUnit(index, { weeks: Number(event.target.value) })
                  }
                />
              </label>
              <div className="pacing-actions">
                <button
                  type="button"
                  disabled={index === 0}
                  aria-label={`Move unit ${index + 1} up`}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  type="button"
                  disabled={index === draft.units.length - 1}
                  aria-label={`Move unit ${index + 1} down`}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown size={16} />
                </button>
                <button
                  type="button"
                  disabled={draft.units.length === 1}
                  aria-label={`Remove unit ${index + 1}`}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      units: d.units.filter((_, i) => i !== index),
                    }))
                  }
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </li>
          ))}
        </ol>
        <button
          type="button"
          disabled={draft.units.length >= MAX_UNITS}
          onClick={() =>
            setDraft((d) => ({
              ...d,
              units: [...d.units, { title: "", weeks: 1 }],
            }))
          }
        >
          <Plus size={16} /> Add unit
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="pacing-actions">
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : original ? "Save changes" : "Create schedule"}
        </button>
        <button type="button" disabled={busy} onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const weekLabel = (start: number, end: number) =>
  start === end ? `Week ${start}` : `Weeks ${start}–${end}`;
const currentUnitDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "long",
  timeZone: "UTC",
});

function OwnerControls({
  user,
  id,
  invite,
  inviteExpiresAt,
  onInviteChange,
}: Invite & { user: User; id: string; onInviteChange: (invite: Invite) => void }) {
  const link = invite ? shareUrl(invite) : null;
  const expiryInput = useRef<HTMLInputElement>(null);
  const [expires, setExpires] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteStatus, setInviteStatus] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [members, setMembers] = useState<Member[]>();
  const [membersLoading, setMembersLoading] = useState(true);
  const [memberError, setMemberError] = useState("");
  const [removing, setRemoving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setMembersLoading(true);
    setMemberError("");
    request<{ members: Member[] }>(
      user,
      { action: "list-members", id },
      controller.signal,
    )
      .then(({ members }) => {
        if (!controller.signal.aborted) setMembers(members);
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setMemberError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setMembersLoading(false);
      });
    return () => controller.abort();
  }, [user, id, refresh]);

  async function changeInvite(action: "rotate-invite" | "revoke-invite") {
    setInviteStatus("");
    if (action === "rotate-invite" && expiryInput.current?.validity.badInput) {
      setInviteError("Enter a complete invite expiry date and time, or clear the field.");
      return;
    }
    setInviteBusy(true);
    setInviteError("");
    try {
      const { invite, inviteExpiresAt } = await request<Invite>(user, {
        action,
        id,
        ...(action === "rotate-invite" && expires
          ? { expiresAt: new Date(expires).toISOString() }
          : {}),
      });
      onInviteChange({ invite, inviteExpiresAt });
      setExpires("");
      setInviteStatus(invite ? "New invite link created." : "Invite link turned off.");
    } catch (error) {
      setInviteError((error as Error).message);
    } finally {
      setInviteBusy(false);
    }
  }

  async function remove(memberId: string) {
    if (!window.confirm(`Remove member ${memberId} from this class?`)) return;
    setRemoving(true);
    setMemberError("");
    try {
      await request(user, { action: "remove-member", id, memberId });
      setMembers((prev) => prev?.filter(({ id }) => id !== memberId));
    } catch (error) {
      setMemberError((error as Error).message);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <>
      <section className="panel pacing-share">
        <div className="section-head">
          <h2><Link2 size={16} aria-hidden="true" /> Class invite link</h2>
        </div>
        <p className="muted">
          {link
            ? "Anyone with this link and a Lernvane account can join."
            : inviteExpiresAt
              ? "This invite link has expired."
              : "The invite link is off. No one can join by link."}
          {link && inviteExpiresAt && (
            <> Expires {new Date(inviteExpiresAt).toLocaleString()}.</>
          )}
        </p>
        {link && (
          <div className="pacing-actions">
            <input
              aria-label="Class invite link"
              readOnly
              value={link}
              onFocus={(event) => event.target.select()}
            />
            <button
              disabled={inviteBusy}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setInviteStatus("Link copied.");
                } catch {
                  setInviteStatus("Select the link to copy it manually.");
                }
              }}
            >
              Copy link
            </button>
          </div>
        )}
        <p className="muted">
          Replacing or turning off the link stops new joins with the old link.
          Existing members keep access.
        </p>
        <label>
          Expiry for the new link (optional, local time)
          <input
            ref={expiryInput}
            type="datetime-local"
            value={expires}
            disabled={inviteBusy}
            onChange={(event) => setExpires(event.target.value)}
          />
        </label>
        <div className="pacing-actions pacing-owner-actions">
          <button disabled={inviteBusy} onClick={() => changeInvite("rotate-invite")}>
            {link ? "Rotate link" : "Turn on with a new link"}
          </button>
          {(link || inviteExpiresAt) && (
            <button disabled={inviteBusy} onClick={() => changeInvite("revoke-invite")}>
              Turn off link
            </button>
          )}
        </div>
        {inviteStatus && <p role="status">{inviteStatus}</p>}
        {inviteError && <p role="alert">{inviteError}</p>}
      </section>
      <section className="panel">
        <div className="section-head">
          <h2>Class members</h2>
        </div>
        <p className="muted">
          Ask a classmate for the member ID shown on their schedule to identify
          them. If they have an active invite link, they can join again after
          removal. Turn off or rotate that link first to prevent this.
        </p>
        <div className="pacing-actions">
          <button
            disabled={membersLoading || removing}
            onClick={() => setRefresh((value) => value + 1)}
          >
            Refresh members
          </button>
        </div>
        {membersLoading && <p role="status">Loading members…</p>}
        {memberError && <p role="alert">{memberError}</p>}
        {members?.length ? (
          <ul className="pacing-members">
            {members.map(({ id }) => (
              <li className="pacing-actions pacing-owner-actions" key={id}>
                <code>{id}</code>
                <button
                  aria-label={`Remove member ${id}`}
                  disabled={membersLoading || removing}
                  onClick={() => remove(id)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : members && <p>No members yet.</p>}
      </section>
    </>
  );
}

function ScheduleView({
  user,
  id,
  onSave,
  onNotFound,
  quizzes,
}: {
  user: User;
  id: string;
  onSave: (item: ClassItem) => void;
  onNotFound: (id: string, message: string) => void;
  quizzes: Quiz[];
}) {
  const [schedule, setSchedule] = useState<Schedule>();
  const [error, setError] = useState("");
  const [original, setOriginal] = useState<Schedule>();
  const inviteChanges = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      const inviteChange = inviteChanges.current;
      try {
        const next = await request<Schedule>(
          user,
          { action: "get", id },
          controller.signal,
        );
        if (!controller.signal.aborted && inviteChange === inviteChanges.current) {
          setSchedule((prev) =>
            !prev || next.revision >= prev.revision ? next : prev,
          );
          setError("");
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          if (err instanceof PacingNotFound) onNotFound(id, err.message);
          else setError((err as Error).message);
        }
      } finally {
        pending = false;
      }
    }
    void refresh();
    const interval = window.setInterval(refresh, 15_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user, id, onNotFound]);
  if (original)
    return (
      <Editor
        original={original}
        cancel={() => setOriginal(undefined)}
        save={async (draft) => {
          const next = await request<Schedule>(user, {
            action: "update",
            id,
            revision: original.revision,
            ...draft,
          });
          setSchedule((prev) =>
            !prev || next.revision >= prev.revision ? next : prev,
          );
          onSave(next);
          setOriginal(undefined);
        }}
      />
    );
  if (!schedule)
    return (
      <section className="panel" role="status">
        {error || "Loading schedule…"}
      </section>
    );
  const ranges = unitWeeks(schedule.units);
  const current = ranges.find(
    ({ startWeek, endWeek }) =>
      schedule.week >= startWeek && schedule.week <= endWeek,
  );
  return (
    <>
      <section className="panel pacing-current">
        <div>
          <span className="tiny-caps">
            {schedule.owner ? "Class owner" : "Following class"}
          </span>
          <h2>{schedule.name}</h2>
          <p className="muted">
            Week 1 starts {currentUnitDate.format(new Date(schedule.startDate))}{" "}
            · Weeks roll over at midnight UTC
          </p>
        </div>
        {schedule.owner && (
          <button onClick={() => setOriginal(schedule)}>Edit schedule</button>
        )}
        <div className="pacing-now">
          <span className="tiny-caps">
            {current ? `This week · Week ${schedule.week}` : "Class status"}
          </span>
          <strong>
            {current?.title ??
              (schedule.week < 1
                ? "Class hasn't started yet"
                : "Schedule complete")}
          </strong>
        </div>
        {schedule.memberId && !schedule.owner && (
          <p className="muted">Your member ID: <code>{schedule.memberId}</code></p>
        )}
        {error && (
          <p role="status">
            Could not refresh the schedule. Showing the last loaded version.
          </p>
        )}
      </section>
      {schedule.owner && (
        <OwnerControls
          user={user}
          id={id}
          invite={schedule.invite}
          inviteExpiresAt={schedule.inviteExpiresAt}
          onInviteChange={(invite) => {
            inviteChanges.current += 1;
            setSchedule((prev) => prev && { ...prev, ...invite });
          }}
        />
      )}
      {current && (
        <ClassQuizBattle
          key={schedule.week + ":" + current.title}
          classId={id}
          user={user}
          owner={schedule.owner}
          topic={current.title}
          week={schedule.week}
          quizzes={quizzes}
        />
      )}
      <section className="panel">
        <div className="section-head">
          <h2>Unit roadmap</h2>
        </div>
        <ol className="pacing-roadmap">
          {ranges.map((unit, index) => (
            <li
              key={index}
              aria-current={unit === current ? "step" : undefined}
            >
              <span className="tag">
                {weekLabel(unit.startWeek, unit.endWeek)}
              </span>
              <strong>{unit.title}</strong>
              {unit === current && (
                <span className="tiny-caps">Current unit</span>
              )}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

const currentInvite = () =>
  new URLSearchParams(location.hash.slice(1)).get("invite");

function Classes({ user, quizzes }: { user: User; quizzes: Quiz[] }) {
  const [invite, setInvite] = useState(currentInvite);
  const [classes, setClasses] = useState<ClassItem[]>();
  const [selected, setSelected] = useState("");
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [listError, setListError] = useState<Error | null>(null);
  const [joinError, setJoinError] = useState("");
  const [missingSchedule, setMissingSchedule] = useState("");
  const [retry, setRetry] = useState(0);
  const removeMissingClass = useCallback((id: string, message: string) => {
    setClasses((items) => items?.filter((item) => item.id !== id));
    setMissingSchedule(message);
    setRetry((n) => n + 1);
  }, []);
  useEffect(() => {
    function syncInvite() {
      setInvite(currentInvite());
      setJoinError("");
    }
    window.addEventListener("hashchange", syncInvite);
    return () => window.removeEventListener("hashchange", syncInvite);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    request<{ classes: ClassItem[] }>(
      user,
      { action: "list" },
      controller.signal,
    )
      .then(({ classes }) => {
        if (controller.signal.aborted) return;
        setClasses(classes);
        setSelected((id) => classes.some((item) => item.id === id) ? id : classes[0]?.id ?? "");
        setListError(null);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setListError(error);
      });
    return () => controller.abort();
  }, [user, retry]);
  function updateItem({ id, name, owner }: ClassItem) {
    setClasses((prev) => {
      const items = prev ?? [];
      return items.some((item) => item.id === id)
        ? items.map((item) => (item.id === id ? { id, name, owner } : item))
        : [...items, { id, name, owner }];
    });
  }
  const dismissInvite = () => {
    if (currentInvite() !== invite) return;
    setInvite(null);
    const url = new URL(location.href);
    url.hash = "";
    history.replaceState(history.state, "", url);
  };
  if (listError instanceof PacingUnavailable)
    return (
      <PacingEntry
        title={listError.message}
        description="You can keep using the rest of your workspace. Come back later to create or join a class schedule."
        status
      >
        <button onClick={() => setRetry((n) => n + 1)}>Try again</button>
      </PacingEntry>
    );
  if (invite !== null)
    return (
      <PacingEntry
        title="Join a class schedule"
        description="Accept this invite to follow your class’s current week and see changes to the teaching order."
      >
        {joinError && <p role="alert">{joinError}</p>}
        <div className="pacing-actions">
          <button
            className="primary"
            disabled={joining}
            onClick={async () => {
              setJoining(true);
              setJoinError("");
              try {
                const next = await request<Schedule>(user, {
                  action: "join",
                  invite,
                });
                updateItem(next);
                setSelected(next.id);
                dismissInvite();
                setRetry((n) => n + 1);
              } catch (error) {
                if (currentInvite() === invite)
                  setJoinError((error as Error).message);
              } finally {
                setJoining(false);
              }
            }}
          >
            {joining ? "Joining…" : "Join class"}
          </button>
          <button disabled={joining} onClick={dismissInvite}>
            Cancel
          </button>
        </div>
      </PacingEntry>
    );
  if (creating)
    return (
      <Editor
        cancel={() => setCreating(false)}
        save={async (draft) => {
          const next = await request<Schedule>(user, {
            action: "create",
            ...draft,
          });
          updateItem(next);
          setSelected(next.id);
          setCreating(false);
        }}
      />
    );
  if (listError && !classes)
    return (
      <section className="panel pacing-entry">
        <p role="status">{listError.message}</p>
        <button onClick={() => setRetry((n) => n + 1)}>Try again</button>
      </section>
    );
  if (!classes)
    return (
      <section className="panel" role="status">
        Loading your classes…
      </section>
    );
  const activeId = classes.find((item) => item.id === selected)?.id ?? classes[0]?.id;
  return (
    <>
      <section className="panel pacing-selector">
        {classes.length ? (
          <label>
            My classes
            <select
              value={activeId}
              onChange={(event) => {
                setSelected(event.target.value);
                setMissingSchedule("");
              }}
            >
              {classes.map(({ id, name, owner }) => (
                <option key={id} value={id}>
                  {name}
                  {owner ? " (owner)" : ""}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="muted">
            Create the first schedule for your class, or open a classmate’s
            invite link.
          </p>
        )}
        <button className="primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> New schedule
        </button>
      </section>
      {missingSchedule && <p role="status">{missingSchedule}</p>}
      {activeId && (
        <ScheduleView
          key={activeId}
          user={user}
          id={activeId}
          onSave={updateItem}
          onNotFound={removeMissingClass}
          quizzes={quizzes}
        />
      )}
    </>
  );
}

export default function ClassPacing({
  user,
  signIn,
  authBusy,
  quizzes,
  demoBattle,
}: {
  user: User | null;
  signIn: () => void;
  authBusy: boolean;
  quizzes: Quiz[];
  demoBattle?: { quiz: Quiz; topic: string };
}) {
  return (
    <div className="class-pacing">
      {demoBattle ? (
        <DemoQuizBattle {...demoBattle} />
      ) : user ? (
        <Classes key={user.uid} user={user} quizzes={quizzes} />
      ) : (
        <PacingEntry
          title={
            currentInvite() !== null
              ? "Sign in to join this class"
              : "Sign in to start a class schedule"
          }
          description="Your account keeps your classes available across devices. No paid plan is required."
        >
          <button className="primary" disabled={authBusy} onClick={signIn}>
            Sign in with Google
          </button>
        </PacingEntry>
      )}
    </div>
  );
}
