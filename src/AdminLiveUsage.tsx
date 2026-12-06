import { useEffect, useState } from "react";

type SignupList = {
  total: string;
  entries: { email: string; created_at: string }[];
};

function useUsageView<T>(view: string, refreshMs?: number) {
  const [result, setResult] = useState<T | null>();
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function refresh() {
      if (loading) return;
      loading = true;
      try {
        const response = await fetch("/api/usage?view=" + view, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        setResult(await response.json());
      } catch {
        if (!controller.signal.aborted) setResult(null);
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = refreshMs ? window.setInterval(refresh, refreshMs) : null;
    return () => {
      controller.abort();
      if (timer !== null) window.clearInterval(timer);
    };
  }, [refreshMs, view]);
  return result;
}

const formatCount = (count: string) => BigInt(count).toLocaleString();
const formatDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export default function AdminLiveUsage() {
  const presence = useUsageView<{ online: string }>("online", 30_000);
  const signups = useUsageView<SignupList>("signup-emails");
  return (
    <>
      <section className="panel" aria-labelledby="admin-online-title">
        <h2 id="admin-online-title">Online right now</h2>
        <p>
          {presence === undefined ? (
            "Loading online count…"
          ) : presence === null ? (
            "Online count is currently unavailable."
          ) : (
            <>
              <strong>{formatCount(presence.online)}</strong>{" "}
              {presence.online === "1" ? "signed-in account" : "signed-in accounts"}
            </>
          )}
        </p>
        <p className="muted">
          Counts each account once if it was active in a visible tab in the last
          2 minutes. Refreshes about every 30 seconds.
        </p>
      </section>
      <section className="panel" aria-labelledby="admin-signup-emails-title">
        <h2 id="admin-signup-emails-title">Sign-up emails</h2>
        <p className="muted">
          Only new sign-ups recorded after email tracking began are shown. Older
          accounts aren’t backfilled.
        </p>
        {signups === undefined && <p>Loading sign-up emails…</p>}
        {signups === null && <p>Sign-up emails are currently unavailable.</p>}
        {signups && signups.entries.length === 0 && (
          <p>No sign-up emails recorded yet.</p>
        )}
        {signups && signups.entries.length > 0 && (
          <>
            <p>
              Showing {signups.entries.length.toLocaleString()} of{" "}
              {formatCount(signups.total)} recorded emails, newest first.
            </p>
            <div
              className="admin-usage-scroll"
              role="region"
              aria-label="Recorded sign-up emails"
              tabIndex={0}
            >
              <table className="admin-usage-table">
                <thead>
                  <tr>
                    <th scope="col">Email</th>
                    <th scope="col">Signed up (UTC)</th>
                  </tr>
                </thead>
                <tbody>
                  {signups.entries.map(({ email, created_at }) => (
                    <tr key={email}>
                      <td style={{ overflowWrap: "anywhere" }}>{email}</td>
                      <td>
                        <time dateTime={created_at}>
                          {formatDate.format(new Date(created_at))}
                        </time>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}
