export const spotifyScopes = [
  "streaming",
  "user-read-email",
  "user-read-private",
  "user-read-playback-state",
  "user-modify-playback-state",
  "playlist-read-private",
];

export type SpotifyTokens = {
  access: string;
  refresh: string;
  expires: number;
};

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

export function randomCode(length = 64) {
  return base64url(crypto.getRandomValues(new Uint8Array(length))).slice(
    0,
    length,
  );
}

export async function pkceChallenge(verifier: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return base64url(new Uint8Array(digest));
}

export function authorizeUrl(
  clientId: string,
  redirectUri: string,
  challenge: string,
  state: string,
) {
  const url = new URL("https://accounts.spotify.com/authorize");
  url.search = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    code_challenge_method: "S256",
    code_challenge: challenge,
    state,
    scope: spotifyScopes.join(" "),
  }).toString();
  return url.toString();
}

export function readTokens(
  body: {
    access_token?: unknown;
    refresh_token?: unknown;
    expires_in?: unknown;
  },
  previousRefresh = "",
  now = Date.now(),
): SpotifyTokens | null {
  const access = body.access_token;
  const refresh = body.refresh_token ?? previousRefresh;
  const seconds = Number(body.expires_in);
  if (typeof access !== "string" || !access || typeof refresh !== "string")
    return null;
  // Refresh a minute early so a request never goes out with a stale token.
  return {
    access,
    refresh,
    expires: now + (Number.isFinite(seconds) ? seconds - 60 : 0) * 1000,
  };
}
