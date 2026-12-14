import { useEffect, useState } from "react";
import { securityRequest } from "./security";

type AuditEvent = {
  id: string;
  actor_email: string | null;
  ip: string;
  action: string;
  target: string | null;
  created_at: string;
};

const actionNames: Record<string, string> = {
  login_success: "Signed in",
  login_failure: "Sign-in failed",
  login_lockout: "Sign-in locked",
  logout: "Signed out",
  generate_codes: "Generated Pro codes",
  generate_max_codes: "Generated Max codes",
  revoke_max_code: "Revoked Max code",
  support_reply: "Replied to support ticket",
};

export default function AdminAudit({ refreshKey }: { refreshKey: number }) {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    securityRequest("admin-audit")
      .then(({ events }) => {
        if (active) setEvents(events);
      })
      .catch((error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [refresh, refreshKey]);

  return (
    <section className="panel" aria-labelledby="admin-audit-title">
      <h2 id="admin-audit-title">Admin activity</h2>
      <p>Latest 100 sign-in and admin action events.</p>
      <button type="button" onClick={() => setRefresh((n) => n + 1)}>
        Refresh activity
      </button>
      {error && <p role="alert">{error}</p>}
      {!error && events === null && <p role="status">Loading activity…</p>}
      {!error && events?.length === 0 && <p>No activity yet.</p>}
      {!!events?.length && (
        <div
          className="admin-usage-scroll"
          role="region"
          aria-label="Recent admin activity"
          tabIndex={0}
        >
          <table className="admin-usage-table">
            <thead>
              <tr>
                <th scope="col">Time (UTC)</th>
                <th scope="col">Account</th>
                <th scope="col">IP address</th>
                <th scope="col">Action</th>
                <th scope="col">Target</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td>
                    <time dateTime={event.created_at}>
                      {new Date(event.created_at)
                        .toISOString()
                        .slice(0, 19)
                        .replace("T", " ")}
                    </time>
                  </td>
                  <td>{event.actor_email ?? "Unverified"}</td>
                  <td>{event.ip}</td>
                  <td>{actionNames[event.action] ?? event.action}</td>
                  <td>
                    {event.target && ["generate_codes", "generate_max_codes"].includes(event.action) ? (
                      <details>
                        <summary>Code IDs</summary>
                        {event.target.split(", ").map((id) => (
                          <div key={id}>{id}</div>
                        ))}
                      </details>
                    ) : (
                      (event.target ?? "—")
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
