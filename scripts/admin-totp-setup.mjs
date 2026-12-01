import { randomBytes } from "node:crypto";
import { encodeBase32 } from "../server/admin-totp.js";

const [email] = process.argv.slice(2);
if (!email || !/^[^\s@]+@[^\s@]+$/.test(email)) {
  console.error(
    "Usage: node scripts/admin-totp-setup.mjs <owner-google-email>",
  );
  process.exit(1);
}
const secret = encodeBase32(randomBytes(20));
const label = encodeURIComponent("Lernvane:" + email);
const query = new URLSearchParams({
  secret,
  issuer: "Lernvane",
  algorithm: "SHA1",
  digits: "6",
  period: "30",
});
console.log("CRAMLY_ADMIN_TOTP_SECRET=" + secret);
console.log("otpauth://totp/" + label + "?" + query);
