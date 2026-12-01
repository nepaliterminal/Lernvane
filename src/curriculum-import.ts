import type { CurriculumProfile, CurriculumUnit } from "./curriculum";
import { curriculumPeriod } from "./curriculum.ts";
import { today } from "./model.ts";

const labels = {
  school: "school",
  "school name": "school",
  county: "county",
  district: "county",
  "county / district": "county",
  state: "state",
  region: "state",
  "state / region": "state",
  grade: "grade",
  "grade level": "grade",
  course: "course",
  subject: "course",
  "course name": "course",
} as const;
type Field = (typeof labels)[keyof typeof labels];
type Topic = Omit<CurriculumUnit, "id">;

export function parseCurriculumScreenshot(
  text: string,
  quarter: number,
  weeksPerQuarter: number,
) {
  const fields: Partial<Record<Field, string>> = {};
  const units: Topic[] = [];
  const warnings = new Set<string>();
  let activeQuarter: number | undefined = quarter;
  let explicitQuarter = false;
  let weekTable = false;
  let quarterTable = false;
  let current: Topic | undefined;
  let pending: Omit<Topic, "title" | "detail"> | undefined;
  for (const raw of text.replace(/[–—−]/g, "-").split(/\r?\n/)) {
    let line = raw
      .trim()
      .replace(/^[|•]\s*/, "")
      .replace(/^[-*]\s+(?=(?:weeks?\b|quarter\b|q\s*\d))/i, "")
      .replace(/\s*\|$/, "");
    if (!line) continue;
    const field = line.match(/^([a-z /]+)\s*:\s*(.+)$/i);
    const label = field?.[1].trim().toLowerCase();
    const key =
      label && Object.hasOwn(labels, label)
        ? labels[label as keyof typeof labels]
        : undefined;
    if (key && field) {
      if (field[2].length <= 300) fields[key] = field[2].trim();
      current = undefined;
      pending = undefined;
      continue;
    }
    if (
      /^(?:quarter\s*\|?\s*)?weeks?\s*(?:\||\s)\s*(?:topics?|units?|content)\b/i.test(
        line,
      )
    ) {
      weekTable = true;
      quarterTable = /^quarter/i.test(line);
      current = undefined;
      pending = undefined;
      continue;
    }
    if (quarterTable) {
      const row = line.match(
        /^(\d+)\s*(?:\|\s*|\s+)(\d{1,2}(?:\s*(?:-|to)\s*\d{1,2})?)\s*(?:\|\s*|\s+)(.+)$/i,
      );
      if (row) line = `Q${row[1]} Weeks ${row[2]}: ${row[3]}`;
      else if (/^\d+(?:\s*\||\s+\d)/.test(line)) {
        warnings.add(
          "A quarter-table row could not be read. It remains in the source text; add its topic and pacing below.",
        );
        current = undefined;
        pending = undefined;
        continue;
      }
    }
    const q = line.match(/^(?:quarter\s*:?\s*|q\s*)(\d+)\b\s*[:|.-]?\s*/i);
    if (q) {
      const number = Number(q[1]);
      activeQuarter = number >= 1 && number <= 4 ? number : undefined;
      if (!activeQuarter)
        warnings.add(
          "An unrecognized quarter was kept in the source text. Set its pacing below.",
        );
      explicitQuarter = true;
      current = undefined;
      pending = undefined;
      line = line.slice(q[0].length).trim();
      if (!line) continue;
    }
    if (weekTable && !quarterTable)
      line = line.replace(
        /^(\d{1,2}(?:\s*(?:-|to)\s*\d{1,2})?)\s*(?:[|:]\s*|\s+)(?=\S)/i,
        "Weeks $1: ",
      );
    const weeks = line.match(
      /^weeks?\s*(\d{1,2})(?:\s*(?:-|to)\s*(\d{1,2}))?\b/i,
    );
    if (weeks) {
      current = undefined;
      pending = undefined;
      const startWeek = Number(weeks[1]);
      const endWeek = Number(weeks[2] || weeks[1]);
      if (
        !activeQuarter ||
        startWeek < 1 ||
        endWeek < startWeek ||
        endWeek > weeksPerQuarter
      ) {
        warnings.add(
          "Some week ranges did not fit your quarter length. They remain in the source text; adjust pacing and add them below.",
        );
        continue;
      }
      if (!explicitQuarter)
        warnings.add(
          `Week ranges without a quarter use your current quarter (${quarter}).`,
        );
      const remainder = line
        .replace(weeks[0], "")
        .replace(/^[\s:|.,-]+|[\s:|,-]+$/g, "");
      const [title, ...objectives] = remainder.split(/\s*\|\s*|\t+|\s{2,}/);
      const range = { quarter: activeQuarter, startWeek, endWeek };
      if (title) {
        if (title.length > 300) {
          warnings.add(
            "A long topic was kept in the source text. Add a shorter title below.",
          );
          continue;
        }
        const detail = objectives
          .join("\n")
          .replace(/^(?:learning\s+)?objectives?\s*:\s*/i, "");
        if (detail.length > 2000)
          warnings.add(
            "Some objectives were kept only in the source text because they are long.",
          );
        current = {
          ...range,
          title,
          detail: detail.length <= 2000 ? detail : "",
        };
        units.push(current);
      } else pending = range;
      continue;
    }
    if (
      /^(?:quarter|weeks?|topic|unit|learning objectives?)(?:\s*\|.*)?$/i.test(
        line,
      )
    )
      continue;
    if (pending) {
      if (line.length <= 300) {
        current = { ...pending, title: line, detail: "" };
        units.push(current);
      }
      pending = undefined;
    } else if (current) {
      const detail = line.replace(/^(?:learning\s+)?objectives?\s*:\s*/i, "");
      const next = [current.detail, detail].filter(Boolean).join("\n");
      if (next.length <= 2000) current.detail = next;
      else
        warnings.add(
          "Some objectives were kept only in the source text because they are long.",
        );
    }
  }
  if (!units.length)
    warnings.add(
      "No supported weekly topics found. The full text is included; add topics and any missing details below.",
    );
  return { fields, units, warnings: [...warnings] };
}

