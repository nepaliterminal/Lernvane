import {
  packetQuestions,
  questionTopic,
  selectablePacketQuestions,
  starredQuestions,
} from "./packetQuestions.ts";
import {
  packetLimit,
  packetTitleLimit,
  packetTopicLimit,
  validReviewPacket,
} from "./review-packet-schema.js";
import type { State, Subject } from "./model.ts";

export type ReviewPacket = {
  id: string;
  subject: string;
  testDate: string;
  title: string;
  text: string;
  topics: string[];
};

export function sameReviewPacket(a?: ReviewPacket, b?: ReviewPacket) {
  return (
    a === b ||
    (!!a &&
      !!b &&
      a.id === b.id &&
      a.subject === b.subject &&
      a.testDate === b.testDate &&
      a.title === b.title &&
      a.text === b.text &&
      a.topics.length === b.topics.length &&
      a.topics.every((topic, i) => topic === b.topics[i]))
  );
}

export function workspacePackets(
  packets: readonly ReviewPacket[] | undefined,
  subjects: readonly Pick<Subject, "id">[],
) {
  return (Array.isArray(packets) ? packets : []).filter(
    (p) => validReviewPacket(p) && subjects.some((s) => s.id === p.subject),
  );
}

export function matchingPacket(
  packets: readonly ReviewPacket[],
  subject: string | null,
  testDate: string,
) {
  return packets.find((p) => p.subject === subject && p.testDate === testDate);
}

export function upsertReviewPacket(
  state: State,
  packet: ReviewPacket,
): { state: State } | { error: string } {
  if (!state.subjects.some((subject) => subject.id === packet.subject))
    return {
      error:
        "This subject was removed. Choose another subject to save your packet.",
    };
  if (!validReviewPacket(packet))
    return { error: "Check the packet’s title, date, text and topics." };

  const packets = workspacePackets(state.reviewPackets, state.subjects).filter(
    (saved) => saved.id !== packet.id,
  );
  if (matchingPacket(packets, packet.subject, packet.testDate))
    return {
      error:
        "There’s already a packet for this subject and date. Edit it or choose another date.",
    };
  if (packets.length >= packetLimit)
    return {
      error:
        "You’ve reached the review packet limit. Remove an old packet before adding another.",
    };
  return { state: { ...state, reviewPackets: [...packets, packet] } };
}

export function packetTopics(text: string) {
  const seen = new Set<string>();
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => {
      const key = line.toLowerCase();
      if (!line || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

const skillMatchers: [string, RegExp][] = [
  [
    "Benchmark fraction estimation",
    /\b(?:benchmark|estimate|round(?:ing|ed)?|closest to)\b/i,
  ],
  [
    "Mixed-number arithmetic",
    /\d+\s+\d+\/\d+|\bmixed\s+number/i,
  ],
  [
    "Fraction multiplication",
    /(?:\d+\/\d+.*(?:×|\*|\\times|\bof\b|multipl)|(?:multipl(?:y|ying|ication)|product\s+of).*(?:\d+\/\d+|fraction))/i,
  ],
  [
    "Fraction division",
    /(?:\d+\/\d+.*(?:÷|\\div|divid)|(?:divid(?:e|ing|ed)|division|quotient\s+of).*(?:\d+\/\d+|fraction))/i,
  ],
  [
    "Adding unlike fractions",
    /(?:\d+\/\d+\s*\+\s*\d+\/\d+|\b(?:add(?:ing)?|sum\s+of)\s+(?:unlike\s+)?(?:fraction|\d+\/\d+|\d+\s+\d+\/\d+))/i,
  ],
  [
    "Subtracting unlike fractions",
    /(?:\d+\/\d+\s*[-−]\s*\d+\/\d+|\b(?:subtract(?:ing)?|difference\s+of)\s+(?:unlike\s+)?(?:fraction|\d+\/\d+|\d+\s+\d+\/\d+))/i,
  ],
  [
    "Simplifying fractions",
    /\b(?:simplif(?:y|ying)|lowest\s+terms|reduce\s+fraction)/i,
  ],
  [
    "Multi-step word problems",
    /\b(?:left|remaining|total|altogether|how\s+many|how\s+much|cups?|yards?|miles?|hours?|recipe|yogurt|oats|pizza|ribbon)\b/i,
  ],
];

function cleanTopicPhrase(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (cleaned.length <= packetTitleLimit) return cleaned;
  // Never truncate mid-word or mid-sentence.
  const slice = cleaned.slice(0, packetTitleLimit);
  const boundary = slice.lastIndexOf(" ");
  return (boundary > 20 ? slice.slice(0, boundary) : slice).replace(/[,;:\-]+$/, "").trim();
}

export function suggestPacketTopics(text: string) {
  const rows = selectablePacketQuestions(text);
  const groups = new Map<string, { starred: boolean; count: number }>();
  const add = (topic: string, starred: boolean) => {
    const key = topic.trim();
    if (!key) return;
    const existing = groups.get(key);
    if (existing) {
      existing.starred = existing.starred || starred;
      existing.count++;
    } else {
      groups.set(key, { starred, count: 1 });
    }
  };
  for (const row of rows) {
    const combined = (row.context ? row.context + " " : "") + row.label;
    const matched = skillMatchers.filter(([, re]) => re.test(combined));
    if (matched.length) {
      for (const [skill] of matched) add(skill, row.starred);
    } else {
      const topic = cleanTopicPhrase(questionTopic(row.label));
      // Avoid emitting bare arithmetic expressions as topic titles.
      if (!/^[\d\s+\-−×*÷/=.()]+$/.test(topic)) add(topic, row.starred);
    }
  }
  return [...groups.entries()]
    .sort((a, b) => Number(b[1].starred) - Number(a[1].starred) || b[1].count - a[1].count)
    .map(([topic]) => topic)
    .slice(0, packetTopicLimit);
}

export function packetCoachContext(packet: ReviewPacket, subjectName: string) {
  const textBudget = 23_000;
  let text = packet.text;
  const stars = starredQuestions(text);
  // Reserve space for priorities even if a late page falls outside the excerpt.
  const priorities: string[] = [];
  for (const question of stars) {
    const sample = question.slice(0, 1000);
    if (JSON.stringify([...priorities, sample]).length > 6500) break;
    priorities.push(sample);
  }
  const serialize = () =>
    JSON.stringify({
      studentProvidedReviewPacket: {
        title: packet.title,
        subject: subjectName.slice(0, 200),
        testDate: packet.testDate,
        confirmedTopics: packet.topics,
        ...(stars.length
          ? { starredQuestions: priorities, starredCount: stars.length }
          : {}),
        text,
        excerpt: text.length < packet.text.length,
      },
    });
  let context = serialize();
  while (context.length > textBudget && text.length) {
    text = text.slice(0, Math.floor(text.length * 0.8));
    context = serialize();
  }
  return context;
}
