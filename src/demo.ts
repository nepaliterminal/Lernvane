import type { Attempt, Card, Question, State } from "./model";
import { dateIn, initialState } from "./model";
import { curriculumTopic } from "./curriculum";

export const demoWorkspaceKey = "cramly:workspace:demo";

export function isDemoLink(search = location.search) {
  return new URLSearchParams(search).has("demo");
}

const subjects = [
  { id: "demo-bio", name: "AP Biology", color: "sage", examIn: 12 },
  { id: "demo-alg", name: "Algebra II", color: "blue", examIn: 19 },
  { id: "demo-hist", name: "US History", color: "peach", examIn: 26 },
  { id: "demo-chem", name: "Chemistry", color: "lavender", examIn: 33 },
  { id: "demo-eng", name: "English 10", color: "yellow", examIn: null },
] as const;

const cardDecks: Record<string, [string, string][]> = {
  "demo-bio": [
    ["Mitochondria", "Organelle where cellular respiration produces most of the cell’s ATP."],
    ["Glycolysis", "Splits one glucose into two pyruvate in the cytoplasm, netting 2 ATP and 2 NADH."],
    ["Krebs cycle", "Oxidizes acetyl-CoA in the mitochondrial matrix, releasing CO₂ and loading NADH and FADH₂."],
    ["Electron transport chain", "Uses NADH and FADH₂ to pump H⁺ across the inner membrane; O₂ is the final electron acceptor."],
    ["Chemiosmosis", "ATP synthase uses the H⁺ gradient to make ATP."],
    ["Light-dependent reactions", "In the thylakoid: split water, release O₂ and make ATP and NADPH."],
    ["Calvin cycle", "In the stroma: fixes CO₂ into G3P using ATP and NADPH."],
    ["Rubisco", "Enzyme that fixes CO₂ to RuBP in the Calvin cycle."],
  ],
  "demo-alg": [
    ["Quadratic formula", "x = (−b ± √(b² − 4ac)) / 2a"],
    ["Discriminant", "b² − 4ac: positive → 2 real roots, zero → 1, negative → 2 complex roots."],
    ["Vertex form", "y = a(x − h)² + k, with vertex (h, k)."],
    ["i²", "−1"],
    ["Log rule: log(ab)", "log a + log b"],
    ["Change of base", "logₐ x = log x / log a"],
  ],
  "demo-hist": [
    ["Missouri Compromise (1820)", "Admitted Missouri as a slave state and Maine as free; banned slavery north of 36°30′."],
    ["Compromise of 1850", "California entered free; stronger Fugitive Slave Act; popular sovereignty in Utah and New Mexico."],
    ["Kansas–Nebraska Act (1854)", "Let settlers vote on slavery, repealing the 36°30′ line and sparking “Bleeding Kansas.”"],
    ["Dred Scott v. Sandford (1857)", "Ruled enslaved people were not citizens and Congress could not ban slavery in territories."],
    ["Emancipation Proclamation", "1863 order freeing enslaved people in Confederate-held states."],
  ],
  "demo-chem": [
    ["Avogadro’s number", "6.022 × 10²³ particles per mole"],
    ["Molar mass", "Mass of one mole of a substance, in g/mol."],
    ["Limiting reactant", "The reactant used up first; it sets the maximum product."],
    ["Percent yield", "(actual ÷ theoretical) × 100%"],
  ],
  "demo-eng": [
    ["Ethos", "Appeal to the speaker’s credibility or character."],
    ["Pathos", "Appeal to the audience’s emotions."],
    ["Logos", "Appeal to logic and evidence."],
  ],
};

function cards(): Card[] {
  return Object.entries(cardDecks).flatMap(([subject, deck]) =>
    deck.map(([front, back], i) => {
      const interval = [0, 1, 3, 6, 2, 9, 1, 4][i % 8];
      // Roughly a third are due now, the rest spread over the week.
      const due = i % 3 === 0 ? dateIn(-(i % 2)) : dateIn(1 + (i % 6));
      return {
        id: `${subject}-card-${i}`,
        subject,
        front,
        back,
        due,
        interval,
        reviews: interval ? 1 + (i % 5) : 0,
      };
    }),
  );
}

