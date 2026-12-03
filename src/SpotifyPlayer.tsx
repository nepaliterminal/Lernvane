import { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import {
  authorizeUrl,
  pkceChallenge,
  randomCode,
  readTokens,
  type SpotifyTokens,
} from "./spotifyAuth";

type Track = {
  name: string;
  artists: { name: string }[];
  album?: { name?: string; images?: { url: string }[] };
};
type SdkState = {
  paused: boolean;
  track_window: { current_track: Track | null };
} | null;
type NowPlaying = {
  paused: boolean;
  track: Track | null;
  device: { id: string; name: string } | null;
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
// Bumped on disconnect so a refresh already in flight can't sign back in.
let session = 0;
function clearTokens() {
  tokens = undefined;
  session++;
}

async function tokenRequest(params: Record<string, string>) {
  const started = session;
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, ...params }),
  });
  const next = readTokens(await res.json().catch(() => ({})), tokens?.refresh);
  if (!res.ok || !next) throw new Error("Spotify sign-in failed.");
  if (started !== session) throw new Error("Not connected to Spotify.");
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
  if (res.status === 404 && path.startsWith("/me/player"))
    throw new Error(
      "No Spotify player is open. Wait for Lernvane’s player to start, or open Spotify on this computer or your phone.",
    );
  if (res.status === 403) {
    const reason = (await res.json().catch(() => null))?.error?.reason;
    throw new Error(
      reason === "PREMIUM_REQUIRED"
        ? "Playing Spotify in Lernvane needs Spotify Premium."
        : "Spotify didn’t allow this account. Ask for it to be added to Lernvane’s Spotify app.",
    );
  }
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
    // The workspace sends no referrer, and Spotify's player frame then never
    // starts. Sharing only the site's origin lets it connect.
    const referrer = document.createElement("meta");
    referrer.name = "referrer";
    referrer.content = "strict-origin";
    document.head.append(referrer);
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
    clearTokens();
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
  const [remote, setRemote] = useState<NowPlaying>(null);
  const [withTimer, setWithTimer] = useState(false);
  const [volume, setVolume] = useState(0.5);
  const player = useRef<SdkPlayer>();
  const deviceRef = useRef("");
  const volumeFrom = useRef("");
  const volumeWait = useRef<ReturnType<typeof setTimeout>>();

  const fail = (error: unknown) =>
    setMessage(error instanceof Error ? error.message : String(error));

  const disconnect = () => {
    player.current?.disconnect();
    player.current = undefined;
    deviceRef.current = "";
    clearTokens();
    setConnected(false);
    setDevice("");
    setState(null);
    setRemote(null);
    setPlaylists([]);
    setSelected("");
    setWithTimer(false);
  };

  const refresh = () =>
    api("/me/player").then(
      (data) => {
        if (!tokens) return;
        const id = data?.device?.id;
        const level = data?.device?.volume_percent;
        // Start the slider at another device's own level, once per device.
        if (
          id &&
          id !== deviceRef.current &&
          id !== volumeFrom.current &&
          typeof level === "number"
        ) {
          volumeFrom.current = id;
          setVolume(level / 100);
        }
        setRemote(
          data
            ? {
                paused: !data.is_playing,
                track: data.item?.name ? data.item : null,
                device: data.device?.id
                  ? { id: data.device.id, name: data.device.name }
                  : null,
              }
            : null,
        );
      },
      () => {},
    );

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
        p.addListener("ready", ({ device_id }) => {
          deviceRef.current = device_id;
          setDevice(device_id);
          setMessage("");
        });
        p.addListener("not_ready", () => {
          deviceRef.current = "";
          setDevice("");
        });
        p.addListener("player_state_changed", (s: SdkState) => {
          setState(s);
          void refresh();
        });
        p.addListener("autoplay_failed", () =>
          setMessage("Your browser blocked autoplay. Press Play to start."),
        );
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
    const slow = setTimeout(() => {
      if (live && !deviceRef.current)
        setMessage(
          "Lernvane’s Spotify player didn’t start in this browser. Open Spotify on this computer or your phone, and these buttons will control it.",
        );
    }, 10_000);
    void refresh();
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 5_000);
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
      clearTimeout(slow);
      clearInterval(poll);
      player.current?.disconnect();
      player.current = undefined;
    };
  }, [connected]);

  // Spotify on another of the student's devices keeps control there;
  // otherwise music plays in Lernvane's own player.
  const elsewhere = Boolean(remote?.device && remote.device.id !== device);
  const now: NowPlaying =
    state && !elsewhere
      ? {
          paused: state.paused,
          track: state.track_window.current_track,
          device: { id: device, name: "Lernvane" },
        }
      : remote;
  // With no active device, wake one the student has open (an idle app).
  const target = async () => {
    if (device && !elsewhere) return "?device_id=" + encodeURIComponent(device);
    if (remote?.device) return "";
    const list = (await api("/me/player/devices"))?.devices ?? [];
    const id = list.find((d: any) => d?.id && !d.is_restricted)?.id;
    return id ? "?device_id=" + encodeURIComponent(id) : "";
  };
  const control = (path: string, method: string, body?: object) => {
    void player.current?.activateElement?.();
    setMessage("");
    return api(path, {
      method,
      body: body && JSON.stringify(body),
    }).then(() => setTimeout(refresh, 400));
  };
  const playSelected = () => {
    if (!selected) return;
    target()
      .then((q) =>
        control("/me/player/play" + q, "PUT", { context_uri: selected }),
      )
      .catch(fail);
  };
  const resume = () =>
    target()
      .then((q) => control("/me/player/play" + q, "PUT"))
      .catch(fail);
  const pause = () => control("/me/player/pause", "PUT");

  const startWhenSelected = useRef(false);

  useEffect(() => {
    startWhenSelected.current = false;
    if (!withTimer || !connected) return;
    if (running && mode === "focus") {
      if (now?.track) {
        if (now.paused) resume();
      } else if (selected) playSelected();
      else startWhenSelected.current = true;
    } else if (now?.track && !now.paused) pause().catch(() => {});
  }, [withTimer, running, mode, device]);

  useEffect(() => {
    if (!selected || !startWhenSelected.current) return;
    startWhenSelected.current = false;
    playSelected();
  }, [selected]);

  useEffect(() => {
    if (!elsewhere) void player.current?.setVolume(volume);
  }, [volume, elsewhere]);

  const changeVolume = (v: number) => {
    setVolume(v);
    clearTimeout(volumeWait.current);
    if (device && !elsewhere) return;
    volumeWait.current = setTimeout(() => {
      control(
        "/me/player/volume?volume_percent=" + Math.round(v * 100),
        "PUT",
      ).catch(() => {});
    }, 300);
  };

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

  const track = now?.track;
  const art = track?.album?.images?.[0]?.url;
  const playing = Boolean(track && !now?.paused);
  return (
    <section className="room-spotify" aria-label="Spotify music">
      <div className="room-spotify-now" role="status">
        {art ? (
          <img src={art} alt={track?.album?.name || ""} />
        ) : (
          <span className="room-spotify-art" aria-hidden="true" />
        )}
        <div>
          <strong>{track ? track.name : "Nothing playing"}</strong>
          <span>
            {track
              ? track.artists.map((a) => a.name).join(", ")
              : "Pick a playlist and press Play."}
          </span>
          {elsewhere && remote?.device && (
            <small>Playing on {remote.device.name}</small>
          )}
        </div>
      </div>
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
          disabled={!track}
          onClick={() => control("/me/player/previous", "POST").catch(fail)}
        >
          <SkipBack size={16} aria-hidden="true" />
        </button>
        <button
          disabled={!track && !selected}
          onClick={() =>
            playing ? pause().catch(fail) : track ? resume() : playSelected()
          }
        >
          {playing ? (
            <Pause size={16} aria-hidden="true" />
          ) : (
            <Play size={16} aria-hidden="true" />
          )}{" "}
          {playing ? "Pause" : "Play"}
        </button>
        <button
          aria-label="Next track"
          disabled={!track}
          onClick={() => control("/me/player/next", "POST").catch(fail)}
        >
          <SkipForward size={16} aria-hidden="true" />
        </button>
        <button onClick={playSelected} disabled={!selected}>
          Play playlist
        </button>
      </div>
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
          onChange={(e) => changeVolume(Number(e.target.value))}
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
