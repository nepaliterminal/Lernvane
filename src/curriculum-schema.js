const bounded = (v, max) => typeof v === "string" && v.length <= max;
const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
export function validCurriculum(v) {
  return (
    !!v &&
    typeof v === "object" &&
    ["school", "county", "state"].includes(v.scope) &&
    [
      "school",
      "county",
      "state",
      "grade",
      "course",
      "sourceName",
      "currentTopic",
    ].every((k) => bounded(v[k], 300)) &&
    (v.subjectId === undefined ||
      (typeof v.subjectId === "string" && !!v.subjectId.trim())) &&
    bounded(v.sourceUrl, 2000) &&
    (!v.sourceUrl || /^https?:\/\/\S+$/i.test(v.sourceUrl)) &&
    bounded(v.material, 40000) &&
    typeof v.automatic === "boolean" &&
    integer(v.quarter, 1, 4) &&
    integer(v.week, 1, 16) &&
    integer(v.weeksPerQuarter, 1, 16) &&
    v.week <= v.weeksPerQuarter &&
    typeof v.yearStart === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v.yearStart) &&
    Number.isFinite(Date.parse(v.yearStart + "T00:00:00Z")) &&
    new Date(v.yearStart + "T00:00:00Z").toISOString().slice(0, 10) ===
      v.yearStart &&
    Array.isArray(v.units) &&
    v.units.length <= 60 &&
    v.units.every(
      (u) =>
        u &&
        bounded(u.id, 100) &&
        bounded(u.title, 300) &&
        u.title.trim() &&
        bounded(u.detail, 2000) &&
        integer(u.quarter, 1, 4) &&
        integer(u.startWeek, 1, v.weeksPerQuarter) &&
        integer(u.endWeek, u.startWeek, v.weeksPerQuarter),
    ) &&
    new Set(v.units.map((u) => u.id)).size === v.units.length &&
    (v.orderChange === undefined ||
      (!!v.orderChange &&
        bounded(v.orderChange.studyingId, 100) &&
        bounded(v.orderChange.deferredId, 100) &&
        v.orderChange.studyingId !== v.orderChange.deferredId &&
        [v.orderChange.studyingId, v.orderChange.deferredId].every((id) =>
          v.units.some((u) => u.id === id),
        )))
  );
}
