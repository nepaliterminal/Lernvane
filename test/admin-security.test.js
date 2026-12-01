import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { generateKeyPair, SignJWT } from "jose";
import pg from "pg";
import {
  encodeBase32,
  decodeTotpSecret,
  matchingTotpSteps,
  totpCode,
} from "../server/admin-totp.js";
import { withRequestDatabase } from "../server/database.js";
import { firebaseAdminAccount } from "../server/firebase-account.js";
import { handleSupport } from "../server/max-support.js";
import { handleSecurity, sessions, signToken } from "../server/security.js";

const email = "admin@example.test";
const password = "test-only-owner-password";
const secret = Buffer.from("12345678901234567890");
const env = {
  VITE_FIREBASE_PROJECT_ID: "test-project",
  CRAMLY_ADMIN_EMAILS: " " + email.toUpperCase() + ", second@example.test ",
  CRAMLY_ADMIN_PASSWORD: password,
  CRAMLY_ADMIN_TOTP_SECRET: encodeBase32(secret),
  CRAMLY_SESSION_SECRET: "test-only-signing-key-not-for-deployment",
};
const origin = "https://study.example";
const ip = "192.0.2.1";
const code = () => totpCode(secret, Math.floor(Date.now() / 30000));
const request = (body, cookie, path = "/api/security") =>
  new Request(origin + path, {
    method: "POST",
    headers: {
      origin,
      cookie: cookie ?? "",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
const makeLogin = (extra = {}) =>
  request({
    action: "admin-login",
    idToken: "verified-fixture",
    password,
    code: code(),
    ...extra,
  });

test("TOTP matches RFC 6238 (six digits), preserves leading zeros and accepts only the adjacent steps", () => {
  assert.deepEqual(decodeTotpSecret(encodeBase32(secret)), secret);
  assert.equal(decodeTotpSecret("ABC"), null);
  assert.equal(totpCode(secret, 1), "287082");
  assert.equal(totpCode(secret, 37037036), "081804");
  assert.deepEqual(
    matchingTotpSteps(secret, totpCode(secret, 10), 11 * 30000),
    [10],
  );
  assert.deepEqual(
    matchingTotpSteps(secret, totpCode(secret, 12), 11 * 30000),
    [12],
  );
  assert.deepEqual(
    matchingTotpSteps(secret, totpCode(secret, 9), 11 * 30000),
    [],
  );
});

test("admin Google identity requires a verified email in a correctly signed project token", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const issue = (provider, verified) =>
    new SignJWT({
      auth_time: Math.floor(Date.now() / 1000),
      email: email.toUpperCase(),
      email_verified: verified,
      firebase: { sign_in_provider: provider },
    })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer("https://securetoken.google.com/test-project")
      .setAudience("test-project")
      .setSubject("owner-fixture")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
  const verify = (token, project = "test-project") =>
    firebaseAdminAccount(token, project, publicKey);
  const google = await issue("google.com", true);
  assert.equal((await verify(google)).email, email);
  await assert.rejects(verify(google, "different-project"));
  await assert.rejects(verify(await issue("google.com", false)));
  await assert.rejects(verify(await issue("password", true)));
});

test("admin login fails closed without settings and sessions require an allowlisted identity", async () => {
  assert.equal((await handleSecurity(makeLogin(), env, ip)).status, 503);
  const configured = { ...env, CRAMLY_DATABASE_URL: "test-only" };
  assert.equal(
    (
      await handleSecurity(
        makeLogin(),
        { ...configured, CRAMLY_ADMIN_EMAILS: "" },
        ip,
      )
    ).status,
    503,
  );
  const cookie = async (payload) =>
    "cramly_admin=" +
    (await signToken("admin", payload, Date.now() + 60000, configured));
  const call = async (payload, config = configured) =>
    sessions(request({}, await cookie(payload)), config);
  assert.equal((await call({ sid: "password-only" })).admin, false);
  assert.equal((await call({ account: "owner-fixture", email })).admin, true);
  assert.equal(
    (
      await call(
        { account: "owner-fixture", email },
        {
          ...configured,
          CRAMLY_ADMIN_EMAILS: "second@example.test",
        },
      )
    ).admin,
    false,
  );
  assert.equal(
    (
      await call(
        { account: "owner-fixture", email },
        {
          ...configured,
          CRAMLY_ADMIN_TOTP_SECRET: encodeBase32(Buffer.alloc(20, 1)),
        },
      )
    ).admin,
    false,
  );
  assert.equal(
    (await handleSecurity(request({ action: "admin-audit" }), configured, ip))
      .status,
    403,
  );
});

const url = process.env.CRAMLY_TEST_DATABASE_URL;
test(
  "PostgreSQL enforces IP and account locks, rejects concurrent TOTP reuse and records admin mutations",
  {
    skip:
      !url &&
      "set CRAMLY_TEST_DATABASE_URL to a disposable local PostgreSQL database",
  },
  async (t) => {
    assert.ok(
      ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname),
    );
    const schema = "admin_test_" + randomUUID().replaceAll("-", "");
    const root = new pg.Pool({ connectionString: url });
    await root.query("CREATE SCHEMA " + schema);
    const db = new pg.Pool({
      connectionString: url,
      options: "-c search_path=" + schema,
    });
    t.after(async () => {
      await db.end();
      await root.query("DROP SCHEMA " + schema + " CASCADE");
      await root.end();
    });
    for (const name of ["admin-security", "max-support"])
      await db.query(
        await readFile(
          new URL("../scripts/" + name + ".sql", import.meta.url),
          "utf8",
        ),
      );
    await withRequestDatabase(
      { ...env, CRAMLY_DATABASE_URL: url },
      async (scoped) => {
        const verify = async (token) => {
          if (token === "verified-fixture")
            return { account: "owner-fixture", email };
          if (token === "different-google")
            return { account: "other", email: "student@example.test" };
          throw Error("Unverified account");
        };
        const dispatch = (req, source = ip) =>
          handleSecurity(req, scoped, source, undefined, verify);
        for (const [attempt, extra] of [
          { idToken: "" },
          { idToken: "wrong" },
          { idToken: "different-google" },
          { password: "wrong" },
          { code: "" },
        ].entries()) {
          const res = await dispatch(makeLogin(extra));
          assert.equal(res.status, attempt === 4 ? 429 : 401);
          assert.equal(res.headers.has("set-cookie"), false);
        }
        assert.equal((await dispatch(makeLogin())).status, 429);
        for (let i = 0; i < 101; i++)
          assert.equal(
            (await dispatch(makeLogin({ idToken: "" }))).status,
            429,
          );
        for (let i = 0; i < 3; i++) {
          const res = await dispatch(
            makeLogin({ password: "wrong" }),
            "192.0.2." + (i + 2),
          );
          assert.equal(res.status, i === 2 ? 429 : 401);
        }
        assert.equal((await dispatch(makeLogin(), "192.0.2.10")).status, 429);
        await db.query(
          `UPDATE cramly_admin_attempts
           SET expires_at = now() - interval '1 second',
               failure_times = ARRAY(SELECT failed_at - interval '15 minutes'
                                     FROM unnest(failure_times) AS failed_at)`,
        );

        const sameCode = code();
        const outcomes = await Promise.all(
          ["192.0.2.1", "192.0.2.2"].map((source) =>
            dispatch(makeLogin({ code: sameCode }), source),
          ),
        );
        assert.deepEqual(
          outcomes.map((response) => response.status).sort(),
          [200, 401],
        );
        const setCookie = outcomes
          .find((response) => response.ok)
          .headers.get("set-cookie");
        assert.match(
          setCookie,
          /HttpOnly; SameSite=Strict; Max-Age=1800; Secure/,
        );
        const cookie = setCookie.split(";")[0];
        const grant = await dispatch(
          request(
            { action: "generate", count: 1, days: 31, redeemDays: 7 },
            cookie,
          ),
        );
        assert.equal(grant.status, 200);
        const id = randomUUID();
        await db.query(
          "INSERT INTO cramly_max_support (account, id, message) VALUES ($1, $2, $3)",
          ["student", id, "Question"],
        );
        const reply = () =>
          handleSupport(
            request(
              { id, message: "Private answer" },
              cookie,
              "/api/max-support?action=reply",
            ),
            scoped,
            { clientIp: ip },
          );
        assert.equal((await reply()).status, 200);
        assert.equal((await reply()).status, 409);
        assert.equal(
          (await dispatch(request({ action: "admin-logout" }, cookie))).status,
          200,
        );

        const { events } = await (
          await dispatch(request({ action: "admin-audit" }, cookie))
        ).json();
        assert.deepEqual(
          events.slice(0, 3).map(({ action }) => action),
          ["logout", "support_reply", "generate_codes"],
        );
        assert.deepEqual(
          [events[1].actor_email, events[1].ip, events[1].target],
          [email, ip, id],
        );
        assert.match(events[2].target, /^[a-f0-9-]{36}$/);
        assert.equal(
          events.filter(({ action }) => action === "login_success").length,
          1,
        );
        assert.equal(
          events.filter(({ action }) => action === "login_failure").length,
          7,
        );
        assert.equal(
          events.filter(({ action }) => action === "login_lockout").length,
          2,
        );
        assert.equal(events.at(-1).actor_email, null);
        assert.doesNotMatch(
          JSON.stringify(events),
          /Private answer|LERNVANE-PRO-/,
        );

        await t.test(
          "only expired failures drop out of the rolling window",
          async () => {
            const source = "192.0.2.11";
            await db.query(
              `INSERT INTO cramly_admin_attempts (bucket, failure_times) VALUES ($1, ARRAY[
               now() - interval '16 minutes', now() - interval '14 minutes',
               now() - interval '13 minutes', now() - interval '12 minutes'
             ])`,
              ["ip:" + source],
            );
            const fail = () => dispatch(makeLogin({ idToken: "" }), source);
            assert.equal((await fail()).status, 401);
            assert.equal((await fail()).status, 429);
            assert.equal((await fail()).status, 429);
          },
        );
      },
      () => ({
        connect: () => db.connect(),
        query: (...args) => db.query(...args),
        end: async () => {},
      }),
    );
  },
);
