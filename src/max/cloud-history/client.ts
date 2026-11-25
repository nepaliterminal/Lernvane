import { useCallback, useSyncExternalStore } from "react";
import type { MaxToolProps } from "../../maxTools";
import { withSessionIds } from "../../session-history.js";
import { studySnapshot, MAX_BACKUP_BYTES } from "./snapshot";
import type { State } from "../../model";

export type User = MaxToolProps["user"];
const preference = (uid: string) => "cramly:max:auto-backup:" + uid;
const changed = "cramly:cloud-backup-setting";
export const saved = "cramly:cloud-backup-saved";

export function setAutomatic(uid: string, on: boolean) {
  if (on) localStorage.setItem(preference(uid), "on");
  else localStorage.removeItem(preference(uid));
  window.dispatchEvent(new Event(changed));
}

function subscribe(update: () => void) {
  window.addEventListener(changed, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener("storage", update);
  };
}

export function useAutomatic(uid: string) {
  return useSyncExternalStore(
    subscribe,
    useCallback(() => {
      try {
        return localStorage.getItem(preference(uid)) === "on";
      } catch {
        return false;
      }
    }, [uid]),
  );
}

class ExpiryPending extends Error {
  retryAfterMs: number;
  constructor(message: string, retryAfterMs: number) {
    super(message);
    this.retryAfterMs = retryAfterMs;
  }
}
export async function cloud<T>(
  user: User,
  body: string,
  signal?: AbortSignal,
  epoch?: string,
  capturedAt?: number,
): Promise<T> {
  const token = await user.getIdToken();
  const timeout = AbortSignal.timeout(30000);
  const res = await fetch("/api/cloud-history", {
    method: "POST",
    cache: "no-store",
    credentials: "same-origin",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: {
      "Content-Type": "application/json",
      ...(epoch ? { "X-Archive-Epoch": epoch } : {}),
      ...(capturedAt !== undefined
        ? { "X-Archive-Captured-At": String(capturedAt) }
        : {}),
      Authorization: "Bearer " + token,
    },
    body,
  });
  const result = await res.json().catch(() => null);
  if (
    res.status === 409 &&
    Number.isSafeInteger(result?.retryAfterMs) &&
    result.retryAfterMs > 0
  )
    throw new ExpiryPending(result.error, result.retryAfterMs);
  if (!res.ok || !result)
    throw Error(result?.error || "Cloud storage is unavailable. Try again.");
  return result as T;
}

export function backupBody(s: State, uid: string) {
  const data = JSON.stringify(
    withSessionIds(studySnapshot(s, { trustArchivedExpiry: true }), uid),
  );
  if (new Blob([data]).size > MAX_BACKUP_BYTES)
    throw Error(
      "Cloud backups must be 4 MiB or smaller. Use Settings for a file backup.",
    );
  return '{"action":"save","workspace":' + data + "}";
}

function delayExpiry(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(
      () => {
        signal.removeEventListener("abort", stop);
        resolve();
      },
      Math.min(ms, 2147483647),
    );
    signal.addEventListener("abort", stop, { once: true });
  });
}

export async function upload(
  user: User,
  body: string,
  signal: AbortSignal,
  waitForExpiry = false,
) {
  const { epoch, capturedAt } = await cloud<{
    epoch: string;
    capturedAt: number;
  }>(user, JSON.stringify({ action: "epoch" }), signal);
  for (;;) {
    try {
      return await cloud<{ created: boolean }>(
        user,
        body,
        signal,
        epoch,
        capturedAt,
      );
    } catch (e) {
      if (!(waitForExpiry && e instanceof ExpiryPending)) throw e;
      // Retry this exact result in its original archive generation.
      await delayExpiry(e.retryAfterMs, signal);
    }
  }
}
