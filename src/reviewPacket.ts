import {
  packetQuestions,
  questionTopic,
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

export function suggestPacketTopics(text: string) {
  const labels = packetQuestions(text)
    .filter(
      (q) =>
        q.starred ||
        q.numbered ||
        /^(?:[-*•]+|#{1,6})\s+/.test(q.label) ||
        q.label.includes("?"),
    )
    .sort((a, b) => Number(b.starred) - Number(a.starred))
    .map((q) => questionTopic(q.label).slice(0, packetTitleLimit));
  return packetTopics(labels.join("\n")).slice(0, packetTopicLimit);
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