const q = (
  id: string,
  topic: string,
  prompt: string,
  options: string[],
  answer: number,
  explanation: string,
): Question => ({ id, topic, prompt, options, answer, explanation });

const quizzes: State["quizzes"] = [
  {
    id: "demo-quiz-resp",
    title: "Cellular respiration check-in",
    subject: "demo-bio",
    questions: [
      q("demo-q1", "Glycolysis", "Where does glycolysis take place?", ["Mitochondrial matrix", "Cytoplasm", "Thylakoid membrane", "Nucleus"], 1, "Glycolysis happens in the cytoplasm and does not need oxygen."),
      q("demo-q2", "Electron transport chain", "What is the final electron acceptor in the electron transport chain?", ["NAD⁺", "Water", "Oxygen", "Carbon dioxide"], 2, "O₂ accepts electrons and combines with H⁺ to form water."),
      q("demo-q3", "Krebs cycle", "Which molecule enters the Krebs cycle?", ["Glucose", "Pyruvate", "Acetyl-CoA", "Lactate"], 2, "Pyruvate is converted to acetyl-CoA before it enters the cycle."),
      q("demo-q4", "Chemiosmosis", "ATP synthase is powered directly by…", ["A proton (H⁺) gradient", "Glucose", "Sunlight", "Carbon fixation"], 0, "H⁺ ions flowing back through ATP synthase drive ATP production."),
      q("demo-q5", "Electron transport chain", "About how many ATP does aerobic respiration yield per glucose?", ["2", "4", "About 30–32", "About 100"], 2, "Oxidative phosphorylation produces most of the ~30–32 ATP."),
    ],
  },
  {
    id: "demo-quiz-quad",
    title: "Quadratics and complex numbers",
    subject: "demo-alg",
    questions: [
      q("demo-q6", "Discriminant", "How many real roots does x² + 4x + 5 = 0 have?", ["0", "1", "2", "Infinitely many"], 0, "b² − 4ac = 16 − 20 = −4 < 0, so the roots are complex."),
      q("demo-q7", "Vertex form", "What is the vertex of y = 2(x − 3)² + 1?", ["(−3, 1)", "(3, 1)", "(3, −1)", "(2, 3)"], 1, "In vertex form y = a(x − h)² + k the vertex is (h, k)."),
      q("demo-q8", "Complex numbers", "Simplify (2 + i)(2 − i).", ["3", "4 − i", "5", "4 + i²"], 2, "(2 + i)(2 − i) = 4 − i² = 4 + 1 = 5."),
      q("demo-q9", "Quadratic formula", "Solve x² − 5x + 6 = 0.", ["x = 1, 6", "x = 2, 3", "x = −2, −3", "x = 5, 6"], 1, "It factors as (x − 2)(x − 3) = 0."),
    ],
  },
  {
    id: "demo-quiz-sectional",
    title: "Road to the Civil War",
    subject: "demo-hist",
    questions: [
      q("demo-q10", "Compromises", "Which law repealed the Missouri Compromise line?", ["Compromise of 1850", "Kansas–Nebraska Act", "Wilmot Proviso", "Homestead Act"], 1, "The Kansas–Nebraska Act allowed popular sovereignty north of 36°30′."),
      q("demo-q11", "Supreme Court", "Dred Scott v. Sandford ruled that…", ["Slavery was unconstitutional", "Congress could not ban slavery in territories", "Kansas must be free", "States could nullify federal law"], 1, "Chief Justice Taney held the Missouri Compromise unconstitutional."),
      q("demo-q12", "Compromises", "Under the Compromise of 1850, California entered the Union as…", ["A slave state", "A free state", "A territory", "Part of Mexico"], 1, "California’s admission as a free state upset the Senate balance."),
    ],
  },
];

