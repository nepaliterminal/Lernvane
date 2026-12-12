import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import { Crams, Features, Flashcard, Intro, Outro, Problem } from "./scenes";
import { Soundtrack } from "./Soundtrack";

const center = { justifyContent: "center", alignItems: "center" } as const;

export const CramlyLaunch: React.FC = () => (
  <>
    <Soundtrack />
    <TransitionSeries>
      <TransitionSeries.Sequence name="Intro" durationInFrames={90}>
        <Intro name="Intro" style={{ backgroundColor: "#f3eee3", ...center }} />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={fade()}
        timing={linearTiming({ durationInFrames: 15 })}
      />
      <TransitionSeries.Sequence name="Problem" durationInFrames={105}>
        <Problem
          name="Problem"
          style={{ backgroundColor: "#1d211e", ...center }}
        />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={slide({ direction: "from-bottom" })}
        timing={linearTiming({ durationInFrames: 15 })}
      />
      <TransitionSeries.Sequence name="Features" durationInFrames={150}>
        <Features
          name="Features"
          style={{ backgroundColor: "#f3eee3", ...center }}
        />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={slide({ direction: "from-right" })}
        timing={linearTiming({ durationInFrames: 15 })}
      />
      <TransitionSeries.Sequence name="Flashcard" durationInFrames={120}>
        <Flashcard
          name="Flashcard"
          style={{ backgroundColor: "#e7ebdd", ...center }}
        />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={wipe({ direction: "from-left" })}
        timing={linearTiming({ durationInFrames: 15 })}
      />
      <TransitionSeries.Sequence name="Crams" durationInFrames={105}>
        <Crams name="Crams" style={{ backgroundColor: "#9b311e", ...center }} />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={fade()}
        timing={linearTiming({ durationInFrames: 15 })}
      />
      <TransitionSeries.Sequence name="Outro" durationInFrames={120}>
        <Outro name="Outro" style={{ backgroundColor: "#f3eee3", ...center }} />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  </>
);
