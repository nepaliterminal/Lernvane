let tabId;

export function watchPresence(
  user,
  { browser = window, document = browser.document, request = fetch } = {},
) {
  if (!browser.crypto?.randomUUID) return () => {};
  tabId ??= browser.crypto.randomUUID();
  let inFlight = false;
  let stopped = false;
  async function heartbeat() {
    if (stopped || inFlight || document.visibilityState !== "visible") return;
    inFlight = true;
    try {
      const token = await user.getIdToken();
      if (stopped || document.visibilityState !== "visible") return;
      await request("/api/usage?event=heartbeat", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "X-Cramly-Tab": tabId,
        },
      });
    } catch {
      // Presence reporting should never interrupt study.
    } finally {
      inFlight = false;
    }
  }
  void heartbeat();
  document.addEventListener("visibilitychange", heartbeat);
  const timer = browser.setInterval(heartbeat, 60_000);
  return () => {
    stopped = true;
    document.removeEventListener("visibilitychange", heartbeat);
    browser.clearInterval(timer);
  };
}
