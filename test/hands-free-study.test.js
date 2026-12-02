import test from "node:test";
import assert from "node:assert/strict";
import {
  gradedMistakes,
  mistakeCards,
  parseGradedTest,
} from "../src/gradedTest.ts";
import { handsFreeStages, startHandsFree } from "../src/handsFreeStudy.ts";
import { lazyPlan } from "../src/lazyMode.ts";

const today = "2026-11-09";
const subject = { id: "bio", name: "Biology", exam: "2026-11-10" };
const workspace = {
  subjects: [subject],
  assignments: [],
  mistakes: [],
  cards: [],
  attempts: [],
  quizzes: [],
  notes: [],
  reviewPackets: [
    {
      id: "packet",
      subject: "bio",
      testDate: subject.exam,
      title: "Friday’s review",
      text: "Review cells for the test.",
      topics: ["Cells"],
    },
  ],
};
const cells = {
  prompt: "What controls most cell activities?",
  options: ["Nucleus", "Membrane"],
  answer: 0,
  topic: "Cells",
};
const genetics = {
  prompt: "What carries genetic information?",
  options: ["Starch", "DNA"],
  answer: 1,
  topic: "Genetics",
};

test("reads the next test and packet topics before matching quiz questions and their answers", () => {
  const quizzes = [
    { subject: "math", questions: [{ ...cells, prompt: "Solve for x." }] },
    { subject: "bio", questions: [genetics, cells, cells] },
  ];
  const plan = lazyPlan({ ...workspace, quizzes }, today);
  const stages = handsFreeStages(plan, quizzes);
  assert.match(stages[0].text, /Biology test, tomorrow.*review packet: Cells/);
  assert.deepEqual(stages.slice(2, 5), [
    {
      kind: "question",
      text: "What controls most cell activities? A: Nucleus. B: Membrane",
    },
    { kind: "think", duration: 8000 },
    { kind: "answer", text: "The answer is: A: Nucleus" },
  ]);
  assert.deepEqual(
    stages.filter(({ kind }) => kind === "question").map(({ text }) => text),
    [
      "What controls most cell activities? A: Nucleus. B: Membrane",
      "What carries genetic information? A: Starch. B: DNA",
    ],
  );
  assert.equal(stages.at(-1).kind, "done");
});

test("keeps shared question stems with different choices but drops reordered duplicates", () => {
  const quizzes = [
    {
      subject: "bio",
      questions: [
        cells,
        { ...cells, options: ["Membrane", "Nucleus"], answer: 1 },
        { ...cells, options: ["Nucleus", "Ribosome"] },
      ],
    },
  ];
  const stages = handsFreeStages(lazyPlan(workspace, today), quizzes);
  assert.deepEqual(
    stages.filter(({ kind }) => kind === "question").map(({ text }) => text),
    [
      "What controls most cell activities? A: Nucleus. B: Membrane",
      "What controls most cell activities? A: Nucleus. B: Ribosome",
    ],
  );
});

test("uses known Lazy mode answers, or gives a recall prompt for a topics-only packet", () => {
  const state = {
    ...workspace,
    reviewPackets: [],
    cards: [{ subject: "bio", front: "What makes ATP?", back: "Mitochondria" }],
  };
  const cardStages = handsFreeStages(lazyPlan(state, today), []);
  assert.ok(
    cardStages.some(({ text }) => text === "The answer is: Mitochondria"),
  );
  const packetStages = handsFreeStages(lazyPlan(workspace, today), []);
  assert.ok(
    packetStages.some(({ text }) =>
      text?.includes("remember three things about Cells"),
    ),
  );
  assert.ok(
    !packetStages.some(({ kind }) => kind === "question" || kind === "answer"),
  );
});

test("uses open mistakes from the test subject even with a review packet", () => {
  const match = {
    subject: "bio",
    unit: "Cells",
    question: cells.prompt,
    answer: cells.options[cells.answer],
    options: cells.options,
    resolved: false,
  };
  const mistakes = [
    match,
    {
      ...match,
      unit: "Genetics",
      question: genetics.prompt,
      answer: "DNA",
      options: genetics.options,
    },
    { ...match, subject: "math", question: "What is x?" },
    { ...match, resolved: true, question: "An old mistake?" },
  ];
  const plan = lazyPlan({ ...workspace, mistakes }, today);
  const stages = handsFreeStages(plan, [], { mistakes });
  assert.deepEqual(
    stages.filter(({ kind }) => kind === "answer").map(({ text }) => text),
    ["The answer is: A: Nucleus", "The answer is: B: DNA"],
  );
});

