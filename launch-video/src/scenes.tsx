import {
  Bot,
  Brain,
  CalendarClock,
  Flame,
  Layers,
  Target,
  Timer,
} from "lucide-react";
import type React from "react";
import {
  Easing,
  Interactive,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { sans, serif } from "./fonts";
import { Logo } from "./Logo";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const useVertical = () => {
  const { width, height } = useVideoConfig();
  return height > width;
};

const useEnter = (delay: number) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping: 200 } });
};

const IntroInner: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vertical = useVertical();
  const pop = spring({ frame, fps, config: { damping: 12, mass: 0.8 } });
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 36,
      }}
    >
      <div
        style={{
          scale: String(pop),
          rotate: `${interpolate(pop, [0, 1], [-12, 0])}deg`,
        }}
      >
        <Logo size={220} />
      </div>
      <Interactive.Div
        name="Wordmark"
        style={{
          fontFamily: serif,
          fontWeight: 600,
          fontSize: 190,
          color: "#23251f",
          letterSpacing: -4,
          lineHeight: 1,
          opacity: interpolate(frame, [12, 30], [0, 1], clamp),
          translate: interpolate(
            frame,
            [12, 1 * fps],
            ["0px 40px", "0px 0px"],
            {
              easing: Easing.spring({ damping: 200 }),
              ...clamp,
            },
          ),
        }}
      >
        Cramly
      </Interactive.Div>
      <Interactive.Div
        name="Tagline"
        style={{
          fontFamily: sans,
          fontSize: vertical ? 46 : 56,
          color: "#69675c",
          opacity: interpolate(frame, [30, 48], [0, 1], clamp),
        }}
      >
        Your whole study desk, in one tab.
      </Interactive.Div>
    </div>
  );
};

export const Intro = Interactive.create({
  Component: IntroInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});

const chips = [
  { label: "notes_final_v3.docx", x: -560, y: -250, r: -8 },
  { label: "flashcard app", x: 520, y: -270, r: 6 },
  { label: "quiz site", x: -640, y: 40, r: 5 },
  { label: "timer tab", x: 620, y: 20, r: -6 },
  { label: "grades.xlsx", x: -420, y: 290, r: -4 },
  { label: '"explain this" chat', x: 430, y: 300, r: 7 },
];

const chipsVertical = [
  { x: -170, y: -700 },
  { x: 200, y: -520 },
  { x: -190, y: -340 },
  { x: 180, y: 360 },
  { x: -200, y: 540 },
  { x: 150, y: 720 },
];

const ProblemInner: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vertical = useVertical();
  const collapse = spring({ frame: frame - 62, fps, config: { damping: 200 } });
  return (
    <>
      {chips.map((chip, i) => {
        const c = vertical ? { ...chip, ...chipsVertical[i] } : chip;
        const enter = spring({
          frame: frame - i * 5,
          fps,
          config: { damping: 14 },
        });
        const drift = Math.sin((frame + i * 20) / 18) * 8;
        return (
          <div
            key={c.label}
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              translate: `calc(-50% + ${c.x * (1 - collapse)}px) calc(-50% + ${
                c.y * (1 - collapse) + drift
              }px)`,
              rotate: `${c.r * (1 - collapse)}deg`,
              scale: String(enter * (1 - collapse * 0.7)),
              opacity: 1 - collapse,
              padding: "22px 36px",
              borderRadius: 18,
              background: "#262c27",
              border: "2px solid #3a433b",
              color: "#afb4a7",
              fontFamily: sans,
              fontSize: 40,
              whiteSpace: "nowrap",
            }}
          >
            {c.label}
          </div>
        );
      })}
      <Interactive.Div
        name="Problem headline"
        style={{
          fontFamily: serif,
          fontWeight: 600,
          fontSize: vertical ? 92 : 110,
          color: "#efeee4",
          textAlign: "center",
          lineHeight: 1.1,
          opacity: interpolate(frame, [20, 36], [0, 1], clamp),
          scale: interpolate(frame, [20, 2 * fps], [0.92, 1], {
            easing: Easing.spring({ damping: 200 }),
            ...clamp,
          }),
        }}
      >
        Studying shouldn't
        <br />
        take six tabs.
      </Interactive.Div>
    </>
  );
};

