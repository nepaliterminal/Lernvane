import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Expand, Volume2, VolumeX, X } from "lucide-react";
import {
  focusSounds,
  playFocusSound,
  spotifyEmbedUrl,
  type FocusSound,
  type SoundPlayer,
} from "./focusSounds";
import "./focus-room.css";

function StudySounds() {
  const [sound, setSound] = useState<FocusSound | null>(null);
  const [volume, setVolume] = useState(0.5);
  const audio = useRef<AudioContext>();
  const player = useRef<SoundPlayer>();
  useEffect(() => {
    player.current?.stop();
    player.current = undefined;
    if (!sound) return;
    audio.current ??= new AudioContext();
    void audio.current.resume();
    player.current = playFocusSound(audio.current, sound, volume);
    // Volume changes go through setVolume without restarting the sound.
  }, [sound]);
  useEffect(() => {
    player.current?.setVolume(volume);
  }, [volume]);
  useEffect(
    () => () => {
      player.current?.stop();
      void audio.current?.close();
    },
    [],
  );
  if (typeof window === "undefined" || !window.AudioContext) return null;
  return (
    <section className="room-sounds" aria-label="Study sounds">
      <div role="group" aria-label="Choose a study sound">
        {focusSounds.map((item) => (
          <button
            key={item.id}
            aria-pressed={sound === item.id}
            onClick={() => setSound(sound === item.id ? null : item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <label>
        {sound ? (
          <Volume2 size={16} aria-hidden="true" />
        ) : (
          <VolumeX size={16} aria-hidden="true" />
        )}
        <input
          aria-label="Sound volume"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
        />
      </label>
    </section>
  );
}

const spotifyKey = "cramly:focus-spotify";

function SpotifyPlayer() {
  const [link, setLink] = useState(
    () => localStorage.getItem(spotifyKey) ?? "",
  );
  const [embed, setEmbed] = useState<string | null>(null);
  const [error, setError] = useState(false);
  return (
    <section className="room-spotify" aria-label="Spotify music">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const url = spotifyEmbedUrl(link);
          setError(!url);
          setEmbed(url);
          if (url) localStorage.setItem(spotifyKey, link.trim());
        }}
      >
        <label>
          Spotify playlist link
          <input
            type="url"
            inputMode="url"
            placeholder="https://open.spotify.com/playlist/…"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
        </label>
        <button type="submit">Load</button>
        {embed && (
          <button type="button" onClick={() => setEmbed(null)}>
            Remove
          </button>
        )}
      </form>
      {error && (
        <p className="room-hint" role="alert">
          Paste a link from open.spotify.com (Share → Copy link).
        </p>
      )}
      {embed ? (
        <iframe
          title="Spotify player"
          src={embed}
          height={152}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          referrerPolicy="no-referrer"
        />
      ) : (
        <p className="room-hint">
          Nothing loads from Spotify until you press Load. Plays previews unless
          you’re signed in to Spotify in this browser.
        </p>
      )}
    </section>
  );
}

export default function FocusRoom({
  mode,
  duration,
  seconds,
  subject,
  saveLabel,
  control,
}: {
  mode: "focus" | "break";
  duration: number;
  seconds: number;
  subject?: string;
  saveLabel: string;
  control: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const elapsed = Math.max(0, Math.min(1, 1 - seconds / (duration * 60)));
  const time = [Math.floor(seconds / 60), seconds % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
  return (
    <>
      <button
        className="room-entry"
        ref={trigger}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <Expand size={16} aria-hidden="true" /> Open focus room
      </button>
      <dialog
        ref={dialog}
        className="focus-room"
        aria-labelledby="room-heading"
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
      >
        <div className="room-frame">
          <header>
            <span>LERNVANE PRO · FOCUS ROOM</span>
            <button onClick={() => dialog.current?.close()}>
              <X size={16} aria-hidden="true" /> Leave room
            </button>
          </header>
          <div className="room-center">
            <p>
              {duration}-minute {mode === "focus" ? "focus session" : "break"}
            </p>
            <h2 id="room-heading">
              {mode === "focus"
                ? subject || "General study"
                : "Time to recharge"}
            </h2>
            <div
              className="room-dial"
              style={{ "--elapsed": elapsed + "turn" } as CSSProperties}
            >
              <span role="timer" aria-label="Time remaining">
                {time}
              </span>
            </div>
            {control}
            <p className="room-hint" role="status">
              {seconds === 0
                ? "Session complete."
                : "Leaving the room won’t change your timer."}
            </p>
            <p className="room-hint" role="status">
              {saveLabel}
            </p>
            {open && <StudySounds />}
            {open && <SpotifyPlayer />}
          </div>
        </div>
      </dialog>
    </>
  );
}