test("packet-matching mistakes take priority over off-topic saved quizzes", () => {
  const mistakes = [
    {
      subject: "bio",
      unit: "Cells",
      question: cells.prompt,
      answer: cells.options[cells.answer],
      options: cells.options,
      resolved: false,
    },
  ];
  const quizzes = [
    {
      subject: "bio",
      questions: Array.from({ length: 5 }, (_, i) => ({
        ...genetics,
        prompt: `Genetics question ${i + 1}`,
      })),
    },
  ];
  const plan = lazyPlan({ ...workspace, mistakes, quizzes }, today);
  const stages = handsFreeStages(plan, quizzes, { mistakes });
  const questions = stages.filter(({ kind }) => kind === "question");
  assert.equal(questions.length, 5);
  assert.ok(questions[0].text.startsWith(cells.prompt));
  assert.ok(
    !questions.some(({ text }) => text.startsWith("Genetics question 5")),
  );
});

test("reads a Study Library passage before a saved mistake that depends on it", () => {
  const reading = {
    prompt:
      "Which revision preserves the most information both accounts allow?",
    options: [
      "Nine students switched because of sunshine.",
      "After the racks opened, Friday’s count exceeded Monday’s by nine.",
      "The same twelve students rode both days.",
    ],
    answer: 1,
  };
  const passage =
    "On Monday, 12 students biked to school. New bike racks opened Tuesday. On Friday, 21 students biked.";
  const state = {
    ...workspace,
    reviewPackets: [],
    mistakes: [
      {
        subject: "bio",
        resolved: false,
        question: reading.prompt,
        options: reading.options,
        answer: reading.options[reading.answer],
      },
    ],
  };
  const stages = handsFreeStages(lazyPlan(state, today), [], {
    libraryUnits: [{ subject: "ELA", example: passage, questions: [reading] }],
  });
  assert.ok(
    stages
      .find(({ kind }) => kind === "question")
      .text.startsWith(`Passage: ${passage} Question: ${reading.prompt}`),
  );
});

test("uses the Study Library unit to rank untagged mistakes against packet topics", () => {
  const matching = {
    subject: "bio",
    question: cells.prompt,
    answer: cells.options[cells.answer],
    options: cells.options,
    resolved: false,
  };
  const mistakes = [
    matching,
    ...Array.from({ length: 5 }, (_, i) => ({
      ...matching,
      question: `Unrelated mistake ${i + 1}`,
    })),
  ];
  const plan = lazyPlan({ ...workspace, mistakes }, today);
  const stages = handsFreeStages(plan, [], {
    mistakes,
    libraryUnits: [{ subject: "Science", title: "Cells", questions: [cells] }],
  });
  assert.ok(
    stages
      .find(({ kind }) => kind === "question")
      .text.startsWith(cells.prompt),
  );
});

test("does not read a flashcard generated from a mistake as a second question", () => {
  const mistakes = [
    {
      id: "wrong",
      subject: "bio",
      question: cells.prompt,
      answer: cells.options[cells.answer],
      options: cells.options,
      resolved: false,
    },
  ];
  const cards = mistakeCards(mistakes, today, () => "card");
  const plan = lazyPlan(
    { ...workspace, reviewPackets: [], mistakes, cards },
    today,
  );
  const stages = handsFreeStages(plan, []);
  assert.deepEqual(
    stages.filter(({ kind }) => kind === "question").map(({ text }) => text),
    ["What controls most cell activities? A: Nucleus. B: Membrane"],
  );
});

test("reads imported misses as open questions when the choices omit the known answer", () => {
  const mistakes = gradedMistakes(
    [
      {
        prompt: cells.prompt,
        options: ["Membrane", "Ribosome"],
        studentAnswer: "Membrane",
        correctAnswer: "Nucleus",
      },
    ],
    "bio",
    "Cells quiz",
    () => "wrong",
  );
  const plan = lazyPlan({ ...workspace, reviewPackets: [], mistakes }, today);
  const stages = handsFreeStages(plan, []);
  assert.equal(
    stages.find(({ kind }) => kind === "question").text,
    cells.prompt,
  );
  assert.equal(
    stages.find(({ kind }) => kind === "answer").text,
    "The answer is: Nucleus",
  );
});

