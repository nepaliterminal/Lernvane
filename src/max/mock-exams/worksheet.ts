export const teacherLimits = { pages: 40, characters: 60000 };

export function worksheetRequest(count: number) {
  return `Briefly describe the style you observed, then write ${count} original, numbered practice questions in that style. Include all material needed to answer them. Use Markdown. Put column arithmetic and other spacing-sensitive work in fenced code blocks. Do not give solutions beside the questions. After the last question, write ANSWER KEY on a line by itself, followed by numbered worked answers or a marking guide.`;
}

export function splitWorksheet(text: string) {
  const key =
    /^[ \t]*(?:#{1,6}[ \t]+)?(?:\*\*)?answer key\b[ \t:*#]*\r?$/im.exec(text);
  if (!key) return { paper: text.trim(), key: "" };
  return {
    paper: text.slice(0, key.index).trim(),
    key: text.slice(key.index + key[0].length).trim(),
  };
}
