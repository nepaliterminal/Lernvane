// Keep the marker in editable packet text so the source, backups and coach agree.
const star = /[★☆⭐🌟✩✭✮✯✰]\uFE0F?/gu;
const number =
  /^(?:(?:q(?:uestion)?\s*)?\d{1,3}[.)\]:](?!\d)|\(\d{1,3}\)|q(?:uestion)?\s*\d{1,3}\b)\s*/i;
const bullet = /^(?:[-*•]+|#{1,6})\s+/;
const startsQuestion =
  /^(?:what|which|who|how|why|when|where|compare|contrast|define|describe|discuss|draw|explain|identify|label|list|name|show|solve|simplify|evaluate|find|calculate|write)\b/i;

export function packetQuestions(text: string) {
  const rows: {
    line: number;
    label: string;
    starred: boolean;
    numbered: boolean;
  }[] = [];
  let pending = false,
    gap = true;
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
    if (
      !gap &&
      previous &&
      !numbered &&
      !starred &&
      !bullet.test(label) &&
      !startsQuestion.test(label) &&
      !(/\?$/.test(label) && /[?!.]$/.test(previous.label))
    ) {
      previous.label += "\n" + label;
    } else {
      rows.push({ line, label, starred, numbered });
    }
    gap = false;
  }
  return rows;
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