test("resolves typed answer letters and case differences before reading imported choices", () => {
  for (const correctAnswer of ["B", "(b)", "nucleus"]) {
    const mistakes = gradedMistakes(
      [
        {
          prompt: cells.prompt,
          options:
            correctAnswer === "nucleus"
              ? ["Membrane", "Nucleus"]
              : ["A. Membrane", "B. Nucleus"],
          ...(correctAnswer === "nucleus" ? { labels: ["a", "b"] } : {}),
          studentAnswer: "Membrane",
          correctAnswer,
        },
      ],
      "bio",
      "Cells quiz",
      () => "wrong",
    );
    const cards = mistakeCards(mistakes, today, () => "card");
    const plan = lazyPlan(
      { ...workspace, reviewPackets: [], mistakes, cards },
      today,
    );
    const stages = handsFreeStages(plan, []);
    assert.deepEqual(
      stages.filter(({ kind }) => kind === "question" || kind === "answer"),
      [
        {
          kind: "question",
          text: "What controls most cell activities? A: Membrane. B: Nucleus",
        },
        { kind: "answer", text: "The answer is: B: Nucleus" },
      ],
    );
  }
});

test("keeps options when a saved quiz answer includes the full printed choice", () => {
  const quizzes = [
    {
      subject: "bio",
      questions: [
        {
          prompt: "What is the final electron acceptor?",
          options: ["A) Water", "B) Oxygen"],
          answer: 1,
          topic: "Respiration",
        },
      ],
    },
  ];
  const stages = handsFreeStages(lazyPlan(workspace, today), quizzes);
  assert.deepEqual(
    stages.filter(({ kind }) => kind === "question" || kind === "answer"),
    [
      {
        kind: "question",
        text: "What is the final electron acceptor? A: Water. B: Oxygen",
      },
      { kind: "answer", text: "The answer is: B: Oxygen" },
    ],
  );
});

test("reads positional letters for choices that refer to other choices", () => {
  const quizzes = [
    {
      subject: "bio",
      questions: [
        {
          prompt: "Which are products of photosynthesis?",
          options: ["Oxygen", "Nitrogen", "Glucose", "Both A and C"],
          answer: 3,
          topic: "Photosynthesis",
        },
      ],
    },
  ];
  const stages = handsFreeStages(lazyPlan(workspace, today), quizzes);
  assert.deepEqual(
    stages.filter(({ kind }) => kind === "question" || kind === "answer"),
    [
      {
        kind: "question",
        text: "Which are products of photosynthesis? A: Oxygen. B: Nitrogen. C: Glucose. D: Both A and C",
      },
      { kind: "answer", text: "The answer is: D: Both A and C" },
    ],
  );
});

test("does not assign new letters to choices with out-of-order printed prefixes", () => {
  const quizzes = [
    {
      subject: "bio",
      questions: [
        {
          prompt: "What is the final electron acceptor?",
          options: ["B) Oxygen", "A) Water"],
          answer: 0,
          topic: "Respiration",
        },
      ],
    },
  ];
  const stages = handsFreeStages(lazyPlan(workspace, today), quizzes);
  assert.deepEqual(
    stages.filter(({ kind }) => kind === "question" || kind === "answer"),
    [
      {
        kind: "question",
        text: "What is the final electron acceptor? B) Oxygen. A) Water",
      },
      { kind: "answer", text: "The answer is: B) Oxygen" },
    ],
  );
});

test("keeps abbreviations when choices do not start with ordered labels", () => {
  const quizzes = [
    {
      subject: "bio",
      questions: [
        {
          prompt: "Which bacterium is shown?",
          options: ["E. coli", "E. faecalis"],
          answer: 0,
          topic: "Bacteria",
        },
      ],
    },
  ];
  const stages = handsFreeStages(lazyPlan(workspace, today), quizzes);
  assert.deepEqual(
    stages.filter(({ kind }) => kind === "question" || kind === "answer"),
    [
      {
        kind: "question",
        text: "Which bacterium is shown? E. coli. E. faecalis",
      },
      { kind: "answer", text: "The answer is: E. coli" },
    ],
  );
});

