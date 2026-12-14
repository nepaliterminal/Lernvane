import { issueMaxCodes, maxCodeExpiresAt, maxCodePrefix, maxCodesEnabled, redeemMaxCode, revokeMaxCode } from "./max-codes.js";
import { firebaseAccount, firebaseAdminAccount } from "./firebase-account.js";
import { adminClientIp, adminStore } from "./admin-store.js";
import { decodeTotpSecret, matchingTotpSteps } from "./admin-totp.js";
import { SMALL_JSON_BODY_LIMIT, readBoundedText } from "./body-limit.js";
import { hashRateLimitKey, sharedLimiter } from "./rate-limit.js";
import { SignJWT, jwtVerify } from "jose";
import { randomUUID, createHash, timingSafeEqual } from "node:crypto";

export const cookies = {
  site: "cramly_site",
  admin: "cramly_admin",
  pro: "cramly_pro",
  demo: "cramly_demo",
};
const issuer = "cramly";
const proCodePrefix = "LERNVANE-PRO-";
const legacyProCodePrefix = "CRAMLY-PRO-";
const siteLoginLimiter = sharedLimiter({
  prefix: "site-login",
  limit: 10,
  windowMs: 10 * 60_000,
});
const adminMaxAge = 1800;

function adminEmails(env) {
  return (env.CRAMLY_ADMIN_EMAILS || "")
    .toLowerCase()
    .split(",")
    .map((email) => email.trim())
    .filter((email) => /^[^\s@]+@[^\s@]+$/.test(email));
}

export function adminConfigured(env) {
  return !!(
    env.CRAMLY_DATABASE_URL &&
    env.VITE_FIREBASE_PROJECT_ID &&
    adminEmails(env).length &&
    decodeTotpSecret(env.CRAMLY_ADMIN_TOTP_SECRET)
  );
}

export function configuration(env = process.env) {
  const missing = [];
  if (!env.CRAMLY_ADMIN_PASSWORD || env.CRAMLY_ADMIN_PASSWORD.length < 12)
    missing.push("CRAMLY_ADMIN_PASSWORD (at least 12 characters)");
  if (!env.CRAMLY_SESSION_SECRET || env.CRAMLY_SESSION_SECRET.length < 32)
    missing.push("CRAMLY_SESSION_SECRET (at least 32 characters)");
  return { ready: missing.length === 0, missing };
}

export function previewToken(env) {
  const token = env.CRAMLY_PREVIEW_TOKEN;
  return typeof token === "string" && token.length >= 32 ? token : null;
}

function key(kind, env) {
  // Credential rotation invalidates sessions of that role without invalidating Pro codes.
  return createHash("sha256")
    .update(
      env.CRAMLY_SESSION_SECRET +
        ":" +
        kind +
        ":" +
        (kind === "site"
          ? "firebase-account-v1"
          : kind === "admin"
            ? JSON.stringify([
                "google-totp-v1",
                env.CRAMLY_ADMIN_PASSWORD,
                env.VITE_FIREBASE_PROJECT_ID,
                env.CRAMLY_ADMIN_TOTP_SECRET,
              ])
            : kind === "preview"
              ? previewToken(env)
              : ""),
    )
    .digest();
}

export function sameSecret(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const hash = (value) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(left), hash(right));
}

export async function signToken(kind, payload, expiresAt, env = process.env) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer)
    .setAudience(kind)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt / 1000))
    .sign(key(kind, env));
}

export async function verifyToken(kind, token, env = process.env) {
  if (
    !configuration(env).ready ||
    (kind === "preview" && !previewToken(env)) ||
    typeof token !== "string" ||
    token.length > 4096
  )
    return null;
  try {
    const { payload } = await jwtVerify(token, key(kind, env), {
      issuer,
      audience: kind,
      algorithms: ["HS256"],
    });
    return payload;
  } catch {
    return null;
  }
}

export function readCookie(request, name) {
  const entry = (request.headers.get("cookie") || "")
    .split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(name + "="));
  return entry ? entry.slice(name.length + 1) : "";
}

