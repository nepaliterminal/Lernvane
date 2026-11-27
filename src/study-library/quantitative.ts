import type { StudyUnit } from "./units";
import { makeStudyQuestion } from "./curriculum-question";

type Model = {
  title: string;
  context: string;
  input: string;
  output: string;
  rule: string;
  trap: string;
  why: string;
  calculate: (x: number) => number;
  mistaken: (x: number) => number;
  values: [number, number, number, number, number];
};

const format = (n: number) => String(Number(n.toFixed(4)));
const result = (m: Model, x: number) => format(m.calculate(x));
const premise = (m: Model, x: number) => m.input + " = " + x + ". ";

export function quantitativeUnit(
  grade: number,
  subject: StudyUnit["subject"],
  index: number,
  m: Model,
): StudyUnit {
  const id = "grade-" + grade + "-" + subject.toLowerCase() + "-" + (index + 1);
  const [a, b, c, d, e] = m.values;
  const explain = (x: number) =>
    m.rule +
    " With " +
    m.input +
    " = " +
    x +
    ", the result is " +
    result(m, x) +
    ". " +
    m.why;
  const numeric = (x: number, reverse: boolean, sequence: number) => {
    const correct = reverse ? x : m.calculate(x);
    const candidates = reverse
      ? [a, b, c, d, e]
      : [
          m.mistaken(x),
          m.calculate(a),
          m.calculate(b),
          m.calculate(d),
          correct + 1,
        ];
    const wrong = [
      ...new Set(
        candidates
          .filter((value) => !reverse || result(m, value) !== result(m, x))
          .map(format),
      ),
    ]
      .filter((value) => value !== format(correct))
      .slice(0, 2);
    return makeStudyQuestion(
      id,
      m.title,
      sequence,
      m.context +
        " " +
        (reverse
          ? "A record shows " +
            m.output +
            " = " +
            result(m, x) +
            ". Which listed value of " +
            m.input +
            " fits?"
          : premise(m, x) +
            "Find " +
            m.output +
            (Number.isInteger(m.calculate(x) * 10000)
              ? "."
              : " (rounded to four decimal places if needed).")),
      format(correct),
      wrong,
      explain(x),
    );
  };
  const questions = [
    makeStudyQuestion(
      id,
      m.title,
      0,
      m.context + " Which method connects the quantities?",
      m.rule,
      [m.trap, "Use the input value unchanged as the output."],
      m.why,
    ),
    numeric(b, false, 1),
    numeric(c, true, 2),
    makeStudyQuestion(
      id,
      m.title,
      3,
      m.context +
        " " +
        premise(m, d) +
        "A classmate reports " +
        format(m.mistaken(d)) +
        ". Which method reproduces that error?",
      m.trap,
      [
        m.rule,
        "Add another full copy of the correct result to the reported answer.",
      ],
      m.trap + " gives " + format(m.mistaken(d)) + ". " + explain(d),
    ),
  ];
  return {
    id,
    grade,
    subject,
    challenge: index === 0,
    title: m.title,
    lesson: m.context + " " + m.rule + " " + m.why,
    exampleTitle: "Work through the model",
    example: explain(a),
    questions,
    followUp: numeric(e, false, 4),
  };
}

export function model(
  title: string,
  context: string,
  input: string,
  output: string,
  rule: string,
  trap: string,
  why: string,
  calculate: Model["calculate"],
  mistaken: Model["mistaken"],
  values: Model["values"] = [2, 3, 4, 5, 6],
): Model {
  return {
    title,
    context,
    input,
    output,
    rule,
    trap,
    why,
    calculate,
    mistaken,
    values,
  };
}
