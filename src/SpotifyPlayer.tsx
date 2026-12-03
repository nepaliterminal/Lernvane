import { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import {
  authorizeUrl,
  pkceChallenge,
  randomCode,
  readTokens,
  type SpotifyTokens,
} from "./spotifyAuth";

type SdkState = {
  paused: boolean;
  track_window: {
    current_track: { name: string; artists: { name: string }[] };
  };
} | null;
type SdkPlayer = {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(event: string, cb: (data: any) => void): void;
  togglePlay(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  nextTrack(): Promise<void>;
  previousTrack(): Promise<void>;
  setVolume(v: number): Promise<void>;
  activateElement?(): Promise<void>;
};
declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (options: {
        name: string;
        volume: number;
        getOAuthToken: (cb: (token: string) => void) => void;
      }) => SdkPlayer;
    };
  }
}

const clientId = String(import.meta.env.VITE_SPOTIFY_CLIENT_ID || "").trim();
const redirectUri = () =>
  location.origin + import.meta.env.BASE_URL + "spotify-callback.html";
const authChannel = "cramly:spotify-auth";

// Kept in memory only, so a shared computer never hands one student's
// Spotify to the next person after a reload.
type Playlist = { uri: string; name: string };

let tokens: SpotifyTokens | undefined;
let tokensOwner = "";

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, ...params }),
  });
  const next = readTokens(await res.json().catch(() => ({})), tokens?.refresh);
  if (!res.ok || !next) throw new Error("Spotify sign-in failed.");
  tokens = next;
  return next.access;
}

async function accessToken() {
  if (!tokens) throw new Error("Not connected to Spotify.");
  if (Date.now() < tokens.expires) return tokens.access;
  return tokenRequest({
    grant_type: "refresh_token",
    refresh_token: tokens.refresh,
  });
}

const apiBase = "https://api.spotify.com/v1";

async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(apiBase + path, {
    ...init,
    headers: {
      Authorization: "Bearer " + (await accessToken()),
      "Content-Type": "application/json",
    },
  });
  if (res.status === 403)
    throw new Error(
      "Spotify didn’t allow this account. Ask for it to be added to Lernvane’s Spotify app.",
    );
  if (!res.ok) throw new Error("Spotify couldn’t do that. Try again.");
  return res.status === 204 ? null : res.json().catch(() => null);
}

async function allPlaylists() {
  const items: Playlist[] = [];
  let path = "/me/playlists?limit=50";
  for (let page = 0; path && page < 10; page++) {
    const data = await api(path);
    for (const item of data?.items ?? [])
      if (item?.uri && item?.name)
        items.push({ uri: item.uri, name: item.name });
    const next = data?.next;
    path =
      typeof next === "string" && next.startsWith(apiBase + "/")
        ? next.slice(apiBase.length)
        : "";
  }
  return items;
}

function signIn() {
  // Open the window inside the click so pop-up blockers allow it.
  const popup = window.open(
    "",
    "spotify-sign-in",
    "popup,width=480,height=720",
  );
  if (!popup)
    return Promise.reject(new Error("Allow pop-ups to connect Spotify."));
  const verifier = randomCode();
  const state = randomCode(32);
  return new Promise<void>((resolve, reject) => {
    const channel = new BroadcastChannel(authChannel);
    const done = setTimeout(() => {
      channel.close();
      reject(new Error("Spotify sign-in timed out. Try again."));
    }, 300_000);
    channel.onmessage = (event) => {
      const reply = event.data ?? {};
      if (reply.state !== state) return;
      clearTimeout(done);
      channel.close();
      if (!reply.code)
        return reject(new Error("Spotify sign-in was cancelled."));
      tokenRequest({
        grant_type: "authorization_code",
        code: reply.code,
        redirect_uri: redirectUri(),
        code_verifier: verifier,
      }).then(() => resolve(), reject);
    };
    pkceChallenge(verifier).then((challenge) => {
      popup.location.href = authorizeUrl(
        clientId,
        redirectUri(),
        challenge,
        state,
      );
    }, reject);
  });
}

let sdk: Promise<void> | undefined;
function loadSdk() {
  sdk ??= new Promise<void>((resolve, reject) => {
    if (window.Spotify) return resolve();
    window.onSpotifyWebPlaybackSDKReady = resolve;
    const script = document.createElement("script");
    script.src = "https://sdk.scdn.co/spotify-player.js";
    script.onerror = () => {
      sdk = undefined;
      script.remove();
      reject(new Error("Couldn’t reach Spotify. Check your connection."));
    };
    document.head.append(script);
  });
  return sdk;
}