export const Problem = Interactive.create({
  Component: ProblemInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});

const FeatureCard: React.FC<{
  readonly icon: React.ReactNode;
  readonly title: string;
  readonly body: string;
  readonly bg: string;
  readonly ink: string;
  readonly delay: number;
}> = ({ icon, title, body, bg, ink, delay }) => {
  const p = useEnter(delay);
  const vertical = useVertical();
  return (
    <div
      style={{
        width: vertical ? 440 : 380,
        height: vertical ? 480 : 440,
        borderRadius: 32,
        background: bg,
        padding: 44,
        display: "flex",
        flexDirection: "column",
        gap: 24,
        opacity: p,
        translate: `0px ${interpolate(p, [0, 1], [80, 0])}px`,
        boxShadow: "0 20px 60px #23251f14",
      }}
    >
      <div
        style={{
          width: 96,
          height: 96,
          borderRadius: 24,
          background: "#fffdf6",
          color: ink,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {icon}
      </div>
      <div
        style={{ fontFamily: serif, fontWeight: 600, fontSize: 52, color: ink }}
      >
        {title}
      </div>
      <div
        style={{
          fontFamily: sans,
          fontSize: 34,
          lineHeight: 1.3,
          color: "#23251f",
        }}
      >
        {body}
      </div>
    </div>
  );
};

const FeaturesInner: React.FC = () => {
  const frame = useCurrentFrame();
  const vertical = useVertical();
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 80,
      }}
    >
      <Interactive.Div
        name="Features headline"
        style={{
          fontFamily: serif,
          fontWeight: 600,
          fontSize: vertical ? 92 : 96,
          color: "#23251f",
          textAlign: "center",
          maxWidth: vertical ? 900 : undefined,
          lineHeight: 1.1,
          opacity: interpolate(frame, [0, 15], [0, 1], clamp),
        }}
      >
        Everything you need to learn it.
      </Interactive.Div>
      <div
        style={{
          display: "flex",
          gap: 40,
          flexWrap: "wrap",
          justifyContent: "center",
          width: vertical ? 920 : undefined,
        }}
      >
        <FeatureCard
          icon={<Bot size={56} />}
          title="AI tutor"
          body="Ask about your notes. Get step-by-step answers."
          bg="#e9eddf"
          ink="#536447"
          delay={12}
        />
        <FeatureCard
          icon={<Layers size={56} />}
          title="Flashcards"
          body="Spaced repetition that schedules every review."
          bg="#eae6f0"
          ink="#6d6085"
          delay={20}
        />
        <FeatureCard
          icon={<Target size={56} />}
          title="Quizzes"
          body="A mistake bank that catches what you missed."
          bg="#f3e3d6"
          ink="#8b4e32"
          delay={28}
        />
        <FeatureCard
          icon={<CalendarClock size={56} />}
          title="Planner"
          body="Exam countdowns and revision on autopilot."
          bg="#e3eaf0"
          ink="#4e6a82"
          delay={36}
        />
      </div>
    </div>
  );
};

export const Features = Interactive.create({
  Component: FeaturesInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});

const ratings = [
  { label: "Again", when: "1 min" },
  { label: "Hard", when: "1 day" },
  { label: "Good", when: "4 days" },
  { label: "Easy", when: "9 days" },
];

