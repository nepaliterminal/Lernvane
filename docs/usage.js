export function usageWeek(date = new Date()) {
  const monday = new Date(date);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

const reportedWeek = "cramly:usage-week";
let reporting = false;

function storedWeek(browser) {
  try {
    return browser.localStorage.getItem(reportedWeek);
  } catch {
    return null;
  }
}

export async function reportActiveWeek(
  user,
  { browser = window, request = fetch } = {},
) {
  if (reporting || storedWeek(browser) === usageWeek()) return;
  reporting = true;
  async function report() {
    if (storedWeek(browser) === usageWeek()) return;
    const response = await request("/api/usage?event=active", {
      method: "POST",
      headers: { Authorization: "Bearer " + (await user.getIdToken()) },
    });
    if (response.ok) {
      const { week } = await response.json();
      if (typeof week === "string")
        browser.localStorage.setItem(reportedWeek, week);
    }
  }
  try {
    if (browser.navigator?.locks)
      await browser.navigator.locks.request(reportedWeek, report);
    else await report();
  } catch {
    // Usage reporting is optional and should not affect study.
  } finally {
    reporting = false;
  }
}
