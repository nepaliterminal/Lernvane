import {
  packetTitleLimit,
  packetTopicLimit,
  validReviewPacket,
} from "./review-packet-schema.js";
import type { Subject } from "./model.ts";

export type ReviewPacket = {
  id: string;
  subject: string;
  testDate: string;
  title: string;
  text: string;
  topics: string[];
};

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
  return packetTopics(
    text
      .split(/\r?\n/)
      .map(
        (line) =>
          /^\s*(?:[-*•]+|\d{1,2}[.)]|#{1,6})\s+(.+)/.exec(line)?.[1] ?? "",
      )
      .filter((line) => line.length <= packetTitleLimit)
      .join("\n"),
  ).slice(0, packetTopicLimit);
}

export function packetCoachContext(packet: ReviewPacket, subjectName: string) {
  const textBudget = 23_000;
  let text = packet.text;
  const serialize = () =>
    JSON.stringify({
      studentProvidedReviewPacket: {
        title: packet.title,
        subject: subjectName.slice(0, 200),
        testDate: packet.testDate,
        confirmedTopics: packet.topics,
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
