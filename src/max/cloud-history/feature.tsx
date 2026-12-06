import { useEffect, useRef, useState } from "react";
import { Archive, CloudUpload, History } from "lucide-react";
import type { MaxToolProps } from "../../maxTools";
import { countLabel } from "../../countLabel";
import { studySnapshot } from "./snapshot";
import { scheduleBackup } from "./expiry.js";
import {
  backupBody,
  cloud,
  upload,
  saved,
  setAutomatic,
  useAutomatic,
} from "./client";

export const title = "Cloud history & backups";
const problem = (e: unknown) =>
  e instanceof Error ? e.message : "Cloud request failed. Please retry.";

export function Background({ s, user, notify }: MaxToolProps) {
  const automatic = useAutomatic(user.uid);
  const previousExam = useRef(s.mockExam);
  const last = useRef({ body: "", at: 0 });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const refresh = () => setRetry((n) => n + 1);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    last.current = { body: "", at: 0 };
    if (!automatic) return;
    const controller = new AbortController();
    lifetime.current = controller;
    return () => {
      controller.abort();
      lifetime.current = null;
    };
  }, [automatic, user]);
  useEffect(() => {
    const signal = lifetime.current?.signal;
    const previous = previousExam.current;
    previousExam.current = s.mockExam;
    async function save() {
      if (!signal || signal.aborted) return;
      try {
        const body = backupBody(s, user.uid);
        if (body === last.current.body) return;
        await upload(user, body, signal, true);
        if (!signal.aborted) {
          last.current = { body, at: Date.now() };
          window.dispatchEvent(new Event(saved));
        }
      } catch (e) {
        if (!signal.aborted)
          notify("Automatic backup didn’t finish: " + problem(e));
      }
    }
    return scheduleBackup(
      automatic && !!signal,
      previous,
      s.mockExam,
      save,
      Math.max(8000, last.current.at + 60000 - Date.now()),
    );
  }, [automatic, s, user, notify, retry]);
  return null;
}

type Version = { id: string; createdAt: string; notes: number; cards: number };
type Study = {
  key: string;
  day: string;
  detail:
    | { kind: "focus"; minutes: number }
    | {
        kind: "quiz";
        title: string;
        subject: string;
        correct: number;
        total: number;
      };
};
type Tab = "backups" | "history";
type Cursor = string | { day: string; key: string } | null;
type Page = { rows: (Version | Study)[]; next: Cursor };

export default function Feature(props: MaxToolProps) {
  return <ArchivePanel key={props.user.uid} {...props} />;
}

