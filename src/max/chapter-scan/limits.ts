import { photoError, photoLimit } from "../../photo.ts";

export const maxPages = 50;
export const isPdf = (file: File) =>
  file.type === "application/pdf" || /\.pdf$/i.test(file.name);
export function chapterError(files: File[]) {
  if (!files.length || files.length > maxPages)
    return "Choose 1–50 page photos or one chapter PDF.";
  if (files.some(isPdf)) {
    if (files.length !== 1)
      return "Scan one PDF or a batch of photos, not both.";
    if (!files[0].size || files[0].size > 24 * 1024 * 1024)
      return "Choose a nonempty PDF no larger than 24 MB.";
  } else {
    for (const file of files) {
      const error = photoError(file);
      if (error) return file.name + ": " + error;
    }
    if (files.reduce((n, f) => n + f.size, 0) > 80 * 1024 * 1024)
      return "Choose up to 80 MB of photos per chapter.";
  }
  return "";
}

export async function collectPages(
  count: number,
  read: (page: number) => Promise<string>,
  signal: AbortSignal,
  characters = photoLimit,
  skipped?: (page: number) => void,
) {
  if (count < 1 || count > maxPages)
    throw Error("Split this chapter into batches of up to 50 pages.");
  let body = "";
  for (let page = 1; page <= count; page++) {
    signal.throwIfAborted();
    const text = (await read(page)).trim();
    signal.throwIfAborted();
    if (!text && skipped) {
      skipped(page);
      continue;
    }
    if (!text)
      throw Error(
        "No readable text on page " +
          page +
          ". Remove a blank page or retry with a clearer scan.",
      );
    body += (body ? "\n\n" : "") + text;
    if (body.length > characters)
      throw Error(
        `This scan exceeds ${characters.toLocaleString("en-US")} characters. Split it into smaller batches.`,
      );
  }
  if (!body)
    throw Error(
      "No readable text. Try a clearer scan or paste your questions.",
    );
  return body;
}
