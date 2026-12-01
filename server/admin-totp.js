import { createHmac, timingSafeEqual } from "node:crypto";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function encodeBase32(bytes) {
  let result = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[(buffer >>> bits) & 31];
    }
  }
  if (bits) result += alphabet[(buffer << (5 - bits)) & 31];
  return result;
}

export function decodeTotpSecret(secret) {
  const value = (secret ?? "").trim().toUpperCase().replace(/=+$/, "");
  if (!/^[A-Z2-7]{32,128}$/.test(value)) return null;
  const bytes = [];
  let buffer = 0;
  let bits = 0;
  for (const char of value) {
    buffer = (buffer << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >>> bits) & 255);
    }
  }
  const result = Buffer.from(bytes);
  return encodeBase32(result) === value ? result : null;
}

export function totpCode(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac("sha1", secret).update(counter).digest();
  const offset = hash[hash.length - 1] & 15;
  const number = (hash.readUInt32BE(offset) & 0x7fffffff) % 1000000;
  return String(number).padStart(6, "0");
}

export function matchingTotpSteps(secret, code, now = Date.now()) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return [];
  const step = Math.floor(now / 30000);
  const input = Buffer.from(code);
  return [step - 1, step, step + 1].filter(
    (candidate) =>
      candidate >= 0 &&
      timingSafeEqual(input, Buffer.from(totpCode(secret, candidate))),
  );
}
