import { useCallback, useEffect, useRef, useState } from "react";

type User = { uid: string; getIdToken: () => Promise<string> };
export type Wallet = {
  balance: number;
  themes: string[];
  freeze: boolean;
  streak: number;
  version: number;
  topUps: boolean;
};
type Action = {
  action: string;
  id?: string;
  minutes?: number;
  item?: string;
  pack?: string;
  token?: string;
  answer?: number;
};

async function request(user: User, body: Action) {
  const token = await user.getIdToken();
  const send = () =>
    fetch("/api/crams", {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
  // A lost response may already have committed. Retry the same receipt, never a new spend.
  const response = await send().catch((error) => {
    if (body.action === "spend") return send();
    throw error;
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw Error(result.error || "Your wallet is unavailable. Please retry.");
  }
  const result = await response.json();
  if (
    !result ||
    (body.action === "checkout"
      ? typeof result.url !== "string"
      : body.action === "receipt"
        ? typeof result.paid !== "boolean"
        : !Number.isSafeInteger(result.balance) ||
          !Number.isSafeInteger(result.version) ||
          !Array.isArray(result.themes))
  )
    throw Error("Incomplete wallet response. Refresh your balance.");
  return result;
}
export function useCrams(enabled: boolean, user: User | null) {
  const [data, setData] = useState<{ uid: string; wallet: Wallet } | null>(
    null,
  );
  const [error, setError] = useState("");
  const current = useRef(user);
  current.current = user;
  const act = useCallback(
    async (body: Action) => {
      if (!enabled || !user || current.current !== user)
        throw Error("Sign in to use your crams wallet.");
      const result = await request(user, body);
      if (current.current !== user)
        throw Error("Your account changed. Reopen your wallet.");
      if (body.action !== "checkout" && body.action !== "receipt") {
        setData((old) =>
          old?.uid === user.uid && old.wallet.version > result.version
            ? old
            : { uid: user.uid, wallet: result },
        );
      }
      return result;
    },
    [user, enabled],
  );
  const refresh = useCallback(async () => {
    if (!enabled || !user) return;
    setError("");
    try {
      await act({ action: "status" });
      const url = new URL(location.href);
      const id = url.searchParams.get("crams");
      if (id) {
        await act({ action: "confirm", id });
        url.searchParams.set("crams", "");
        history.replaceState(null, "", url);
      }
    } catch (e) {
      if (current.current === user)
        setError(
          e instanceof Error ? e.message : "Could not refresh your wallet.",
        );
    }
  }, [act, enabled, user]);
  useEffect(() => {
    setData(null);
    setError("");
    void refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);
  return {
    wallet: enabled && user && data?.uid === user.uid ? data.wallet : null,
    act,
    refresh,
    error,
  };
}
