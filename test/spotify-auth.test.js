import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  authorizeUrl,
  pkceChallenge,
  randomCode,
  readTokens,
  spotifyScopes,
} from "../src/spotifyAuth.ts";

test("the PKCE challenge is the base64url SHA-256 of the verifier", async () => {
  const verifier = randomCode();
  assert.match(verifier, /^[A-Za-z0-9_-]{64}$/);
  assert.notEqual(verifier, randomCode());
  assert.equal(
    await pkceChallenge(verifier),
    createHash("sha256").update(verifier).digest("base64url"),
  );
});

test("the sign-in link asks Spotify for a PKCE code with playback scopes only", () => {
  const url = new URL(
    authorizeUrl("client123", "https://x.test/cb.html", "chal", "st8"),
  );
  assert.equal(
    url.origin + url.pathname,
    "https://accounts.spotify.com/authorize",
  );
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("code_challenge"), "chal");
  assert.equal(url.searchParams.get("state"), "st8");
  assert.equal(url.searchParams.get("redirect_uri"), "https://x.test/cb.html");
  assert.deepEqual(url.searchParams.get("scope").split(" "), spotifyScopes);
  assert.ok(
    !spotifyScopes.some((s) => /modify-private|follow|library-modify/.test(s)),
  );
});

test("token responses keep the old refresh token and expire a minute early", () => {
  assert.deepEqual(
    readTokens({ access_token: "a", expires_in: 3600 }, "r", 1000),
    { access: "a", refresh: "r", expires: 1000 + 3540_000 },
  );
  assert.equal(
    readTokens({ access_token: "a", refresh_token: "r2", expires_in: 3600 })
      .refresh,
    "r2",
  );
  assert.equal(readTokens({ error: "invalid_grant" }), null);
});
