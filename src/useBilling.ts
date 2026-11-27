import { useEffect, useState } from "react";
import { billingRequest } from "../docs/billing.js";

type User = { uid: string; getIdToken: () => Promise<string> };
type Billing = {
  uid: string;
  expiresAt: number;
  managed: boolean;
  cancelScheduled?: boolean;
  plan: "free" | "pro" | "max";
  error?: string;
};
export function useBilling(enabled: boolean, user: User | null) {
  const [state, set] = useState<Billing | null>(null);
  useEffect(() => {
    let sequence = 0;
    if (!enabled || !user) {
      set(null);
      return;
    }
    const account = user;
    async function refresh() {
      const run = ++sequence;
      try {
        const status = await billingRequest("status", account);
        if (run === sequence) set({ ...status, uid: account.uid });
      } catch {
        if (run === sequence)
          set({
            uid: account.uid,
            expiresAt: 0,
            managed: false,
            plan: "free",
            error:
              "Could not verify your subscription. Refresh Plans to retry.",
          });
      }
    }
    refresh();
    const timer = setInterval(refresh, 5 * 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      sequence++;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [enabled, user]);
  return enabled && user && state?.uid === user.uid ? state : null;
}
