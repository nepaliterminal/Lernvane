const formats = new Set(["image/jpeg", "image/png", "image/webp"]);
export const photoLimit = 60000;

// Reflow within an OCR paragraph, never across paragraphs or worksheet items.
export function unwrapPage(text: string) {
  const lines: string[] = [];
  const entry =
    /^(?:[-*•#]+\s+|\d+[.)]\s+)|^[^:–—.!?]{2,70}?(?:\s*[:–—]\s*|\s+(?:is|are|means|refers to)\s+)/iu;
  const prompt =
    /^(?:compare|contrast|define|describe|discuss|draw|explain|identify|label|list|name|show|solve|summarize|write)\b|\?$/iu;
  for (const raw of text.trim().split(/\r?\n/)) {
    const line = raw.trim(),
      last = lines.length - 1;
    if (
      line &&
      lines[last] &&
      !/[.!?:]$/u.test(lines[last]) &&
      !entry.test(line) &&
      !prompt.test(line)
    )
      lines[last] += " " + line;
    else lines.push(line);
  }
  return lines.join("\n");
}

export function photoError(file: Pick<File, "type" | "size">) {
  if (!formats.has(file.type))
    return "Choose a JPEG, PNG or WebP photo. Convert HEIC photos to JPEG first.";
  if (!file.size) return "This photo is empty. Choose another.";
  if (file.size > 10 * 1024 * 1024)
    return "Choose a photo no larger than 10 MB.";
  return "";
}

export function fitPage(width: number, height: number) {
  const scale = Math.min(1, 2400 / Math.max(width, height));
  return [
    Math.max(1, Math.round(width * scale)),
    Math.max(1, Math.round(height * scale)),
  ] as const;
}

export async function pageCanvas(file: File, signal: AbortSignal) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (signal.aborted) throw new DOMException("Canceled", "AbortError");
    if (
      !image.naturalWidth ||
      !image.naturalHeight ||
      image.naturalWidth * image.naturalHeight > 50000000
    )
      throw Error("Crop or resize this photo and try again.");
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = fitPage(
      image.naturalWidth,
      image.naturalHeight,
    );
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("This browser could not read the photo.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function preparePage(file: File, signal: AbortSignal) {
  const canvas = await pageCanvas(file, signal);
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(Error("Could not prepare this photo.")),
      "image/png",
    ),
  );
}
