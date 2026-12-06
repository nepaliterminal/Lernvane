import { validCurriculum } from "./curriculum-schema.js";

export type CurriculumUnit = {
  id: string;
  title: string;
  detail: string;
  quarter: number;
  startWeek: number;
  endWeek: number;
};
export type CurriculumProfile = {
  scope: "school" | "county" | "state";
  school: string;
  county: string;
  state: string;
  grade: string;
  course: string;
  subjectId?: string;
  yearStart: string;
  automatic: boolean;
  weeksPerQuarter: number;
  quarter: number;
  week: number;
  sourceName: string;
  sourceUrl: string;
  material: string;
  currentTopic: string;
  units: CurriculumUnit[];
  orderChange?: { studyingId: string; deferredId: string };
};
export function emptyCurriculum(day: string): CurriculumProfile {
  return {
    scope: "school",
    school: "",
    county: "",
    state: "",
    grade: "",
    course: "",
    yearStart: day,
    automatic: false,
    weeksPerQuarter: 9,
    quarter: 1,
    week: 1,
    sourceName: "",
    sourceUrl: "",
    material: "",
    currentTopic: "",
    units: [],
  };
}
export function curriculumPeriod(p: CurriculumProfile, day: string) {
  if (!p.automatic)
    return {
      quarter: p.quarter,
      week: p.week,
      outsideYear: false,
      label: "Set by you",
    };
  // UTC calendar days avoid daylight-saving time changing the school week.
  const elapsed = Math.floor(
    (Date.parse(day + "T00:00:00Z") - Date.parse(p.yearStart + "T00:00:00Z")) /
      604800000,
  );
  if (elapsed < 0 || elapsed >= p.weeksPerQuarter * 4)
    return {
      quarter: 0,
      week: 0,
      outsideYear: true,
      label:
        elapsed < 0
          ? "School year hasn’t started"
          : "Outside your school-year estimate",
    };
  return {
    quarter: Math.floor(elapsed / p.weeksPerQuarter) + 1,
    week: (elapsed % p.weeksPerQuarter) + 1,
    outsideYear: false,
    label: "Calendar estimate · breaks not included",
  };
}
export function currentCurriculumUnits(p: CurriculumProfile, day: string) {
  const period = curriculumPeriod(p, day);
  return p.units.filter(
    (u) =>
      u.quarter === period.quarter &&
      u.startWeek <= period.week &&
      u.endWeek >= period.week,
  );
}
export function curriculumTopic(p: CurriculumProfile, day: string) {
  return (
    p.currentTopic.trim() ||
    currentCurriculumUnits(p, day)
      .map((u) => u.title)
      .join(" + ")
  );
}
export type TeacherOrderChange = {
  studying: { id?: string; title: string };
  deferred: { id?: string; title: string };
  studyingWeeks: number;
  deferredWeeks: number;
  returnQuarter: number;
  returnWeek: number;
  shareWeeks?: boolean;
};
export function changeTeacherOrder(
  p: CurriculumProfile,
  change: TeacherOrderChange,
  day: string,
  createId = () => crypto.randomUUID(),
): CurriculumProfile {
  const period = curriculumPeriod(p, day);
  if (period.outsideYear)
    throw Error(
      "Set your current quarter and week before changing the unit order.",
    );
  const resolve = (choice: TeacherOrderChange["studying"]): CurriculumUnit => {
    if (choice.id) {
      const unit = p.units.find((u) => u.id === choice.id);
      if (!unit) throw Error("That unit changed. Select it again.");
      return { ...unit };
    }
    const title = choice.title.trim();
    if (!title || title.length > 300)
      throw Error("Give each unit a name (up to 300 characters).");
    return {
      id: createId(),
      title,
      detail: "",
      quarter: 1,
      startWeek: 1,
      endWeek: 1,
    };
  };
  const studying = resolve(change.studying);
  const deferred = resolve(change.deferred);
  if (
    studying.id === deferred.id ||
    ((!change.studying.id || !change.deferred.id) &&
      studying.title.toLowerCase() === deferred.title.toLowerCase())
  )
    throw Error(
      "Choose two different units: the one you’re studying and the one returning later.",
    );
  const weeks = [change.studyingWeeks, change.deferredWeeks];
  if (
    !weeks.every((n) => Number.isInteger(n) && n >= 1 && n <= p.weeksPerQuarter)
  )
    throw Error("Enter a whole number of weeks for each unit.");
  const studyingEnd = period.week + change.studyingWeeks - 1;
  const deferredEnd = change.returnWeek + change.deferredWeeks - 1;
  if (studyingEnd > p.weeksPerQuarter || deferredEnd > p.weeksPerQuarter)
    throw Error(
      "A unit’s duration goes past the quarter. Choose fewer weeks or a different return week.",
    );
  const currentEndIndex =
    (period.quarter - 1) * p.weeksPerQuarter + studyingEnd;
  const returnIndex =
    (change.returnQuarter - 1) * p.weeksPerQuarter + change.returnWeek;
  if (returnIndex <= currentEndIndex)
    throw Error(
      "Schedule the skipped unit after the unit you’re studying now.",
    );
  Object.assign(studying, {
    quarter: period.quarter,
    startWeek: period.week,
    endWeek: studyingEnd,
  });
  Object.assign(deferred, {
    quarter: change.returnQuarter,
    startWeek: change.returnWeek,
    endWeek: deferredEnd,
  });
  const next = {
    ...p,
    currentTopic: "",
    units: [
      ...p.units.filter((u) => u.id !== studying.id && u.id !== deferred.id),
      studying,
      deferred,
    ].sort((a, b) => a.quarter - b.quarter || a.startWeek - b.startWeek),
    orderChange: { studyingId: studying.id, deferredId: deferred.id },
  };
  if (!validCurriculum(next))
    throw Error(
      "Check the return quarter and week. A curriculum can contain up to 60 mapped units.",
    );
  const overlaps = overlappingOrderUnits(next);
  if (overlaps.length && !change.shareWeeks)
    throw Error(
      `Other topics are already scheduled in these weeks: ${overlaps.map((u) => u.title).join(", ")}. Choose different weeks or explicitly keep them together.`,
    );
  return next;
}
export function overlappingOrderUnits(p: CurriculumProfile) {
  if (!p.orderChange) return [];
  const ids = [p.orderChange.studyingId, p.orderChange.deferredId];
  const moved = p.units.filter((u) => ids.includes(u.id));
  return p.units.filter(
    (u) =>
      !ids.includes(u.id) &&
      moved.some(
        (m) =>
          u.quarter === m.quarter &&
          u.startWeek <= m.endWeek &&
          u.endWeek >= m.startWeek,
      ),
  );
}
export function unitPeriodLabel(unit: CurriculumUnit) {
  return `Quarter ${unit.quarter}, ${unit.startWeek === unit.endWeek ? `week ${unit.startWeek}` : `weeks ${unit.startWeek}–${unit.endWeek}`}`;
}
export function curriculumContext(p: CurriculumProfile, day: string) {
  const period = curriculumPeriod(p, day);
  const context = JSON.stringify({
    purpose: "Curriculum-aware study coaching",
    date: day,
    alignment: p.scope,
    school: p.school,
    countyOrDistrict: p.county,
    stateOrRegion: p.state,
    grade: p.grade,
    course: p.course,
    pacing: period,
    studentTopicOverride: p.currentTopic,
    currentUnits: currentCurriculumUnits(p, day).slice(0, 6),
    unitSchedule: p.units.map(({ title, quarter, startWeek, endWeek }) => ({
      title,
      quarter,
      startWeek,
      endWeek,
    })),
    teacherOrderChange: p.orderChange
      ? {
          taughtEarlier: p.units.find(
            (u) => u.id === p.orderChange!.studyingId,
          ),
          postponedUntil: p.units.find(
            (u) => u.id === p.orderChange!.deferredId,
          ),
          priority:
            "Student-reported teacher change. The adjusted unit weeks supersede the original syllabus order. A deferred unit is only current when its new week range matches.",
        }
      : undefined,
    source: {
      name: p.sourceName,
      url: p.sourceUrl,
      status:
        "Student-provided, not independently verified. URL is a reference only; its content has NOT been fetched.",
    },
    curriculumMaterial: p.material,
  });
  // Reserve space for the bounded recent conversation. Never let textAI's
  // generic 60k cap silently remove syllabus text or the end of the JSON.
  if (context.length > 55000)
    throw Error(
      "Your curriculum and unit details are too long for one coach request. Shorten the syllabus or unit details in Edit curriculum & pacing, then ask again. Nothing has been removed from your saved curriculum.",
    );
  return context;
}