// Scores trend upward over three weeks, with one weaker topic per subject.
const attemptPlan: [quiz: string, daysAgo: number, missed: string[]][] = [
  ["demo-quiz-resp", 20, ["Electron transport chain", "Krebs cycle"]],
  ["demo-quiz-quad", 18, ["Discriminant", "Complex numbers"]],
  ["demo-quiz-sectional", 16, ["Supreme Court"]],
  ["demo-quiz-resp", 13, ["Electron transport chain"]],
  ["demo-quiz-quad", 11, ["Complex numbers"]],
  ["demo-quiz-sectional", 9, ["Supreme Court"]],
  ["demo-quiz-resp", 6, ["Electron transport chain"]],
  ["demo-quiz-quad", 4, ["Complex numbers"]],
  ["demo-quiz-resp", 2, []],
  ["demo-quiz-sectional", 1, []],
];

function attempts(): Attempt[] {
  return attemptPlan.map(([quizId, daysAgo, missed], i) => {
    const quiz = quizzes.find((x) => x.id === quizId)!;
    const missedOnce = new Set<string>();
    const topics = quiz.questions.map((question) => {
      const wrong =
        missed.includes(question.topic) && !missedOnce.has(question.topic);
      if (wrong) missedOnce.add(question.topic);
      return { topic: question.topic, correct: !wrong };
    });
    return {
      id: "demo-attempt-" + i,
      quiz: quiz.id,
      subject: quiz.subject,
      date: dateIn(-daysAgo),
      correct: topics.filter((t) => t.correct).length,
      total: topics.length,
      topics,
    };
  });
}

function sessions(): State["sessions"] {
  // A nine-day streak ending today, with a gap before it.
  const minutes = [35, 50, 45, 60, 25, 70, 40, 55, 30, 0, 45, 25, 0, 60, 35, 0, 20, 40];
  return minutes.flatMap((m, daysAgo) =>
    m ? [{ id: "demo-session-" + daysAgo, date: dateIn(-daysAgo), minutes: m }] : [],
  );
}

const notes: State["notes"] = [
  {
    id: "demo-note-resp",
    subject: "demo-bio",
    title: "Unit 3 · Cellular respiration",
    updated: dateIn(-1),
    body: `## Big picture
C₆H₁₂O₆ + 6 O₂ → 6 CO₂ + 6 H₂O + ATP. Respiration releases energy stored in glucose in small, controlled steps.

## Stages
- **Glycolysis** (cytoplasm): glucose → 2 pyruvate, net 2 ATP + 2 NADH. No oxygen needed.
- **Pyruvate oxidation**: pyruvate → acetyl-CoA, releases CO₂.
- **Krebs cycle** (matrix): makes NADH, FADH₂, 2 ATP and CO₂ per glucose.
- **Electron transport chain** (inner membrane): pumps H⁺; O₂ is the final electron acceptor.
- **Chemiosmosis**: ATP synthase uses the H⁺ gradient → ~26–28 ATP.

## Ms. Patel said this will be on the test
Compare where each stage happens and what goes **in** and **out**. Practice reading the ATP yield table.

Fermentation: regenerates NAD⁺ so glycolysis can continue without O₂ (lactic acid in muscles, ethanol in yeast).`,
  },
  {
    id: "demo-note-photo",
    subject: "demo-bio",
    title: "Unit 3 · Photosynthesis",
    updated: dateIn(-4),
    body: `## Two stages
1. **Light-dependent reactions** in the thylakoid membranes: water is split, O₂ released, ATP and NADPH made.
2. **Calvin cycle** in the stroma: rubisco fixes CO₂ onto RuBP → G3P → glucose.

## Connection to respiration
The products of photosynthesis are the reactants of respiration, and vice versa.

## Limiting factors
Light intensity, CO₂ concentration and temperature.`,
  },
  {
    id: "demo-note-quad",
    subject: "demo-alg",
    title: "Quadratics toolkit",
    updated: dateIn(-2),
    body: `## Three forms
- Standard: y = ax² + bx + c
- Vertex: y = a(x − h)² + k
- Factored: y = a(x − r₁)(x − r₂)

## Discriminant b² − 4ac
Positive → 2 real roots · zero → 1 real root · negative → 2 complex roots.

## Complex numbers
i = √−1 and i² = −1. Multiply conjugates: (a + bi)(a − bi) = a² + b².`,
  },
  {
    id: "demo-note-civil",
    subject: "demo-hist",
    title: "Sectionalism, 1820–1860",
    updated: dateIn(-3),
    body: `## Timeline
- 1820 Missouri Compromise
- 1846 Wilmot Proviso (failed)
- 1850 Compromise of 1850
- 1854 Kansas–Nebraska Act → Bleeding Kansas
- 1857 Dred Scott decision
- 1860 Lincoln elected; South Carolina secedes

## Essay angle
Each compromise delayed the conflict but made the next crisis sharper.`,
  },
  {
    id: "demo-note-stoich",
    subject: "demo-chem",
    title: "Stoichiometry steps",
    updated: dateIn(-6),
    body: `1. Balance the equation.
2. Convert grams → moles (÷ molar mass).
3. Use the mole ratio.
4. Convert moles → grams (× molar mass).

Find the **limiting reactant** first when two amounts are given.`,
  },
  {
    id: "demo-note-gatsby",
    subject: "demo-eng",
    title: "Rhetorical analysis essay plan",
    updated: dateIn(-5),
    body: `Speech: JFK, “We choose to go to the Moon” (1962).

- Thesis: Kennedy pairs logos with national pride to turn a costly program into a shared challenge.
- Body 1: logos — budget and timeline details.
- Body 2: pathos — “not because they are easy, but because they are hard.”
- Body 3: ethos — speaking as president at Rice University.`,
  },
];

