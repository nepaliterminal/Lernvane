import type { State } from "../../model";
export const MAX_BACKUP_BYTES: number;
export const BACKUP_REQUEST_BYTES: number;
export function studySnapshot(
  value: unknown,
  options?: { trustArchivedExpiry?: boolean },
): State;
