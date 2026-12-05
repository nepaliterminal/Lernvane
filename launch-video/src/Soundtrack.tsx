import { Audio } from "@remotion/media";
import { Sequence, staticFile } from "remotion";

type Cue = {
  readonly at: number;
  readonly sound: string;
  readonly volume: number;
};

const sfx = (sound: string, volume: number, frames: number[]): Cue[] =>
  frames.map((at) => ({ at, sound, volume }));

// Frames are absolute timeline positions in CramlyLaunch (scenes start at 0, 75, 165, 300, 405, 495).
const cues: Cue[] = [
  ...sfx("pop", 0.5, [0]),
  ...sfx("whoosh", 0.55, [74, 164, 299, 404, 494]),
  ...sfx("pop", 0.18, [76, 81, 86, 91, 96, 101]),
  ...sfx("pop", 0.25, [177, 185, 193, 201]),
  ...sfx("flip", 0.7, [331]),
  ...sfx("click", 0.6, [372]),
  ...sfx("tick", 0.35, [415, 425, 435, 445, 455, 465, 475, 485]),
  ...sfx("coin", 0.4, [420, 428, 437, 448, 462]),
  ...sfx("coin", 0.6, [478]),
  ...sfx("pop", 0.3, [445, 457]),
  ...sfx("pop", 0.45, [496]),
  ...sfx("chime", 0.45, [511]),
];

export const Soundtrack: React.FC = () => (
  <>
    <Audio name="Music" src={staticFile("audio/music.mp3")} volume={0.6} />
    {cues.map((c, i) => (
      <Sequence key={i} name={`SFX ${c.sound}`} from={c.at} layout="none">
        <Audio src={staticFile(`audio/${c.sound}.wav`)} volume={c.volume} />
      </Sequence>
    ))}
  </>
);