function curriculum(): NonNullable<State["curriculum"]> {
  return {
    scope: "school",
    school: "Riverside High School",
    county: "Fairfax County Public Schools",
    state: "Virginia",
    grade: "10",
    course: "AP Biology",
    yearStart: dateIn(-90),
    automatic: false,
    weeksPerQuarter: 9,
    quarter: 2,
    week: 4,
    sourceName: "AP Biology pacing guide 2026–27",
    sourceUrl: "",
    material:
      "Quarter 1: chemistry of life, cell structure, membranes. Quarter 2: cellular energetics, cell communication and the cell cycle. Labs: enzyme activity, photosynthesis rate with leaf disks, cellular respiration with germinating peas.",
    currentTopic: "",
    units: [
      { id: "demo-u1", title: "Chemistry of life", detail: "Water, macromolecules, enzymes", quarter: 1, startWeek: 1, endWeek: 3 },
      { id: "demo-u2", title: "Cell structure and function", detail: "Organelles, membranes, transport", quarter: 1, startWeek: 4, endWeek: 9 },
      { id: "demo-u3", title: "Cellular energetics", detail: "Enzymes, photosynthesis, cellular respiration", quarter: 2, startWeek: 1, endWeek: 5 },
      { id: "demo-u4", title: "Cell communication and the cell cycle", detail: "Signal transduction, feedback, mitosis", quarter: 2, startWeek: 6, endWeek: 9 },
      { id: "demo-u5", title: "Heredity", detail: "Meiosis, Mendelian genetics", quarter: 3, startWeek: 1, endWeek: 4 },
    ],
  };
}

export function demoBattle() {
  return {
    quiz: quizzes[0],
    topic: curriculumTopic(curriculum(), dateIn(0)),
  };
}