test("reads only the correct answer text when OCR drops a printed label", () => {
  const [item] = parseGradedTest(
    `1. ${cells.prompt}\nA. Membrane\nC. Nucleus\nD. Ribosome`,
  ).items;
  const [mistake] = gradedMistakes(
    [{ ...item, correctAnswer: "C" }],
    "bio",
    "Cells quiz",
    () => "wrong",
  );
  assert.deepEqual(readPractice(mistake), [
    { kind: "question", text: cells.prompt },
    { kind: "answer", text: "The answer is: Nucleus" },
  ]);
  assert.deepEqual(
    readPractice({
      ...mistake,
      choiceLabels: undefined,
      options: item.options.map((option, i) => `${item.labels[i]}. ${option}`),
    }),
    [
      { kind: "question", text: cells.prompt },
      { kind: "answer", text: "The answer is: Nucleus" },
    ],
  );
  assert.deepEqual(readPractice({ ...mistake, choiceLabels: undefined }), []);

  const packetPlan = lazyPlan({ ...workspace, mistakes: [mistake] }, today);
  assert.deepEqual(
    handsFreeStages(packetPlan, [], { mistakes: [mistake] }).filter(
      ({ kind }) => kind === "question" || kind === "answer",
    ),
    readPractice(mistake),
  );
});

function readPractice(mistake, cards = []) {
  const plan = lazyPlan(
    { ...workspace, reviewPackets: [], mistakes: [mistake], cards },
    today,
  );
  return handsFreeStages(plan, [], { mistakes: [mistake] }).filter(
    ({ kind }) => kind === "question" || kind === "answer",
  );
}

test("reads free-response OCR answers that contain letters", () => {
  for (const answer of ["K", "Vitamins A and K"]) {
    const [mistake] = gradedMistakes(
      [
        {
          prompt: "What did the teacher write?",
          options: [],
          correctAnswer: answer,
        },
      ],
      "bio",
      "Cells quiz",
      () => "wrong",
    );
    assert.deepEqual(readPractice(mistake), [
      { kind: "question", text: mistake.question },
      { kind: "answer", text: `The answer is: ${answer}` },
    ]);
  }
});

test("skips references to unlabeled imported choices even when followed by prose", () => {
  for (const answer of [
    "A only",
    "Only A",
    "Choices A, B and C",
    "A and C are both correct",
    "A, B and C are all correct",
    "A only is correct",
  ]) {
    const [mistake] = gradedMistakes(
      [
        {
          prompt: cells.prompt,
          options: [answer, "Other"],
          correctAnswer: answer,
        },
      ],
      "bio",
      "Cells quiz",
      () => "wrong",
    );
    assert.deepEqual(readPractice(mistake), []);
  }
});

test("reads letter fractions from unlabeled imported choices as answer text", () => {
  for (const answer of ["x/y", "X/Y"]) {
    const [mistake] = gradedMistakes(
      [
        {
          prompt: "What is the ratio?",
          options: [answer, "No ratio"],
          correctAnswer: answer,
        },
      ],
      "bio",
      "Cells quiz",
      () => "wrong",
    );
    assert.deepEqual(readPractice(mistake), [
      { kind: "question", text: mistake.question },
      { kind: "answer", text: `The answer is: ${answer}` },
    ]);
  }
});

test("skips answers that refer to choices when OCR captured none", () => {
  for (const answer of [
    "All of the above",
    "None of the above",
    "Both of the above",
  ]) {
    const [mistake] = gradedMistakes(
      [{ prompt: cells.prompt, options: [], correctAnswer: answer }],
      "bio",
      "Cells quiz",
      () => "wrong",
    );
    assert.deepEqual(readPractice(mistake), []);
  }
});

test("retains the standalone flashcard when its imported mistake is resolved", () => {
  const [mistake] = gradedMistakes(
    [
      {
        prompt: cells.prompt,
        options: ["Membrane", "Ribosome"],
        correctAnswer: "Nucleus",
      },
    ],
    "bio",
    "Cells quiz",
    () => "wrong",
  );
  const cards = mistakeCards([mistake], today, () => "card");
  const expected = [
    { kind: "question", text: cells.prompt },
    { kind: "answer", text: "The answer is: Nucleus" },
  ];
  assert.deepEqual(readPractice(mistake, cards), expected);
  assert.deepEqual(
    readPractice({ ...mistake, resolved: true }, cards),
    expected,
  );
});

test("omits incomplete OCR choices and skips answers that depend on missing choices", () => {
  const [item] = parseGradedTest(
    `1. ${cells.prompt}\nA. Membrane\nB. Both A and C\nC. Nucleus`,
  ).items;
  const [mistake] = gradedMistakes(
    [{ ...item, options: item.options.slice(0, 2), correctAnswer: "Membrane" }],
    "bio",
    "Cells quiz",
    () => "wrong",
  );
  const expected = [
    { kind: "question", text: cells.prompt },
    { kind: "answer", text: "The answer is: Membrane" },
  ];
  assert.deepEqual(readPractice(mistake), expected);
  assert.deepEqual(
    readPractice({ ...mistake, choiceLabels: ["a", "b"] }),
    expected,
  );
  assert.deepEqual(
    readPractice({ ...mistake, choiceLabels: undefined }),
    expected,
  );
  const unclear = { ...mistake, answer: "Both A and C" };
  assert.deepEqual(
    readPractice(
      unclear,
      mistakeCards([unclear], today, () => "card"),
    ),
    [],
  );
});

