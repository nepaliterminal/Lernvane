// Keep previews plain and bounded. The full note uses the Markdown renderer.
export function noteExcerpt(body: string, limit: number) {
  const text = body
    .slice(0, limit * 5 + 256)
    .replace(
      /^\s{0,3}(?:```[^\n]*|~~~[^\n]*|#{1,6}\s+|>\s*|[-+*]\s+(?:\[[ xX]\]\s+)?)/gm,
      "",
    )
    .replace(/!?\[([^\]\n]*)\]\([^\n)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|`)(.+?)\1/g, "$2")
    .replace(/(^|\s)([*_])([^\s*_][^*_\n]*?)\2(?=\W|$)/g, "$1$3")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > limit ? text.slice(0, limit).trimEnd() + "…" : text;
}
