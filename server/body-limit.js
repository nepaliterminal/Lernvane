export const CRAMS_WEBHOOK_BODY_LIMIT = 256 * 1024;
export const CRAMS_BODY_LIMIT = 1024;
export const SMALL_JSON_BODY_LIMIT = 8192;

const decoder = new TextDecoder();

export async function readBoundedBytes(request, limit) {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) {
    await request.body?.cancel().catch(() => {});
    return null;
  }
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const output = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

export async function readBoundedText(request, limit) {
  const bytes = await readBoundedBytes(request, limit);
  return bytes === null ? null : decoder.decode(bytes);
}
