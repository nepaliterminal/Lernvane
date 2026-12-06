import { createHash } from "node:crypto";
import { jwtVerify, createRemoteJWKSet } from "jose";

const googleKeys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);

async function verifiedFirebaseIdentity(token, project, keys) {
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ["RS256"],
    issuer: "https://securetoken.google.com/" + project,
    audience: project,
    requiredClaims: ["exp", "iat", "sub", "auth_time"],
  });
  const now = Math.floor(Date.now() / 1000);
  if (
    typeof payload.sub !== "string" ||
    !payload.sub ||
    payload.sub.length > 128 ||
    payload.iat > now ||
    !Number.isInteger(payload.auth_time) ||
    payload.auth_time > now ||
    !["google.com", "password"].includes(payload.firebase?.sign_in_provider)
  )
    throw Error("Invalid account");
  const account = createHash("sha256")
    .update(project + ":" + payload.sub)
    .digest("hex");
  return { account, payload };
}

export async function firebaseAccount(token, project, keys = googleKeys) {
  return (await verifiedFirebaseIdentity(token, project, keys)).account;
}

export async function firebaseSignupEmail(token, project, keys = googleKeys) {
  const { payload } = await verifiedFirebaseIdentity(token, project, keys);
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  return email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
}

export async function firebaseAdminAccount(token, project, keys = googleKeys) {
  const { account, payload } = await verifiedFirebaseIdentity(token, project, keys);
  if (
    payload.firebase.sign_in_provider !== "google.com" ||
    payload.email_verified !== true ||
    typeof payload.email !== "string"
  )
    throw Error("Verified Google account required");
  return { account, email: payload.email.toLowerCase() };
}
