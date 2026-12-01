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
export function curriculumContext(p: CurriculumProfile, day: string) {
  const period = curriculumPeriod(p, day);
  return JSON.stringify({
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
    source: {
      name: p.sourceName,
      url: p.sourceUrl,
      status:
        "Student-provided, not independently verified. URL is a reference only; its content has NOT been fetched.",
    },
    curriculumMaterial: p.material,
  });
}
