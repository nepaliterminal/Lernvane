import { questionTopic, starredQuestions } from "./packetQuestions.ts";
import { curriculumPeriod, unitPeriodLabel } from "./curriculum.ts";
import type { CurriculumProfile, CurriculumUnit } from "./curriculum.ts";
import type { Mistake, Subject } from "./model.ts";
import type { ReviewPacket } from "./reviewPacket.ts";
import { suggestPacketTopics } from "./reviewPacket.ts";

// Bank entries are stored in the order they were added, without timestamps.
type BankEntry = Pick<
  Mistake,
  "subject" | "question" | "answer" | "resolved"
> & {
  explanation?: string;
  unit?: string;
};
type Topic = {
  id: string;
  title: string;
  pacing: string;
  mistakeCount: number;
  weight: number;
};
const DAY = 86_400_000;
const LOOKBACK_WEEKS = 3;
const PREP_DAYS = 14;
const commonWords = new Set([
  "about",
  "answer",
  "each",
  "explain",
  "find",
  "from",
  "given",
  "practice",
  "question",
  "solve",
  "that",
  "their",
  "then",
  "these",
  "this",
  "using",
  "what",
  "when",
  "where",
  "which",
  "with",
  "would",
  "your",
]);
const normalize = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+(?:\s*(?:\+\+|#))?|[=+#]/gu) ?? [])
    .map((token) => token.replace(/\s+/g, ""))
    .join(" ");
const keywords = (text: string) =>
  new Set(
    normalize(text)
      .split(" ")
      .filter((word) => word.length >= 3 && !commonWords.has(word)),
  );
const phrase = (text: string, target: string) =>
  !!target && ` ${text} `.includes(` ${target} `);

function calendarDay(value: string) {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? Date.parse(value + "T00:00:00Z")
    : NaN;
  return Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === value
    ? time
    : NaN;
}

export function forecastSubject(
  course: string,
  subjects: readonly Pick<Subject, "id" | "name">[],
  linkedSubjectId?: string,
) {
  if (linkedSubjectId && subjects.some(({ id }) => id === linkedSubjectId))
    return linkedSubjectId;
  const matches = subjects.filter(
    (subject) => normalize(subject.name) === normalize(course),
  );
  return matches.length === 1 ? matches[0].id : null;
}

function mistakeWeights(
  mistakes: readonly BankEntry[],
  subject: string | null,
  units: Pick<CurriculumUnit, "id" | "title" | "detail">[],
) {
  const candidates = units.map((unit) => ({
    id: unit.id,
    title: normalize(unit.title),
    titleWords: keywords(unit.title),
    detailWords: keywords(unit.detail),
  }));
  const seen = new Map<string, { count: number; recency: number }>();
  let eligible = 0;
  for (let i = mistakes.length - 1; i >= 0; i--) {
    const mistake = mistakes[i];
    if (mistake.resolved || (subject !== null && mistake.subject !== subject))
      continue;
    const recency = 1 / (1 + eligible++ / 4);
    const label = normalize(mistake.unit ?? "");
    const wording = [
      mistake.question,
      mistake.answer,
      mistake.explanation ?? "",
    ].map(normalize);
    const words = keywords([label, ...wording].join(" "));
    let best: string | undefined;
    let bestScore = 0;
    for (const unit of candidates) {
      const titleHits = [...unit.titleWords].filter((word) =>
        words.has(word),
      ).length;
      const detailHits = [...unit.detailWords].filter(
        (word) => !unit.titleWords.has(word) && words.has(word),
      ).length;
      const score =
        label && unit.title === label
          ? 1000
          : wording.some((part) => phrase(part, unit.title))
            ? 100 + unit.titleWords.size
            : titleHits + detailHits >= 2
              ? 2 * titleHits + detailHits
              : 0;
      if (score > bestScore) {
        best = unit.id;
        bestScore = score;
      } else if (score === bestScore) {
        best = undefined;
      }
    }
    if (best === undefined) continue;
    const totals = seen.get(best) ?? { count: 0, recency: 0 };
    totals.count++;
    totals.recency += recency;
    seen.set(best, totals);
  }
  return seen;
}

export function nextTestForecast({
  profile,
  mistakes,
  subject = null,
  courseSubject,
  today,
  testDate,
  packet,
}: {
  profile?: CurriculumProfile;
  mistakes: readonly BankEntry[];
  subject?: string | null;
  courseSubject?: string | null;
  today: string;
  testDate: string;
  packet?: ReviewPacket;
}) {
  const start = calendarDay(today);
  const test = calendarDay(testDate);
  const empty = (message: string, subjectMismatch = false) => ({
    message,
    subjectMismatch,
    topics: [] as Topic[],
    days: [] as { date: string; topic: Topic; minutes: number }[],
    startLater: false,
  });
  if (!Number.isFinite(start) || !Number.isFinite(test) || test < start)
    return empty("Choose a test date of today or later.");

  const leadDays = (test - start) / DAY;
  const packetObjective = (title: string, starred: boolean) => {
    const clean = title.replace(/\s+/g, " ").trim();
    if (/benchmark|estimate/i.test(clean))
      return {
        objective: "Estimate sums and differences accurately using 0, 1/2, and 1 benchmarks.",
        task: starred ? "Re-work your starred estimation problems step by step." : "Estimate 4 problems before solving exactly.",
      };
    if (/add|subtract/i.test(clean))
      return {
        objective: `Find common denominators and simplify answers for ${clean.toLowerCase()}.`,
        task: starred ? "Retry your starred fraction problems and check each denominator." : "Solve 3–5 problems and simplify every answer.",
      };
    if (/mixed[- ]number/i.test(clean))
      return {
        objective: "Convert mixed numbers accurately, compute, and rewrite answers in lowest terms.",
        task: starred ? "Work through your starred mixed-number questions." : "Complete 3 mixed-number problems and verify with estimation.",
      };
    if (/multipl|divid/i.test(clean))
      return {
        objective: `Apply the exact rule for ${clean.toLowerCase()} and simplify final results.`,
        task: starred ? "Review your starred problems and explain each step aloud." : "Solve 3–4 problems showing every intermediate step.",
      };
    if (/simplif/i.test(clean))
      return {
        objective: "Reduce fractions to lowest terms using the greatest common factor (GCF).",
        task: "Simplify 5 fractions and double-check that numerator and denominator share no factor > 1.",
      };
    if (/word problem/i.test(clean))
      return {
        objective: "Translate multi-step word problems into matching equations with clear units.",
        task: "Underline the quantity and unit asked for, solve, and check that your answer matches the question.",
      };
    return {
      objective: `Master key concepts and problem types for ${clean}.`,
      task: starred ? "Start with your starred question(s), then complete 2 similar practice problems." : "Do a short active-recall check and 2–3 practice problems.",
    };
  };
  if (packet && packet.testDate === testDate && packet.subject === subject && packet.topics.length) {
    // Auto-upgrade legacy raw-equation topics (e.g. "7/15 + 10/11") while preserving manual edits.
    const rawEquation = /^[\d\s+\-−×*÷/=.()]+$/;
    const staleRatio =
      packet.topics.filter((t) => rawEquation.test(t.trim())).length /
      packet.topics.length;
    const effectiveTopics =
      staleRatio >= 0.4 && packet.text?.trim()
        ? suggestPacketTopics(packet.text)
        : packet.topics;
    const priorities = starredQuestions(packet.text ?? "").map(q => questionTopic(q).slice(0,120));
    const labels = new Map<string, string>();
    for (const title of [...effectiveTopics, ...priorities]) {
      const normalized = title.toLowerCase();
      if (!labels.has(normalized)) labels.set(normalized, title);
    }
    const stars = new Set(priorities.map(t => t.toLowerCase()));
    const coverage = Array.from(labels.values()).map((title, index) => ({
      id: `${packet.id}/${index}`,
      title,
      detail: "",
    }));
    const weakness = mistakeWeights(mistakes, subject, coverage);
    const topics = coverage.map(({ id, title }) => {
      const bank = weakness.get(id);
      const isStarred = stars.has(title.toLowerCase());
      const guide = packetObjective(title, isStarred);
      return {
        id,
        title,
        starred: isStarred,
        pacing: isStarred ? "★ You asked for help" : "In your review packet",
        mistakeCount: bank?.count ?? 0,
        weight: 4 * (bank?.count ?? 0) + (bank?.recency ?? 0),
        objective: guide.objective,
        task: guide.task,
      };
    }).sort((a, b) => Number(b.starred) - Number(a.starred) || b.weight - a.weight);
    return forecastPlan(start, leadDays, topics);
  }
  if (!profile)
    return empty("No review packet matches this subject and date. Add one or set up your curriculum to build a forecast.");
  if (subject && courseSubject !== undefined && subject !== courseSubject)
    return empty(`The selected subject is not linked to your saved course, ${profile.course}. No review packet matches this subject and date.`, true);

  const zeroBasedWeek = (period: { quarter: number; week: number }) =>
    (period.quarter - 1) * profile.weeksPerQuarter + period.week - 1;
  const now = curriculumPeriod(profile, today);
  const onTest = profile.automatic ? curriculumPeriod(profile, testDate) : now;
  const testWeek =
    zeroBasedWeek(onTest) + (profile.automatic ? 0 : Math.floor(leadDays / 7));
  if (onTest.outsideYear || testWeek >= profile.weeksPerQuarter * 4)
    return empty(
      "That test date is outside your saved school-year pacing. Check the date or update your pacing.",
    );

  const firstWeek = Math.max(0, testWeek - LOOKBACK_WEEKS + 1);
  const unitWeek = (unit: CurriculumUnit, week: number) =>
    zeroBasedWeek({ quarter: unit.quarter, week });
  const onPace = profile.units.filter(
    (unit) =>
      unitWeek(unit, unit.startWeek) <= testWeek &&
      unitWeek(unit, unit.endWeek) >= firstWeek,
  );
  const override = profile.currentTopic.trim();
  const matchesOverride = (unit: CurriculumUnit) =>
    normalize(unit.title) === normalize(override);
  const matchingUnits = profile.units.filter(matchesOverride);
  const hasCurrentTopic =
    override &&
    !now.outsideYear &&
    zeroBasedWeek(now) >= firstWeek &&
    !onPace.some(matchesOverride) &&
    !matchingUnits.some((unit) => unit.id === profile.orderChange?.deferredId);
  const mappedOverride = matchingUnits[0];
  const overrideUnit = hasCurrentTopic
    ? (mappedOverride ?? {
        id: "/current-topic/",
        title: override,
        detail: "",
        quarter: now.quarter,
        startWeek: now.week,
        endWeek: now.week,
      })
    : undefined;
  if (overrideUnit && !mappedOverride) {
    while (profile.units.some((unit) => unit.id === overrideUnit.id))
      overrideUnit.id += "/";
  }
  const eligible = overrideUnit ? [...onPace, overrideUnit] : onPace;
  if (!eligible.length)
    return empty(
      "No topics are mapped to the weeks before this test. Edit your curriculum and map topics to weeks to build a forecast.",
    );

  const weakness = mistakeWeights(
    mistakes,
    subject,
    overrideUnit && !mappedOverride
      ? [...profile.units, overrideUnit]
      : profile.units,
  );
  const topics = eligible
    .map((unit) => {
      const bank = weakness.get(unit.id);
      const reordered =
        unit.id === profile.orderChange?.studyingId
          ? "Teacher moved earlier"
          : unit.id === profile.orderChange?.deferredId
            ? "Teacher’s rescheduled unit"
            : "On pacing";
      return {
        id: unit.id,
        title: unit.title,
        pacing:
          unit === overrideUnit
            ? "Your saved current topic"
            : `${reordered} · ${unitPeriodLabel(unit)}`,
        mistakeCount: bank?.count ?? 0,
        weight: 4 * (bank?.count ?? 0) + (bank?.recency ?? 0),
      };
    })
    .sort((a, b) => b.weight - a.weight);

  return forecastPlan(start, leadDays, topics);
}

function forecastPlan(start: number, leadDays: number, topics: Topic[]) {
  const visits = new Map<string, number>();
  const sessionCount = Math.max(1, Math.min(leadDays, PREP_DAYS));
  const days = Array.from({ length: sessionCount }, (_, i) => {
    const firstPass = topics[i];
    const priority = (topic: Topic) =>
      (4 + topic.weight) / (1 + (visits.get(topic.id) ?? 0));
    const topic =
      firstPass ??
      topics.reduce((best, next) =>
        priority(next) > priority(best) ? next : best,
      );
    visits.set(topic.id, (visits.get(topic.id) ?? 0) + 1);
    return {
      date: new Date(start + (Math.max(0, leadDays - sessionCount) + i) * DAY)
        .toISOString()
        .slice(0, 10),
      topic,
      minutes: topic.mistakeCount
        ? 20 + 5 * Math.min(2, topic.mistakeCount)
        : 15,
    };
  });
  return { message: "", subjectMismatch: false, topics, days, startLater: leadDays > PREP_DAYS };
}
