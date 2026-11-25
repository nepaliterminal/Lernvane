import { useCallback, useSyncExternalStore } from "react";
import type { MaxToolProps } from "../../maxTools";
import { studySnapshot, identifySessions, MAX_BACKUP_BYTES } from "./snapshot";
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

export async function cloud<T>(
  user: User,
  body: string,
  signal?: AbortSignal,
  epoch?: string,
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
      Authorization: "Bearer " + token,
    },
    body,
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result)
    throw Error(result?.error || "Cloud storage is unavailable. Try again.");
  return result as T;
}

export function backupBody(s: State, uid: string) {
  let workspace = studySnapshot(s);
  if (workspace.sessions.some((session) => !session.id)) {
    const key = "cramly:max:history-device:" + uid;
    let device = localStorage.getItem(key);
    if (!device) {
      device = crypto.randomUUID();
      localStorage.setItem(key, device);
    }
    workspace = identifySessions(workspace, device);
  }
  const data = JSON.stringify(workspace);
  if (new Blob([data]).size > MAX_BACKUP_BYTES)
    throw Error(
      "Cloud backups must be 4 MiB or smaller. Use Settings for a file backup.",
    );
  return '{"action":"save","workspace":' + data + "}";
}

export async function upload(user: User, body: string, signal: AbortSignal) {
  const { epoch } = await cloud<{ epoch: string }>(
    user,
    JSON.stringify({ action: "epoch" }),
    signal,
  );
  return cloud<{ created: boolean }>(user, body, signal, epoch);
}
