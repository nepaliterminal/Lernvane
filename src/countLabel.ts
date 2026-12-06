export function countLabel(
  count: number,
  singular: string,
  plural = singular + "s",
) {
  return `${count} ${countNoun(count, singular, plural)}`;
}

export function countNoun(
  count: number | bigint,
  singular: string,
  plural = singular + "s",
) {
  return count === 1 || count === 1n ? singular : plural;
}