const FlashcardInner: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const flip = spring({ frame: frame - 30, fps, config: { damping: 16 } });
  const showFront = flip < 0.5;
  const pick = spring({ frame: frame - 72, fps, config: { damping: 12 } });
  const vertical = useVertical();
  return (
    <div
      style={{
        display: "flex",
        flexDirection: vertical ? "column" : "row",
        alignItems: "center",
        gap: vertical ? 80 : 100,
        padding: vertical ? "0 80px" : "0 120px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 28,
          width: vertical ? 920 : 700,
        }}
      >
        <Interactive.Div
          name="Flashcard headline"
          style={{
            fontFamily: serif,
            fontWeight: 600,
            fontSize: 100,
            lineHeight: 1.05,
            color: "#354d3c",
            opacity: interpolate(frame, [0, 15], [0, 1], clamp),
          }}
        >
          Remember it.
          <br />
          For real.
        </Interactive.Div>
        <Interactive.Div
          name="Flashcard subline"
          style={{
            fontFamily: sans,
            fontSize: 44,
            lineHeight: 1.3,
            color: "#3d644c",
            opacity: interpolate(frame, [10, 25], [0, 1], clamp),
          }}
        >
          Rate each card and Cramly brings it back right before you'd forget.
        </Interactive.Div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 36,
          alignItems: "center",
        }}
      >
        <div
          style={{
            width: vertical ? 920 : 820,
            height: vertical ? 560 : 480,
            borderRadius: 36,
            background: showFront ? "#fffdf6" : "#23251f",
            boxShadow: "0 30px 80px #23251f26",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 24,
            padding: 60,
            scale: `${Math.abs(Math.cos(flip * Math.PI))} 1`,
          }}
        >
          <div
            style={{
              fontFamily: sans,
              fontWeight: 700,
              fontSize: 30,
              letterSpacing: 4,
              color: showFront ? "#9b311e" : "#f4cf76",
            }}
          >
            {showFront ? "BIOLOGY · QUESTION" : "ANSWER"}
          </div>
          <div
            style={{
              fontFamily: serif,
              fontWeight: 500,
              fontSize: 64,
              textAlign: "center",
              lineHeight: 1.2,
              color: showFront ? "#23251f" : "#fff8e6",
            }}
          >
            {showFront
              ? "What does the mitochondria make?"
              : "ATP, the energy your cells run on."}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            gap: 20,
            opacity: interpolate(frame, [50, 62], [0, 1], clamp),
          }}
        >
          {ratings.map((r) => {
            const active = r.label === "Good";
            return (
              <div
                key={r.label}
                style={{
                  width: 185,
                  padding: "20px 0",
                  borderRadius: 20,
                  textAlign: "center",
                  fontFamily: sans,
                  background: active && pick > 0.5 ? "#3d644c" : "#fffdf6",
                  color: active && pick > 0.5 ? "#fffdf6" : "#23251f",
                  scale: active
                    ? String(1 + 0.08 * Math.sin(pick * Math.PI))
                    : "1",
                  border: "2px solid #cbd8cb",
                }}
              >
                <div style={{ fontSize: 36, fontWeight: 700 }}>{r.label}</div>
                <div style={{ fontSize: 26, opacity: 0.75 }}>{r.when}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const Flashcard = Interactive.create({
  Component: FlashcardInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});

const CramsInner: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const count = Math.round(
    interpolate(frame, [15, 75], [0, 1250], {
      ...clamp,
      easing: Easing.out(Easing.cubic),
    }),
  );
  const ring = interpolate(frame, [10, 90], [0, 0.72], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  });
  const minutes = 25 - Math.floor(ring * 25);
  const r = 190;
  const c = 2 * Math.PI * r;
  const badge = spring({ frame: frame - 40, fps, config: { damping: 12 } });
  const vertical = useVertical();
  return (
    <div
      style={{
        display: "flex",
        flexDirection: vertical ? "column" : "row",
        alignItems: "center",
        gap: vertical ? 90 : 140,
      }}
    >
      <div style={{ position: "relative", width: 440, height: 440 }}>
        <svg width={440} height={440} style={{ rotate: "-90deg" }}>
          <circle
            cx={220}
            cy={220}
            r={r}
            stroke="#ffffff33"
            strokeWidth={28}
            fill="none"
          />
          <circle
            cx={220}
            cy={220}
            r={r}
            stroke="#f4cf76"
            strokeWidth={28}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - ring)}
          />
        </svg>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            color: "#fffdf6",
            fontFamily: sans,
          }}
        >
          <Timer size={56} />
          <div style={{ fontSize: 110, fontWeight: 700 }}>
            {String(minutes).padStart(2, "0")}:00
          </div>
          <div style={{ fontSize: 32, opacity: 0.8 }}>Focus room</div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: vertical ? "center" : "flex-start",
          textAlign: vertical ? "center" : "left",
          gap: 30,
          color: "#fffdf6",
          width: vertical ? 920 : 860,
        }}
      >
        <Interactive.Div
          name="Crams headline"
          style={{
            fontFamily: serif,
            fontWeight: 600,
            fontSize: 100,
            lineHeight: 1.05,
            color: "#fffdf6",
            opacity: interpolate(frame, [0, 15], [0, 1], clamp),
          }}
        >
          Focus.
          <br />
          Earn Crams.
        </Interactive.Div>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 20,
            fontFamily: sans,
          }}
        >
          <div style={{ fontSize: 150, fontWeight: 700, color: "#f4cf76" }}>
            {count.toLocaleString("en-US")}
          </div>
          <div style={{ fontSize: 48 }}>Crams</div>
        </div>
        <div
          style={{ display: "flex", gap: 24, fontFamily: sans, fontSize: 38 }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "16px 30px",
              borderRadius: 999,
              background: "#fffdf61f",
              scale: String(badge),
            }}
          >
            <Flame size={40} /> 12-day streak
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "16px 30px",
              borderRadius: 999,
              background: "#fffdf61f",
              scale: String(
                spring({ frame: frame - 52, fps, config: { damping: 12 } }),
              ),
            }}
          >
            <Brain size={40} /> Quiz bonus +50
          </div>
        </div>
      </div>
    </div>
  );
};