export default function SpotifyPlayer({
  running,
  mode,
  owner,
}: {
  running: boolean;
  mode: "focus" | "break";
  owner: string;
}) {
  // A different Lernvane workspace in this tab never inherits the last
  // student's Spotify connection.
  if (tokensOwner !== owner) {
    tokens = undefined;
    tokensOwner = owner;
  }
  const [connected, setConnected] = useState(Boolean(tokens));
  const [busy, setBusy] = useState(false);
  const [eligible, setEligible] = useState(false);
  const [message, setMessage] = useState("");
  const [device, setDevice] = useState("");
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selected, setSelected] = useState("");
  const [state, setState] = useState<SdkState>(null);
  const [withTimer, setWithTimer] = useState(false);
  const [volume, setVolume] = useState(0.5);
  const player = useRef<SdkPlayer>();

  const fail = (error: unknown) =>
    setMessage(error instanceof Error ? error.message : String(error));

  const disconnect = () => {
    player.current?.disconnect();
    player.current = undefined;
    tokens = undefined;
    setConnected(false);
    setDevice("");
    setState(null);
    setPlaylists([]);
    setSelected("");
    setWithTimer(false);
  };

  useEffect(() => {
    if (!connected) return;
    let live = true;
    loadSdk()
      .then(() => {
        if (!live || !window.Spotify) return;
        const p = new window.Spotify.Player({
          name: "Lernvane Focus",
          volume,
          getOAuthToken: (cb) => void accessToken().then(cb, fail),
        });
        p.addListener("ready", ({ device_id }) => setDevice(device_id));
        p.addListener("not_ready", () => setDevice(""));
        p.addListener("player_state_changed", (s: SdkState) => setState(s));
        p.addListener("initialization_error", () =>
          setMessage(
            "This browser can’t play Spotify here. Try Chrome, Edge or Firefox on a computer.",
          ),
        );
        p.addListener("account_error", () =>
          setMessage("Playing Spotify in Lernvane needs Spotify Premium."),
        );
        p.addListener("authentication_error", () => {
          disconnect();
          setMessage("Spotify signed you out. Connect again.");
        });
        p.addListener("playback_error", () =>
          setMessage("Spotify couldn’t play that. Try another playlist."),
        );
        player.current = p;
        void p.connect();
      })
      .catch(fail);
    allPlaylists()
      .then((items) => {
        if (!live) return;
        setPlaylists(items);
        setSelected((current) =>
          items.some((item) => item.uri === current)
            ? current
            : items[0]?.uri || "",
        );
      })
      .catch(fail);
    return () => {
      live = false;
      player.current?.disconnect();
      player.current = undefined;
    };
  }, [connected]);

  const playSelected = () => {
    if (!device || !selected) return;
    void player.current?.activateElement?.();
    api(`/me/player/play?device_id=${encodeURIComponent(device)}`, {
      method: "PUT",
      body: JSON.stringify({ context_uri: selected }),
    }).catch(fail);
  };

  const startWhenSelected = useRef(false);

  useEffect(() => {
    const p = player.current;
    startWhenSelected.current = false;
    if (!withTimer || !p || !device) return;
    if (running && mode === "focus") {
      if (state) void p.resume();
      else if (selected) playSelected();
      else startWhenSelected.current = true;
    } else void p.pause();
  }, [withTimer, running, mode, device]);

  useEffect(() => {
    if (!selected || !startWhenSelected.current) return;
    startWhenSelected.current = false;
    playSelected();
  }, [selected]);

  useEffect(() => {
    void player.current?.setVolume(volume);
  }, [volume]);

  if (!clientId || typeof BroadcastChannel === "undefined") return null;

  if (!connected)
    return (
      <section className="room-spotify" aria-label="Spotify music">
        <label className="room-check">
          <input
            type="checkbox"
            checked={eligible}
            onChange={(e) => setEligible(e.target.checked)}
          />
          I’m 13 or older and have Spotify Premium
        </label>
        <button
          disabled={!eligible || busy}
          onClick={() => {
            setBusy(true);
            setMessage("");
            signIn()
              .then(() => setConnected(true), fail)
              .finally(() => setBusy(false));
          }}
        >
          {busy ? "Waiting for Spotify…" : "Connect Spotify"}
        </button>
        {message && (
          <p className="room-hint" role="alert">
            {message}
          </p>
        )}
      </section>
    );

  const track = state?.track_window.current_track;
  return (
    <section className="room-spotify" aria-label="Spotify music">
      <label>
        Playlist
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          disabled={!playlists.length}
        >
          {playlists.length ? (
            playlists.map((item) => (
              <option key={item.uri} value={item.uri}>
                {item.name}
              </option>
            ))
          ) : (
            <option value="">No playlists found</option>
          )}
        </select>
      </label>
      <div className="room-spotify-controls">
        <button
          aria-label="Previous track"
          disabled={!state}
          onClick={() => void player.current?.previousTrack()}
        >
          <SkipBack size={16} aria-hidden="true" />
        </button>
        <button
          disabled={!device || (!state && !selected)}
          onClick={() => {
            void player.current?.activateElement?.();
            if (state) void player.current?.togglePlay();
            else playSelected();
          }}
        >
          {state && !state.paused ? (
            <Pause size={16} aria-hidden="true" />
          ) : (
            <Play size={16} aria-hidden="true" />
          )}{" "}
          {!device ? "Starting…" : state && !state.paused ? "Pause" : "Play"}
        </button>
        <button
          aria-label="Next track"
          disabled={!state}
          onClick={() => void player.current?.nextTrack()}
        >
          <SkipForward size={16} aria-hidden="true" />
        </button>
        <button
          onClick={() => selected && playSelected()}
          disabled={!device || !selected}
        >
          Play playlist
        </button>
      </div>
      <p className="room-hint" role="status">
        {track
          ? `${track.name} · ${track.artists.map((a) => a.name).join(", ")}`
          : "Pick a playlist and press Play."}
      </p>
      <label className="room-check">
        <input
          type="checkbox"
          checked={withTimer}
          onChange={(e) => {
            void player.current?.activateElement?.();
            setWithTimer(e.target.checked);
          }}
        />
        Play during focus time, pause on breaks
      </label>
      <label>
        Spotify volume
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
        />
      </label>
      {message && (
        <p className="room-hint" role="alert">
          {message}
        </p>
      )}
      <button onClick={disconnect}>Disconnect Spotify</button>
    </section>
  );
}
