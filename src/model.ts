export type Subject = { id: string; name: string; color: string; exam: string };
export type Note = {
  id: string;
  subject: string;
  title: string;
  body: string;
  updated: string;
};
export type Card = {
  id: string;
  subject: string;
  front: string;
  back: string;
  due: string;
  interval: number;
  reviews: number;
};
export type Question = {
  id: string;
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
  topic: string;
};
export type Quiz = {
  id: string;
  title: string;
  subject: string;
  questions: Question[];
};
export type Attempt = {
  id: string;
  quiz: string;
  subject: string;
  date: string;
  correct: number;
  total: number;
  topics: { topic: string; correct: boolean }[];
};
export type Assignment = {
  id: string;
  subject: string;
  title: string;
  due: string;
  done: boolean;
  type: string;
};
export type Grade = {
  id: string;
  subject: string;
  title: string;
  score: number;
  weight: number;
};
export type Mistake = {
  id: string;
  subject: string;
  question: string;
  answer: string;
  explanation: string;
  resolved: boolean;
};
export type StudyPlan = {
  id: string;
  title: string;
  subject: string;
  date: string;
  minutes: number;
  done: boolean;
};
export type State = {
  name: string;
  theme: string;
  goal: number;
  subjects: Subject[];
  notes: Note[];
  cards: Card[];
  quizzes: Quiz[];
  attempts: Attempt[];
  assignments: Assignment[];
  grades: Grade[];
  mistakes: Mistake[];
  sessions: { date: string; minutes: number }[];
  plans: StudyPlan[];
  guides: Note[];
};
export const uid = () => crypto.randomUUID();
export const today = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
export function dateIn(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function gradeAverage(grades: Grade[]) {
  const weight = grades.reduce((n, g) => n + g.weight, 0);
  return weight
    ? grades.reduce((n, g) => n + g.score * g.weight, 0) / weight
    : 0;
}
export function streak(sessions: State["sessions"]) {
  const dates = new Set(sessions.map((s) => s.date));
  let n = 0,
    d = new Date();
  if (!dates.has(today())) d.setDate(d.getDate() - 1);
  while (dates.has(d.toLocaleDateString("en-CA"))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
export function mastery(attempts: Attempt[]) {
  const map: Record<string, { right: number; total: number }> = {};
  attempts.forEach((a) =>
    a.topics.forEach((t) => {
      map[t.topic] ??= { right: 0, total: 0 };
      map[t.topic].total++;
      if (t.correct) map[t.topic].right++;
    }),
  );
  return Object.entries(map).map(([topic, v]) => ({
    topic,
    value: Math.round((v.right / v.total) * 100),
    total: v.total,
  }));
}
export function initialState(): State {
  return {
    name: "friend",
    theme: "light",
    goal: 60,
    subjects: [
      { id: "biology", name: "Biology", color: "sage", exam: dateIn(12) },
      { id: "math", name: "Mathematics", color: "lavender", exam: dateIn(8) },
      {
        id: "literature",
        name: "Literature",
        color: "peach",
        exam: dateIn(18),
      },
    ],
    notes: [
      {
        id: "n1",
        subject: "biology",
        title: "The building blocks of life",
        body: "Cells are the basic units of life.\n\nThe nucleus stores DNA and controls cell activities. Mitochondria release usable energy through cellular respiration. The cell membrane is selectively permeable: it controls what enters and leaves a cell.\n\nPhotosynthesis converts light energy into chemical energy. Chloroplasts capture sunlight using chlorophyll. The inputs are carbon dioxide and water; the outputs are glucose and oxygen.",
        updated: today(),
      },
      {
        id: "n2",
        subject: "math",
        title: "Derivatives, simply put",
        body: "A derivative measures the instantaneous rate of change. For f(x) = x^n, the power rule gives f′(x) = nx^(n−1).\n\nExample: the derivative of x² is 2x. The slope of the tangent at x=3 is 6.",
        updated: today(),
      },
    ],
    cards: [
      {
        id: "c1",
        subject: "biology",
        front: "What is the function of mitochondria?",
        back: "They release usable energy (ATP) through cellular respiration.",
        due: today(),
        interval: 0,
        reviews: 0,
      },
      {
        id: "c2",
        subject: "biology",
        front: "What are the products of photosynthesis?",
        back: "Glucose and oxygen.",
        due: today(),
        interval: 0,
        reviews: 0,
      },
      {
        id: "c3",
        subject: "math",
        front: "What is the derivative of x²?",
        back: "2x, using the power rule.",
        due: today(),
        interval: 0,
        reviews: 0,
      },
    ],
    quizzes: [
      {
        id: "q1",
        subject: "biology",
        title: "Cell biology essentials",
        questions: [
          {
            id: "q1a",
            prompt: "Which organelle stores DNA?",
            options: ["Mitochondrion", "Nucleus", "Cell membrane", "Ribosome"],
            answer: 1,
            explanation:
              "The nucleus contains the cell’s genetic material (DNA).",
            topic: "Cell structure",
          },
          {
            id: "q1b",
            prompt: "What is produced during photosynthesis?",
            options: [
              "Carbon dioxide",
              "Only water",
              "Glucose and oxygen",
              "Nitrogen",
            ],
            answer: 2,
            explanation:
              "Plants use light, carbon dioxide, and water to make glucose and oxygen.",
            topic: "Photosynthesis",
          },
          {
            id: "q1c",
            prompt: "What does selectively permeable mean?",
            options: [
              "Everything passes through",
              "Nothing passes through",
              "Only some substances pass through",
              "Only light passes through",
            ],
            answer: 2,
            explanation:
              "The membrane regulates the substances that enter and leave the cell.",
            topic: "Cell structure",
          },
        ],
      },
    ],
    attempts: [],
    assignments: [
      {
        id: "a1",
        subject: "biology",
        title: "Review cell structure notes",
        due: today(),
        done: false,
        type: "Revision",
      },
      {
        id: "a2",
        subject: "math",
        title: "Practice the power rule",
        due: dateIn(1),
        done: false,
        type: "Assignment",
      },
      {
        id: "a3",
        subject: "literature",
        title: "Outline the comparative essay",
        due: dateIn(3),
        done: false,
        type: "Assignment",
      },
    ],
    grades: [],
    mistakes: [],
    sessions: [],
    plans: [],
    guides: [],
  };
}
