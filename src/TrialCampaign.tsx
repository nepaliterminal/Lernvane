import { useCallback, useEffect, useState } from "react";
import { countNoun } from "./countLabel";

export function TrialCampaignReport() {
  const [report, setReport] = useState<{visits:number; trials:number}>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/trial-campaign", {cache:"no-store"});
      if (!response.ok) throw Error();
      setReport(await response.json());
      setError("");
    } catch { setError("Could not load campaign totals."); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const link = location.origin + "/?promo_campaign=seven-days-free#pricing";
  return <section className="panel">
    <h2>Seven-day trial campaign</h2>
    <p>Share <a href={link}>{link}</a></p>
    {report && <p><strong>{report.visits}</strong> {countNoun(report.visits, "unique browser")} · <strong>{report.trials}</strong> {countNoun(report.trials, "trial")} started</p>}
    {error && <p role="alert">{error}</p>}
    <button disabled={busy} onClick={refresh}>{busy ? "Loading…" : "Refresh totals"}</button>
  </section>;
}