export const Crams = Interactive.create({
  Component: CramsInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});

const OutroInner: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vertical = useVertical();
  const pop = spring({ frame, fps, config: { damping: 14 } });
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 40,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 40,
          scale: String(pop),
        }}
      >
        <Logo size={160} />
        <div
          style={{
            fontFamily: serif,
            fontWeight: 600,
            fontSize: 150,
            color: "#23251f",
            letterSpacing: -3,
          }}
        >
          Cramly
        </div>
      </div>
      <Interactive.Div
        name="Outro tagline"
        style={{
          fontFamily: serif,
          fontWeight: 500,
          fontSize: 84,
          color: "#9b311e",
          textAlign: "center",
          maxWidth: vertical ? 800 : undefined,
          lineHeight: 1.15,
          opacity: interpolate(frame, [15, 30], [0, 1], clamp),
          translate: interpolate(
            frame,
            [15, 1 * fps],
            ["0px 30px", "0px 0px"],
            {
              easing: Easing.spring({ damping: 200 }),
              ...clamp,
            },
          ),
        }}
      >
        Study smarter. Cram less.
      </Interactive.Div>
      <Interactive.Div
        name="Pricing pill"
        style={{
          fontFamily: sans,
          fontWeight: 500,
          fontSize: 44,
          color: "#fffdf6",
          backgroundColor: "#23251f",
          padding: "22px 48px",
          borderRadius: 999,
          opacity: interpolate(frame, [32, 46], [0, 1], clamp),
        }}
      >
        Free to start · Pro $5.99/month
      </Interactive.Div>
    </div>
  );
};

export const Outro = Interactive.create({
  Component: OutroInner,
  layout: "absolute-fill",
  schema: { ...Interactive.backgroundSchema },
});
