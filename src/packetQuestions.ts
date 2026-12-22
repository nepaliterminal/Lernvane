// Keep the marker in editable packet text so the source, backups and coach agree.
const star = /[★☆⭐🌟✩✭✮✯✰]\uFE0F?/gu;
const number =
  /^(?:(?:q(?:uestion)?\s*)?\d{1,3}[.)\]:](?!\d)|\(\d{1,3}\)|q(?:uestion)?\s*\d{1,3}\b)\s*/i;
const bullet = /^(?:[-*•]+|#{1,6})\s+/;
const startsQuestion =
  /^(?:what|which|who|how|why|when|where|compare|contrast|define|describe|discuss|draw|explain|identify|label|list|name|show|solve|simplify|evaluate|find|calculate|write)\b/i;
const chromeLine =
  /^(?:name|date|period|class|teacher|score|block|grade)\s*[:_]/i;
const pageMarker = /^page\s+\d+(?:\s+of\s+\d+)?$/i;
const instructionOrExample =
  /^(?:(?:directions?|instructions?|worked\s+example|example(?:\s+\d+)?|note|remember|tip|hint|part\s+[a-z0-9]+|section\s+[a-z0-9]+)\s*[:.–—-]|(?:solve|estimate|find|multiply|divide|add|subtract|simplify|evaluate)\s+(?:each|the\s+following)\b)/i;

export function isPacketChrome(label: string) {
  const first = label.split("\n")[0].trim();
  return (
    !first ||
    chromeLine.test(first) ||
    pageMarker.test(first) ||
    instructionOrExample.test(first)
  );
}

export function packetQuestions(text: string) {
  const rows: {
    line: number;
    label: string;
    starred: boolean;
    numbered: boolean;
    context?: string;
  }[] = [];
  let pending = false,
    gap = true;
  let sectionContext = "";
  const seenCounts = new Map<string, number>();
  for (const raw of text.split(/\r?\n/)) {
    const clean = raw.replace(star, "").trim().toLowerCase();
    if (clean) seenCounts.set(clean, (seenCounts.get(clean) ?? 0) + 1);
  }
  for (const [line, raw] of text.split(/\r?\n/).entries()) {
    const clean = raw.replace(star, "").trim();
    if (!clean) {
      if (raw.trim()) pending = true;
      else {
        pending = false;
        gap = true;
      }
      continue;
    }
    // Ordinary Markdown bullets and multiplication are not requests for help.
    const starred =
      pending || clean !== raw.trim() || /^\*\s*\d{1,3}[.)]\s+/.test(clean);
    pending = false;
    // A check or pen mark is often read as a short token before the number.
    // Treat the number as a new row but keep the original transcription editable.
    const label = clean
      .replace(/^\*\s*(?=\d{1,3}[.)]\s)/, "")
      .replace(/^(?:[+✓✔Oo]|[vV]{1,2}[’']?)\s+(?=\d{1,3}[.)]\s)/, "");
    const numbered = number.test(label);
    const previous = rows.at(-1);
    const repeatedHeader =
      !numbered &&
      !starred &&
      (seenCounts.get(clean.toLowerCase()) ?? 0) >= 2 &&
      clean.length <= 100;
    if (repeatedHeader) {
      gap = true;
      continue;
    }
    if (!numbered && instructionOrExample.test(label) && !starred) {
      sectionContext = label;
    }
    if (
      !gap &&
      previous &&
      !numbered &&
      !starred &&
      !bullet.test(label) &&
      !chromeLine.test(label) &&
      !pageMarker.test(label) &&
      !instructionOrExample.test(label) &&
      !startsQuestion.test(label) &&
      !(/\?$/.test(label) && /[?!.]$/.test(previous.label))
    ) {
      previous.label += "\n" + label;
    } else {
      rows.push({
        line,
        label,
        starred,
        numbered,
        ...(numbered && sectionContext ? { context: sectionContext } : {}),
      });
    }
    gap = false;
  }
  return rows;
}

/**
 * Returns selectable questions for the packet UI. When numbered questions exist,
 * excludes page headers, footers, Name/Date fields, instructions, worked examples
 * and section descriptions while preserving direction context on each question.
 */
export function selectablePacketQuestions(text: string) {
  const rows = packetQuestions(text);
  const numbered = rows.filter((row) => row.numbered);
  if (numbered.length > 0) return numbered;
  return rows.filter((row) => row.starred || !isPacketChrome(row.label));
}

export function togglePacketStar(text: string, index: number) {
  const lines = text.split(/\r?\n/);
  const row = packetQuestions(text).find((q) => q.line === index);
  if (!row) return text;
  if (!row.starred) lines[index] = "★ " + lines[index];
  else {
    lines[index] = lines[index]
      .replace(star, "")
      .trim()
      .replace(/^\*\s*(?=\d{1,3}[.)]\s)/, "");
    for (
      let i = index - 1;
      i >= 0 && lines[i].trim() && !lines[i].replace(star, "").trim();
      i--
    )
      lines[i] = "";
  }
  return lines.join("\n");
}

export function questionTopic(label: string) {
  return (
    label.split("\n")[0].replace(bullet, "").replace(number, "").trim() ||
    label.trim()
  );
}

export function starredQuestions(text: string) {
  return packetQuestions(text)
    .filter((q) => q.starred)
    .map((q) => q.label);
}