test("retains typed corrections and reads matching choice text without inferring labels", () => {
  const [item] = parseGradedTest(`1. ${cells.prompt}\nA. B\nB. Other`).items;
  const [mistake] = gradedMistakes(
    [{ ...item, correctAnswer: "b" }],
    "bio",
    "Cells quiz",
    () => "wrong",
  );
  assert.equal(mistake.answer, "b");
  assert.deepEqual(readPractice(mistake), [
    { kind: "question", text: `${cells.prompt} A: B. B: Other` },
    { kind: "answer", text: "The answer is: A: B" },
  ]);
});

test("skips imported answers when the labeled choice is blank or text is ambiguous", () => {
  const [item] = parseGradedTest(
    `1. ${cells.prompt}\nA. Nucleus\nB. X\nC. Ribosome`,
  ).items;
  const [mistake] = gradedMistakes(
    [{ ...item, correctAnswer: "B" }],
    "bio",
    "Cells quiz",
    () => "wrong",
  );
  assert.equal(mistake.answer, "B");
  for (const sample of [
    {
      ...mistake,
    },
    { ...mistake, answer: "" },
    { ...mistake, answer: "cO", options: ["CO", "Co"] },
  ]) {
    assert.deepEqual(readPractice(sample), []);
  }
});

test("leaves time for generic recall before closing when there are no topics or questions", () => {
  const plan = lazyPlan({ ...workspace, reviewPackets: [] }, today);
  const stages = handsFreeStages(plan, []);
  assert.match(stages[1].text, /one idea your teacher reviewed recently/);
  assert.deepEqual(stages[2], { kind: "think", duration: 8000 });
  assert.equal(stages[3].kind, "done");
});

function playback(stages) {
  const reads = [];
  const statuses = [];
  const controls = startHandsFree(
    stages,
    (text, finish) => {
      const read = { text, finish, canceled: false };
      reads.push(read);
      return () => {
        read.canceled = true;
      };
    },
    (status) => statuses.push(status),
  );
  return { controls, reads, latest: () => statuses.at(-1) };
}

const stages = [
  { kind: "question", text: "Question 1" },
  { kind: "think", duration: 8000 },
  { kind: "answer", text: "Answer 1" },
  { kind: "question", text: "Question 2" },
];

test("pauses the answer countdown and auto-advances when the remaining time elapses", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { controls, reads, latest } = playback(stages);
  reads[0].finish();
  assert.equal(latest().stage.kind, "think");
  t.mock.timers.tick(3000);
  controls.togglePause();
  assert.equal(latest().state, "paused");
  t.mock.timers.tick(10000);
  assert.equal(reads.length, 1);
  controls.togglePause();
  t.mock.timers.tick(4999);
  assert.equal(reads.length, 1);
  t.mock.timers.tick(1);
  assert.equal(reads[1].text, "Answer 1");
  reads[1].finish();
  assert.equal(reads[2].text, "Question 2");
  reads[2].finish();
  assert.equal(latest().state, "finished");
});

test("pause, skip and stop cancel speech and ignore stale callbacks", () => {
  const { controls, reads, latest } = playback(stages);
  controls.togglePause();
  assert.ok(reads[0].canceled);
  reads[0].finish();
  assert.equal(latest().state, "paused");
  controls.togglePause();
  assert.equal(reads[1].text, "Question 1");
  controls.skip();
  assert.ok(reads[1].canceled);
  assert.equal(reads[2].text, "Question 2");
  controls.stop();
  assert.ok(reads[2].canceled);
  reads[2].finish();
  assert.equal(reads.length, 3);
  assert.equal(latest().stage.text, "Question 2");
});

test("skip during thinking clears the countdown; speech errors stop playback", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { controls, reads, latest } = playback(stages);
  reads[0].finish();
  controls.skip();
  assert.equal(reads[1].text, "Question 2");
  t.mock.timers.tick(8000);
  assert.equal(reads.length, 2);
  reads[1].finish("Speech unavailable");
  assert.deepEqual(latest(), { state: "error", message: "Speech unavailable" });
  controls.skip();
  assert.equal(reads.length, 2);
});
