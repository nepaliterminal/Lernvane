export const packetLimit = 20;
export const packetTextLimit = 20_000;
export const packetTitleLimit = 120;
export const packetTopicLimit = 12;

const bounded = (value, max) =>
  typeof value === "string" && !!value.trim() && value.length <= max;
const isDate = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value + "T00:00:00Z")) &&
  new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
const unique = (values) => new Set(values).size === values.length;

export const validReviewPacket = (value) =>
  value &&
  bounded(value.id, 200) &&
  bounded(value.subject, 200) &&
  isDate(value.testDate) &&
  bounded(value.title, packetTitleLimit) &&
  bounded(value.text, packetTextLimit) &&
  Array.isArray(value.topics) &&
  value.topics.length > 0 &&
  value.topics.length <= packetTopicLimit &&
  value.topics.every((topic) => bounded(topic, packetTitleLimit)) &&
  unique(value.topics.map((topic) => topic.trim().toLowerCase()));

export const validReviewPackets = (value) =>
  Array.isArray(value) &&
  value.length <= packetLimit &&
  value.every(validReviewPacket) &&
  unique(value.map((p) => p.id)) &&
  unique(value.map((p) => JSON.stringify([p.subject, p.testDate])));