// Apply only after review. Existing metadata, notes and custom pacing survive.
export function previewCurriculumScreenshot(
  draft: CurriculumProfile,
  text: string,
  day = today(),
) {
  return parseCurriculumScreenshot(
    text,
    curriculumPeriod(draft, day).quarter,
    draft.weeksPerQuarter,
  );
}

export function applyCurriculumScreenshot(
  draft: CurriculumProfile,
  text: string,
  filename: string,
  makeId: () => string,
  day = today(),
) {
  const material = draft.material.trim();
  const imported = text.trim();
  if (!imported) throw Error("Add some screenshot text before using it.");
  const combined = material.includes(imported)
    ? draft.material
    : [material, imported].filter(Boolean).join("\n\n");
  if (combined.length > 40000)
    throw Error(
      "The combined curriculum text exceeds 40,000 characters. Shorten the text before importing.",
    );
  const parsed = previewCurriculumScreenshot(draft, imported, day);
  const sameTopic = (a: Topic, b: Topic) =>
    a.title.toLowerCase() === b.title.toLowerCase() &&
    a.quarter === b.quarter &&
    a.startWeek === b.startWeek &&
    a.endWeek === b.endWeek;
  const additions: Topic[] = [];
  const existing = draft.units.map((u) => ({ ...u }));
  const warnings = new Set(parsed.warnings);
  for (const unit of parsed.units) {
    const match = [...existing, ...additions].find((old) =>
      sameTopic(old, unit),
    );
    if (!match) additions.push({ ...unit });
    else if (unit.detail) {
      const seen = new Set(match.detail.split("\n"));
      const extra = unit.detail.split("\n").filter((line) => {
        if (seen.has(line)) return false;
        seen.add(line);
        return true;
      });
      // Do not normalize or deduplicate the student's existing notes.
      const detail = [match.detail, ...extra].filter(Boolean).join("\n");
      if (detail.length <= 2000) match.detail = detail;
      else
        warnings.add(
          "A matching topic has more objectives than fit. Its additional objectives remain in the source text.",
        );
    }
  }
  if (draft.units.length + additions.length > 60)
    throw Error(
      "This import would exceed 60 topics. Import a smaller section or remove topics first.",
    );
  const next = {
    ...draft,
    material: combined,
    sourceName: draft.sourceName || filename.slice(0, 300),
    units: [...existing, ...additions.map((u) => ({ ...u, id: makeId() }))],
  };
  let filled = 0;
  for (const field of Object.keys(parsed.fields) as Field[]) {
    if (!next[field].trim()) {
      next[field] = parsed.fields[field]!;
      filled++;
    }
  }
  return {
    draft: next,
    added: additions.length,
    updated: existing.filter((u, i) => u.detail !== draft.units[i].detail)
      .length,
    filled,
    warnings: [...warnings],
  };
}
