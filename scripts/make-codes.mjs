import { createHash, randomBytes } from 'node:crypto';

const count = Number(process.argv[2]);
if (!Number.isInteger(count) || count < 1 || count > 1_000) {
  console.error('Usage: node scripts/make-codes.mjs N (1–1000)');
  process.exit(1);
}

const codes = Array.from({ length: count }, () => {
  const payload = randomBytes(12).toString('hex').toUpperCase();
  const code = 'CRAMLY-' + payload.match(/.{6}/g).join('-');
  return { code, hash: createHash('sha256').update(code).digest('hex') };
});

if (process.stdout.isTTY) {
  console.log(JSON.stringify({ codes: codes.map(({ code }) => code), hashes: codes.map(({ hash }) => hash) }, null, 2));
} else {
  console.error('Run in an owner-controlled terminal so unlock codes are not written to logs or plaintext files.');
  process.exitCode = 1;
}