// A realistic tenth-grade workspace, dated relative to today so it never looks stale.
export function demoState(): State {
  return {
    ...initialState(),
    name: "Maya",
    goal: 60,
    curriculum: curriculum(),
    subjects: subjects.map(({ id, name, color, examIn }) => ({
      id,
      name,
      color,
      exam: examIn === null ? "" : dateIn(examIn),
    })),
    notes,
    cards: cards(),
    quizzes,
    attempts: attempts(),
    assignments: [
      { id: "demo-a1", subject: "demo-bio", title: "Cellular respiration lab report", due: dateIn(2), done: false, type: "Lab" },
      { id: "demo-a2", subject: "demo-alg", title: "Problem set 4.3: complex roots", due: dateIn(1), done: false, type: "Homework" },
      { id: "demo-a3", subject: "demo-hist", title: "DBQ outline: causes of the Civil War", due: dateIn(5), done: false, type: "Essay" },
      { id: "demo-a4", subject: "demo-eng", title: "Rhetorical analysis final draft", due: dateIn(8), done: false, type: "Essay" },
      { id: "demo-a5", subject: "demo-chem", title: "Stoichiometry worksheet", due: dateIn(-1), done: true, type: "Homework" },
      { id: "demo-a6", subject: "demo-bio", title: "Photosynthesis reading quiz", due: dateIn(-3), done: true, type: "Quiz" },
    ],
    grades: [
      { id: "demo-g1", subject: "demo-bio", title: "Unit 1 test", score: 84, weight: 20 },
      { id: "demo-g2", subject: "demo-bio", title: "Enzyme lab", score: 92, weight: 10 },
      { id: "demo-g3", subject: "demo-bio", title: "Unit 2 test", score: 78, weight: 20 },
      { id: "demo-g4", subject: "demo-alg", title: "Quiz 4.1", score: 71, weight: 10 },
      { id: "demo-g5", subject: "demo-alg", title: "Unit 3 test", score: 86, weight: 25 },
      { id: "demo-g6", subject: "demo-hist", title: "Reconstruction essay", score: 90, weight: 15 },
      { id: "demo-g7", subject: "demo-hist", title: "Unit 4 test", score: 82, weight: 20 },
      { id: "demo-g8", subject: "demo-chem", title: "Mole lab", score: 95, weight: 10 },
      { id: "demo-g9", subject: "demo-chem", title: "Unit 2 test", score: 74, weight: 25 },
      { id: "demo-g10", subject: "demo-eng", title: "Narrative essay", score: 93, weight: 20 },
    ],
    mistakes: [
      { id: "demo-m1", subject: "demo-bio", question: "What is the final electron acceptor in the electron transport chain?", answer: "Oxygen", options: ["NAD⁺", "Water", "Oxygen", "Carbon dioxide"], explanation: "O₂ accepts electrons and combines with H⁺ to form water.", resolved: false },
      { id: "demo-m2", subject: "demo-alg", question: "Simplify (2 + i)(2 − i).", answer: "5", options: ["3", "4 − i", "5", "4 + i²"], explanation: "(2 + i)(2 − i) = 4 − i² = 4 + 1 = 5.", resolved: false },
      { id: "demo-m3", subject: "demo-hist", question: "Dred Scott v. Sandford ruled that…", answer: "Congress could not ban slavery in territories", options: ["Slavery was unconstitutional", "Congress could not ban slavery in territories", "Kansas must be free", "States could nullify federal law"], explanation: "Chief Justice Taney held the Missouri Compromise unconstitutional.", resolved: false },
      { id: "demo-m4", subject: "demo-alg", question: "How many real roots does x² + 4x + 5 = 0 have?", answer: "0", options: ["0", "1", "2", "Infinitely many"], explanation: "The discriminant is −4, so both roots are complex.", resolved: true },
    ],
    sessions: sessions(),
    plans: [
      { id: "demo-p1", subject: "demo-bio", title: "Review electron transport chain", date: dateIn(0), minutes: 25, done: true },
      { id: "demo-p2", subject: "demo-alg", title: "Complex numbers practice", date: dateIn(0), minutes: 30, done: false },
      { id: "demo-p3", subject: "demo-hist", title: "DBQ document analysis", date: dateIn(1), minutes: 40, done: false },
      { id: "demo-p4", subject: "demo-bio", title: "Lab report: data and analysis", date: dateIn(1), minutes: 45, done: false },
      { id: "demo-p5", subject: "demo-chem", title: "Limiting reactant problems", date: dateIn(3), minutes: 30, done: false },
      { id: "demo-p6", subject: "demo-bio", title: "Unit 3 practice exam", date: dateIn(10), minutes: 50, done: false },
    ],
    guides: [
      {
        id: "demo-guide-1",
        subject: "demo-bio",
        title: "Study guide · Cellular energetics",
        updated: dateIn(-1),
        body: `## Must know
- Where each stage of respiration and photosynthesis happens
- Inputs and outputs of each stage
- How the H⁺ gradient powers ATP synthase

## Practice
1. Draw the mitochondrion and label each stage.
2. Explain why cyanide (which blocks the ETC) stops ATP production.
3. Compare chemiosmosis in chloroplasts and mitochondria.`,
      },
    ],
  };
}
