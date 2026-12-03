export const kokoroModel = "onnx-community/Kokoro-82M-v1.0-ONNX";
export const kokoroVoice = "af_heart";
const voiceUrl = `https://huggingface.co/${kokoroModel}/resolve/main/voices/${kokoroVoice}.bin`;
const voiceBytes = 510 * 256 * Float32Array.BYTES_PER_ELEMENT;

async function validVoice(response: Response) {
  return (
    response.ok && (await response.arrayBuffer()).byteLength === voiceBytes
  );
}

export function checkKokoroVoiceDownload(fetcher: typeof fetch): typeof fetch {
  return async (input, init) => {
    const response = await fetcher(input, init);
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    if (url === voiceUrl && !(await validVoice(response.clone())))
      throw new Error("Kokoro voice download did not return voice data.");
    return response;
  };
}

export async function clearInvalidKokoroVoice(
  storage?: Pick<CacheStorage, "open">,
) {
  try {
    const cache = await storage?.open("kokoro-voices");
    const cached = await cache?.match(voiceUrl);
    if (cached && !(await validVoice(cached))) await cache?.delete(voiceUrl);
  } catch {}
}