function ArchivePanel({ s, user, restoreBackup }: MaxToolProps) {
  const [tab, setTab] = useState<Tab>("backups");
  const [pages, setPages] = useState<Cursor[]>([null]);
  const [page, setPage] = useState<Page | null>(null);
  const [version, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const automatic = useAutomatic(user.uid);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const cursor = pages[pages.length - 1];

  useEffect(() => {
    const update = () => {
      if (cursor === null) refresh((n) => n + 1);
    };
    window.addEventListener(saved, update);
    return () => window.removeEventListener(saved, update);
  }, [cursor]);
  useEffect(() => {
    const abort = new AbortController();
    setPage(null);
    setError("");
    cloud<Page>(
      user,
      JSON.stringify({ action: tab, before: cursor }),
      abort.signal,
    )
      .then((result) => {
        if (!abort.signal.aborted) setPage(result);
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(problem(e));
      });
    return () => abort.abort();
  }, [user, tab, cursor, version]);

  async function act(operation: (signal: AbortSignal) => Promise<void>) {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await operation(abort.signal);
    } catch (e) {
      if (!abort.signal.aborted) setError(problem(e));
    } finally {
      if (!abort.signal.aborted) setBusy(false);
      controller.current = null;
    }
  }
  function first() {
    setPages([null]);
    refresh((n) => n + 1);
  }
  function switchTo(t: Tab) {
    setTab(t);
    setMessage("");
    first();
  }
  function erase() {
    if (
      !window.confirm(
        "Permanently delete all saved cloud versions and study history for this Google account? Local workspaces stay unchanged. Other devices with automatic backups enabled can add new versions.",
      )
    )
      return;
    void act(async (signal) => {
      if (automatic) setAutomatic(user.uid, false);

      await cloud(
        user,
        JSON.stringify({ action: "erase", confirm: true }),
        signal,
      );
      if (!signal.aborted) {
        first();
        setMessage("Cloud archive deleted. Local workspaces are unchanged.");
      }
    });
  }
  return (
    <section className="panel">
      <div className="section-head">
        <h2>
          <Archive size={19} /> Study archive
        </h2>
        <span className="tag lavender">Max</span>
      </div>
      <p>
        Save a private copy of this workspace. Sign in with the same Google
        account on another device to restore it or browse past quizzes and focus
        sessions.
      </p>
      <div className="row wrap">
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            void act(async (signal) => {
              const result = await upload(
                user,
                backupBody(s, user.uid),
                signal,
              );
              if (!signal.aborted) {
                setTab("backups");
                first();
                setMessage(
                  result.created
                    ? "Backup saved."
                    : "This version is already backed up.",
                );
              }
            })
          }
        >
          <CloudUpload size={16} /> Back up now
        </button>
        <label>
          <input
            type="checkbox"
            checked={automatic}
            disabled={busy}
            onChange={(e) => {
              try {
                setAutomatic(user.uid, e.target.checked);
                setMessage(
                  e.target.checked
                    ? "Automatic backups enabled on this device."
                    : "Automatic backups off.",
                );
              } catch {
                setError(
                  "Could not save your backup preference on this device.",
                );
              }
            }}
          />{" "}
          Back up changes automatically on this device
        </label>
      </div>
      <p className="muted small">
        No limit on saved versions; up to 4 MiB per version. Backups exclude AI
        keys, billing, crams, and running timers. Restoring is always manual.
      </p>
      <div className="row wrap">
        <button
          aria-pressed={tab === "backups"}
          disabled={busy}
          onClick={() => switchTo("backups")}
        >
          <Archive size={15} /> Backups
        </button>
        <button
          aria-pressed={tab === "history"}
          disabled={busy}
          onClick={() => switchTo("history")}
        >
          <History size={15} /> Study history
        </button>
        <button disabled={busy} onClick={first}>
          Refresh
        </button>
      </div>
      <h3>
        {tab === "backups" ? "Saved versions" : "Study history across backups"}
      </h3>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!page && !error && (
        <p className="muted" role="status">
          Loading…
        </p>
      )}
      {page && (
        <>
          <div className="grade-list">
            {page.rows.map((row) =>
              "id" in row ? (
                <div className="grade-row" key={row.id}>
                  <strong>{new Date(row.createdAt).toLocaleString()}</strong>
                  <span>
                    {countLabel(row.notes, "note")} · {countLabel(row.cards, "card")}
                  </span>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void act(async (signal) => {
                        const data = await cloud<{ workspace: unknown }>(
                          user,
                          JSON.stringify({ action: "restore", id: row.id }),
                          signal,
                        );
                        if (!signal.aborted)
                          restoreBackup(
                            studySnapshot(data.workspace, {
                              trustArchivedExpiry: true,
                            }),
                          );
                      })
                    }
                  >
                    Restore
                  </button>
                </div>
              ) : (
                <div className="grade-row" key={row.key}>
                  <strong>
                    {row.detail.kind === "quiz"
                      ? row.detail.title
                      : "Focus session"}
                  </strong>
                  <span>
                    {row.day}
                    {row.detail.kind === "quiz"
                      ? " · " + row.detail.subject
                      : ""}
                  </span>
                  <span>
                    {row.detail.kind === "quiz"
                      ? row.detail.correct + "/" + row.detail.total
                      : row.detail.minutes + " min"}
                  </span>
                </div>
              ),
            )}
          </div>
          {!page.rows.length && (
            <p className="muted">
              {tab === "backups"
                ? "No backups yet. Back up this workspace to create the first version."
                : "No saved activities yet. Back up a workspace with a completed quiz or focus session."}
            </p>
          )}
          <div className="row wrap">
            {pages.length > 1 && (
              <button
                disabled={busy}
                onClick={() => setPages((p) => p.slice(0, -1))}
              >
                Newer
              </button>
            )}
            {page.next && (
              <button
                disabled={busy}
                onClick={() => setPages((p) => [...p, page.next])}
              >
                Older
              </button>
            )}
          </div>
        </>
      )}
      <details>
        <summary>Manage cloud data</summary>
        <p>
          Delete all cloud backups and history without changing this device’s
          workspace.
        </p>
        <button disabled={busy} onClick={erase}>
          Delete cloud archive
        </button>
      </details>
    </section>
  );
}
