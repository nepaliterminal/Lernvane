import { useEffect, useState } from "react";
import { countNoun } from "./countLabel";

type UsageReport = {
  trackingSince: string | null;
  signups: string;
  invitesAccepted: string;
  currentMemberships: string;
  weeks: {
    week: string;
    active: string;
    signups: string;
    invitesAccepted: string;
  }[];
};

const formatCount = (count: string) => BigInt(count).toLocaleString();

export default function AdminUsage() {
  const [report, setReport] = useState<UsageReport>();
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/usage", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        setReport(await response.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnavailable(true);
      });
    return () => controller.abort();
  }, []);

  return (
    <section className="panel" aria-labelledby="admin-usage-title">
      <h2 id="admin-usage-title">Usage</h2>
      {unavailable && (
        <p role="status">Usage counts are currently unavailable.</p>
      )}
      {!unavailable && !report && <p role="status">Loading usage counts…</p>}
      {report && (
        <>
          <p>
            <strong>{formatCount(report.signups)}</strong>{" "}
            {countNoun(BigInt(report.signups), "sign-up")} recorded ·{" "}
            <strong>{formatCount(report.invitesAccepted)}</strong>{" "}
            {countNoun(BigInt(report.invitesAccepted), "class pacing invite")} accepted since tracking began ·{" "}
            <strong>{formatCount(report.currentMemberships)}</strong>{" "}
            {countNoun(BigInt(report.currentMemberships), "current class membership")}
          </p>
          <p className="muted">
            Weekly active students are estimated from signed-in browsers, not
            unique accounts. Weeks start Monday (UTC). Earlier weeks aren’t
            backfilled; the first and current weeks may be partial.
          </p>
          {report.weeks.length > 0 && (
            <div
              className="admin-usage-scroll"
              role="region"
              aria-label="Weekly usage"
              tabIndex={0}
            >
              <table className="admin-usage-table">
                <thead>
                  <tr>
                    <th scope="col">Week of (UTC)</th>
                    <th scope="col">Active students (est.)</th>
                    <th scope="col">Sign-ups</th>
                    <th scope="col">Invites accepted</th>
                  </tr>
                </thead>
                <tbody>
                  {report.weeks.map((row) => (
                    <tr key={row.week}>
                      <th scope="row">
                        <time dateTime={row.week}>{row.week}</time>
                      </th>
                      <td>{formatCount(row.active)}</td>
                      <td>{formatCount(row.signups)}</td>
                      <td>{formatCount(row.invitesAccepted)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
