import { aiBodyLimit } from "./ai.js";
import { CRAMS_WEBHOOK_BODY_LIMIT } from "./body-limit.js";
import { BACKUP_REQUEST_BYTES } from "../src/max/cloud-history/snapshot.js";
import { groupBodyLimit } from "./study-groups.js";
import { pacingBodyLimit } from "./class-pacing.js";
import { battleBodyLimit } from "./quiz-battle.js";
import { packetPageBytes } from "./packet-transfer.js";

const limits = new Map([
  ["/api/ai", aiBodyLimit],
  ["/api/crams-webhook", CRAMS_WEBHOOK_BODY_LIMIT],
  ["/api/study-groups", groupBodyLimit],
  ["/api/class-pacing", pacingBodyLimit],
  ["/api/quiz-battle", battleBodyLimit],
  ["/api/packet-upload", packetPageBytes],
  ["/api/cloud-history", BACKUP_REQUEST_BYTES],
]);

export async function readRequestBody(pathname, stream) {
  const limit = limits.get(pathname) ?? 8192;
  const chunks = [];
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += chunk.byteLength;
    if (bytes > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, bytes);
}
