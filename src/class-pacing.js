const WEEK_MS = 7 * 86400000;
export const MAX_UNITS = 40;
export const MAX_UNIT_WEEKS = 52;
export const MAX_CLASS_NAME = 80;
export const MAX_UNIT_TITLE = 120;

export function validStartDate(value) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d\d-\d\d$/.test(value))
    return false;
  const time = Date.parse(value);
  return (
    Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
  );
}

export function unitWeeks(units) {
  let startWeek = 1;
  return units.map((unit) => {
    const endWeek = startWeek + unit.weeks - 1;
    const range = { ...unit, startWeek, endWeek };
    startWeek = endWeek + 1;
    return range;
  });
}

export function classWeek(startDate, now = Date.now()) {
  return Math.floor((now - Date.parse(startDate)) / WEEK_MS) + 1;
}
