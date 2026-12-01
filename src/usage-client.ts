import { usageWeek } from "./usage-week.js";

const reportedWeek = "cramly:usage-week";
let reporting = false;

type SignedInUser = { getIdToken(): Promise<string> };

function storedWeek() {
  try {
    return localStorage.getItem(reportedWeek);
  } catch {
    return null;
  }
}

export async function reportActiveWeek(user: SignedInUser) {
  if (reporting || storedWeek() === usageWeek()) return;
  reporting = true;
  async function report() {
    if (storedWeek() === usageWeek()) return;
    const response = await fetch("/api/usage?event=active", {
      method: "POST",
      headers: { Authorization: "Bearer " + (await user.getIdToken()) },
    });
    if (response.ok) {
      const { week } = await response.json();
      if (typeof week === "string") localStorage.setItem(reportedWeek, week);
    }
  }
  try {
    if (navigator.locks) await navigator.locks.request(reportedWeek, report);
    else await report();
  } catch {
    // Usage reporting is optional and should not affect study.
  } finally {
    reporting = false;
  }
}
