import assert from "node:assert/strict";
import test from "node:test";
import {
  checkKokoroVoiceDownload,
  clearInvalidKokoroVoice,
  kokoroModel,
  kokoroVoice,
} from "../src/kokoroVoiceAsset.ts";

const modelUrl = `https://huggingface.co/${kokoroModel}/resolve/main`;
const voiceUrl = `${modelUrl}/voices/${kokoroVoice}.bin`;
const voice = () => new Response(new Uint8Array(522_240));

test("rejects HTTP errors or malformed files before Kokoro can cache the voice", async () => {
  const unavailable = checkKokoroVoiceDownload(
    async () => new Response("Unavailable", { status: 503 }),
  );
  await assert.rejects(unavailable(voiceUrl), /did not return voice data/);
  assert.equal((await unavailable(`${modelUrl}/config.json`)).status, 503);
  const malformed = checkKokoroVoiceDownload(
    async () => new Response("<html>Not a voice</html>"),
  );
  await assert.rejects(
    malformed(new URL(voiceUrl)),
    /did not return voice data/,
  );
  const download = checkKokoroVoiceDownload(async () => voice());
  assert.equal(
    (await (await download(voiceUrl)).arrayBuffer()).byteLength,
    522_240,
  );
});

test("removes cached error pages rewritten to status 200, but keeps valid offline voice data", async () => {
  const removed = [];
  for (const response of [
    new Response("<html>Service unavailable</html>"),
    voice(),
  ]) {
    await clearInvalidKokoroVoice({
      async open(name) {
        assert.equal(name, "kokoro-voices");
        return {
          async match(url) {
            assert.equal(url, voiceUrl);
            return response;
          },
          async delete(url) {
            removed.push(url);
          },
        };
      },
    });
  }
  assert.deepEqual(removed, [voiceUrl]);
});