export async function sessions(request, env = process.env) {
  const [site, owner, pro, demo] = await Promise.all(
    Object.entries(cookies).map(([kind, name]) =>
      verifyToken(kind, readCookie(request, name), env),
    ),
  );
  const preview =
    !demo && previewToken(env)
      ? await verifyToken("preview", readCookie(request, cookies.demo), env)
      : null;
  const admin =
    owner &&
    typeof owner.account === "string" &&
    owner.account &&
    adminConfigured(env) &&
    adminEmails(env).includes(owner.email)
      ? owner
      : null;
  const account =
    typeof site?.account === "string" && site.account ? site.account : null;
  const proMatchesAccount =
    !!pro &&
    typeof pro.days === "number" &&
    typeof pro.account === "string" &&
    pro.account.length > 0 &&
    account !== null &&
    pro.account === account;
  return {
    site: !!site || !!admin,
    account,
    admin: !!admin,
    adminEmail: admin?.email ?? null,
    demo: demo?.demo === true || preview?.demo === true,
    adminExpiresAt: admin ? admin.exp * 1000 : null,
    pro: proMatchesAccount
      ? { expiresAt: pro.exp * 1000, remote: true }
      : null,
  };
}

export function cookie(request, kind, token, maxAge) {
  return (
    cookies[kind] +
    "=" +
    token +
    "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
    maxAge +
    (new URL(request.url).protocol === "https:" ? "; Secure" : "")
  );
}

export function uncachedHeaders(extra = {}) {
  return {
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    ...extra,
  };
}

export function privateHeaders(extra = {}) {
  return uncachedHeaders({ "X-Robots-Tag": "noindex", ...extra });
}

function json(value, status = 200, extra = {}) {
  return Response.json(value, { status, headers: privateHeaders(extra) });
}

