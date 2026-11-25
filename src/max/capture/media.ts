import type { MaxToolProps } from "../../maxTools";
import { audioMime } from "./formats.js";
export { audioLimit, audioMime, youtubeLink } from "./formats.js";

export async function captureNotes(
  user: MaxToolProps["user"],
  source: Blob | string,
) {
  const res = await fetch("/api/max-capture", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      Authorization: "Bearer " + (await user.getIdToken()),
      "Content-Type":
        typeof source === "string"
          ? "application/json"
          : audioMime(source.type) || "application/octet-stream",
    },
    body: typeof source === "string" ? JSON.stringify({ url: source }) : source,
    signal: AbortSignal.timeout(130000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data.notes !== "string" || !data.notes.trim())
    throw Error(
      data.error ||
        "Hosted capture is unavailable. Try again or use a transcript.",
    );
  return data.notes as string;
}
