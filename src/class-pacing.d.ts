export const MAX_UNITS: number;
export const MAX_UNIT_WEEKS: number;
export const MAX_CLASS_NAME: number;
export const MAX_UNIT_TITLE: number;
export function validStartDate(value: unknown): value is string;
export function unitWeeks<T extends { weeks: number }>(
  units: T[],
): (T & { startWeek: number; endWeek: number })[];
export function classWeek(startDate: string, now?: number): number;