function siteClientIp(request, clientIp) {
  const forwarded = request.headers
    .get("x-vercel-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  return clientIp || forwarded || request.headers.get("x-real-ip") || "local";
}

function throttle(request, clientIp, env) {
  return siteLoginLimiter(hashRateLimitKey(siteClientIp(request, clientIp)), env);
}

export async function handleSecurity(
  request,
  env = process.env,
  clientIp,
  verifyAccount = firebaseAccount,
  verifyAdmin = firebaseAdminAccount,
) {
  const setup = configuration(env);
  if (!setup.ready)
    return json(
      {
        error:
          "Website protection is not configured. The owner must set the admin password and session secret on the host.",
        configured: false,
      },
      503,
    );
  const auth = await sessions(request, env);
  const sameAccount = async () => {
    const token = request.headers.get("authorization")?.match(/^Bearer (\S{1,8192})$/)?.[1];
    if (!token || !auth.account || !env.VITE_FIREBASE_PROJECT_ID) return false;
    try {
      return await verifyAccount(token, env.VITE_FIREBASE_PROJECT_ID) === auth.account;
    } catch {
      return false;
    }
  };
  if (request.method === "GET")
    return json({
      configured: true,
      site: auth.site,
      cramsEnabled: !!(auth.site && env.CRAMLY_DATABASE_URL && env.VITE_FIREBASE_PROJECT_ID),
      maxCheckoutEnabled: !!(auth.site && env.STRIPE_MAX_PRICE_ID && env.STRIPE_MAX_PRICE_ID !== env.STRIPE_PRICE_ID),
      billingEnabled: !!(
        auth.site &&
        env.STRIPE_SECRET_KEY &&
        env.STRIPE_PRICE_ID &&
        env.VITE_FIREBASE_PROJECT_ID
      ),
      admin: auth.admin,
      demo: auth.demo && !auth.site,
      ...(auth.admin ? { adminExpiresAt: auth.adminExpiresAt } : {}),
      access: auth.site ? auth.pro : null,
      ...(maxCodesEnabled(env) && await sameAccount() ? {
        maxCodeExpiresAt: await maxCodeExpiresAt(env, auth.account).catch(() => 0),
      } : {}),
      ...(auth.admin ? { maxCodesEnabled: maxCodesEnabled(env) } : {}),
      ...(auth.admin
        ? {
            security: {
              siteHours: 12,
              adminMinutes: 30,
              codeMode: "Shareable, expiring activation codes",
              storage: "Study data stays in each student’s browser",
              version: 1,
            },
          }
        : {}),
    });
  if (request.method !== "POST")
    return json({ error: "Method not allowed." }, 405, { Allow: "GET, POST" });
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return json({ error: "Use this website’s own form to make changes." }, 403);
  if (
    !(request.headers.get("content-type") || "").startsWith("application/json")
  )
    return json({ error: "JSON required." }, 415);
  let body;
  try {
    const raw = await readBoundedText(request, SMALL_JSON_BODY_LIMIT);
    if (raw === null)
      return json({ error: "Request is too large." }, 413);
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw Error();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const { action } = body;
  if (action === "admin-login") {
    if (!adminConfigured(env))
      return json({ error: "Owner sign-in is not configured." }, 503);
    let owner;
    if (typeof body.idToken === "string" && body.idToken) {
      try {
        const verified = await verifyAdmin(body.idToken, env.VITE_FIREBASE_PROJECT_ID);
        if (adminEmails(env).includes(verified.email)) owner = verified;
      } catch {
        // Unverified claims never count against an allowlisted account.
      }
    }
    const steps =
      owner && sameSecret(body.password, env.CRAMLY_ADMIN_PASSWORD)
        ? matchingTotpSteps(decodeTotpSecret(env.CRAMLY_ADMIN_TOTP_SECRET), body.code)
        : [];
    try {
      const outcome = await adminStore(env).login({
        email: owner?.email ?? null,
        ip: adminClientIp(request, clientIp),
        steps,
      });
      if (outcome === "lockout")
        return json(
          { error: "Too many owner sign-in attempts. Wait up to 15 minutes and try again." },
          429,
          { "Retry-After": "900" },
        );
      if (outcome !== "success")
        return json({ error: "Owner sign-in failed. Check your Google account, password and authenticator code." }, 401);
      const token = await signToken(
        "admin",
        { sid: randomUUID(), account: owner.account, email: owner.email },
        Date.now() + adminMaxAge * 1000,
        env,
      );
      return json({ ok: true }, 200, {
        "Set-Cookie": cookie(request, "admin", token, adminMaxAge),
      });
    } catch {
      return json({ error: "Owner sign-in is temporarily unavailable." }, 503);
    }
  }
  if (action === "site-login") {
    if (!(await throttle(request, clientIp, env)))
      return json(
        { error: "Too many sign-in attempts. Try again in 10 minutes." },
        429,
        { "Retry-After": "600" },
      );
    if (typeof body.idToken !== "string" || !body.idToken)
      return json({ error: "Sign in to continue." }, 401);
    if (!env.VITE_FIREBASE_PROJECT_ID) return json({ error: "Account sign-in is not configured." }, 503);
    let account;
    try {
      account = await verifyAccount(body.idToken, env.VITE_FIREBASE_PROJECT_ID);
    } catch {
      return json({ error: "Account sign-in expired or could not be verified. Try again." }, 401);
    }
    const maxAge = 43200;
    const token = await signToken(
      "site",
      { sid: randomUUID(), ...(account ? { account } : {}) },
      Date.now() + maxAge * 1000,
      env,
    );
    return json({ ok: true }, 200, {
      "Set-Cookie": cookie(request, "site", token, maxAge),
    });
  }
  if (action === "logout" || action === "admin-logout") {
    let response = json({ ok: true });
    if (auth.admin) {
      try {
        await adminStore(env).record(auth.adminEmail, adminClientIp(request, clientIp), "logout");
      } catch {
        response = json(
          { error: "Signed out, but the activity log was unavailable. Reload to continue." },
          503,
        );
      }
    }
    for (const kind of action === "logout" ? ["site", "admin", "demo"] : ["admin"])
      response.headers.append("Set-Cookie", cookie(request, kind, "", 0));
    return response;
  }
  if (action === "admin-audit") {
    if (!auth.admin) return json({ error: "Admin sign-in required." }, 403);
    try {
      return json({ events: await adminStore(env).history() });
    } catch {
      return json({ error: "The admin activity log is temporarily unavailable." }, 503);
    }
  }
  if (action === "revoke-max-code") {
    if (!auth.admin) return json({ error: "Admin sign-in required." }, 403);
    if (!maxCodesEnabled(env)) return json({ error: "Max codes are not enabled." }, 503);
    if (typeof body.id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.id))
      return json({ error: "Enter the Max code ID, not the unlock code." }, 400);
    try {
      const revoked = await revokeMaxCode(env, {
        email: auth.adminEmail, ip: adminClientIp(request, clientIp),
      }, body.id);
      return revoked ? json({ ok: true }) : json({ error: "Code not found or already revoked." }, 404);
    } catch {
      return json({ error: "Could not revoke the Max code. Try again shortly." }, 503);
    }
  }
  if (action === "generate") {
    if (!auth.admin) return json({ error: "Admin sign-in required." }, 403);
    const { count, days, redeemDays, label = "", plan = "pro" } = body;
    if (plan !== "pro" && plan !== "max") return json({ error: "Choose Pro or Max." }, 400);
    if (
      ![count, days, redeemDays].every(Number.isInteger) ||
      count < 1 ||
      count > 20 ||
      days < 1 ||
      days > 365 ||
      redeemDays < 1 ||
      redeemDays > 90 ||
      typeof label !== "string" ||
      label.length > 80
    )
      return json(
        {
          error:
            "Choose 1–20 codes, 1–365 access days and a 1–90 day activation window.",
        },
        400,
      );
    if (plan === "max") {
      if (!maxCodesEnabled(env)) return json({ error: "Max codes are not enabled." }, 503);
      try {
        const codes = await issueMaxCodes(env, {
          email: auth.adminEmail, ip: adminClientIp(request, clientIp),
        }, { count, days, redeemDays, label: label.trim() });
        return json({ codes });
      } catch {
        return json({ error: "Could not issue Max codes. Check the Max codes database setup." }, 503);
      }
    }
    const expiresAt = Date.now() + redeemDays * 86400000;
    const ids = Array.from({ length: count }, () => randomUUID());
    const codes = await Promise.all(
      ids.map(async (id) => ({
        code:
          proCodePrefix +
          (await signToken(
            "code",
            { id, days, label: label.trim() },
            expiresAt,
            env,
          )),
        days,
        expiresAt,
        label: label.trim(),
      })),
    );
    try {
      await adminStore(env).record(
        auth.adminEmail,
        adminClientIp(request, clientIp),
        "generate_codes",
        ids.join(", "),
      );
    } catch {
      return json({ error: "Codes could not be issued while the admin activity log is unavailable." }, 503);
    }
    return json({ codes });
  }
  if (action === "remove-code-access") {
    if (!auth.site)
      return json({ error: "Sign in to Lernvane first." }, 401);
    return json({ ok: true }, 200, {
      "Set-Cookie": cookie(request, "pro", "", 0),
    });
  }
  if (action === "redeem") {
    if (!auth.account)
      return json({ error: "Sign in to Lernvane first." }, 401);
    const code = typeof body.code === "string" ? body.code.trimEnd() : "";
    if (code.startsWith(maxCodePrefix)) {
      if (!maxCodesEnabled(env)) return json({ error: "Max codes are not enabled." }, 503);
      if (!(await sameAccount())) return json({ error: "Sign in again to redeem a Max code." }, 401);
      try {
        const grant = await redeemMaxCode(env, auth.account, code);
        return grant ? json({ plan: "max", ...grant }) :
          json({ error: "That Max code is invalid, expired, or already used." }, 400);
      } catch {
        return json({ error: "Could not redeem the Max code. Try again shortly." }, 503);
      }
    }
    if (auth.pro)
      return json(
        { error: "Pro is already active. Keep your code for renewal." },
        409,
      );
    const prefix = [proCodePrefix, legacyProCodePrefix].find((value) =>
      code.startsWith(value),
    );
    if (!prefix)
      return json({ error: "That code is invalid or expired." }, 400);
    const payload = await verifyToken("code", code.slice(prefix.length), env);
    if (
      !payload ||
      !Number.isInteger(payload.days) ||
      payload.days < 1 ||
      payload.days > 365 ||
      typeof payload.id !== "string"
    )
      return json({ error: "That code is invalid or expired." }, 400);
    const expiresAt = Date.now() + payload.days * 86400000;
    const token = await signToken(
      "pro",
      { days: payload.days, code: payload.id, account: auth.account },
      expiresAt,
      env,
    );
    return json(
      { access: { expiresAt, remote: true }, days: payload.days },
      200,
      { "Set-Cookie": cookie(request, "pro", token, payload.days * 86400) },
    );
  }
  return json({ error: "Unknown action." }, 400);
}
