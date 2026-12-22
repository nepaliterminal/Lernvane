import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import remarkGfm from "remark-gfm";
import { visit, SKIP } from "unist-util-visit";
import {
  verifyTeacherPractice,
  verifyTeacherQuestion,
  type TeacherQuestion,
} from "./mathVerify.ts";

const markdown = unified().use(remarkParse).use(remarkGfm).use(remarkStringify);

export const teacherLimits = { pages: 40, characters: 60000 };

export function worksheetRequest(count: number, feedback?: string[]) {
  const base =
    `Write EXACTLY ${count} original practice questions matching the style of the sample (never copy the sample's question count). ` +
    `Return ONLY valid JSON: {"style":"brief style summary","questions":[{"id":1,"difficulty":"foundational|standard|challenging","question":"...","answer":"...","explanation":"..."}]}. ` +
    `IDs must run 1 to ${count} with exactly one answer and explanation per question. ` +
    `Escape backslashes inside JSON strings (e.g. "\\\\frac{1}{2}"). ` +
    `Use clean LaTeX ($...$ or $$...$$) for fractions/equations, never raw <br> tags or code fences inside answers. ` +
    `Put column arithmetic and spacing-sensitive work in fenced code blocks. ` +
    `Verify every fraction operation, mixed number, benchmark rounding (0, 1/2, 1), and unit/noun consistency.`;
  return feedback?.length
    ? `${base}\n\nPREVIOUS ATTEMPT FAILED VALIDATION — fix all of these issues:\n- ${feedback.slice(0, 6).join("\n- ")}`
    : base;
}

export function replacementRequest(
  invalid: TeacherQuestion[],
  feedback: string[],
) {
  return (
    `Replace ONLY these ${invalid.length} question(s) that failed verification, keeping their exact id(s): ${invalid.map((q) => q.id).join(", ")}.\n` +
    `Return ONLY valid JSON: {"questions":[{"id":${invalid[0]?.id ?? 1},"difficulty":"standard","question":"...","answer":"...","explanation":"..."}]}.\n` +
    `Escape backslashes inside JSON strings (e.g. "\\\\frac{1}{2}"). Use $...$ for math.\n` +
    `Issues to fix:\n- ${feedback.slice(0, 6).join("\n- ")}`
  );
}

export type TeacherWorksheet = {
  style: string;
  questions: TeacherQuestion[];
  markdown: string;
  paper: string;
  key: string;
};

/**
 * Repair common LLM JSON mistakes with LaTeX backslashes:
 * - Unescaped LaTeX commands like `\dfrac`, `\cdot`, `\end`, `\left` throw SyntaxError
 * - Unescaped `\frac`, `\times`, `\begin`, `\right` get mangled into \f, \t, \b, \r
 */
function repairJsonLatexEscapes(text: string): string {
  // First protect valid LaTeX commands that collide with JSON escapes (\f, \t, \b, \r)
  let repaired = text.replace(
    /(?<!\\)\\(frac|dfrac|tfrac|times|text|textbf|begin|beta|bar|right|rightarrow|rho)/g,
    "\\\\$1",
  );
  // Then double any remaining single backslash not followed by a valid JSON escape
  repaired = repaired.replace(
    /(?<!\\)\\(?!["\\/bfnrtu])/g,
    "\\\\",
  );
  return repaired;
}

function tryParseJson(candidate: string): unknown {
  try {
    return JSON.parse(candidate);
  } catch {
    return JSON.parse(repairJsonLatexEscapes(candidate));
  }
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1");
  try {
    return tryParseJson(stripped);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenced) {
      try {
        return tryParseJson(fenced[1]);
      } catch {
        /* continue */
      }
    }
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start)
      return tryParseJson(trimmed.slice(start, end + 1));
    throw new Error("Teacher Mode did not return valid JSON.");
  }
}

function restoreMangledLatex(text: string): string {
  return text
    .replace(/\f(rac\b)/g, "\\f$1")
    .replace(/\t(imes\b|ext\b|extbf\b|frac\b)/g, "\\t$1")
    .replace(/\b(egin\{)/g, "\\b$1")
    .replace(/\r(ight\b)/g, "\\r$1")
    .replace(/^```(?:markdown|md)?\s*([\s\S]*?)\s*```$/i, "$1")
    .trim();
}

export function formatTeacherWorksheet(
  style: string,
  questions: TeacherQuestion[],
): { markdown: string; paper: string; key: string } {
  const intro = style.trim() ? `${style.trim()}\n\n` : "";
  const paper =
    intro +
    questions
      .map(
        (q, i) =>
          `${i + 1}. **(${q.difficulty || "standard"})** ${q.question.trim()}`,
      )
      .join("\n\n");
  const key = questions
    .map(
      (q, i) =>
        `${i + 1}. **Answer:** ${q.answer.trim()}\n\n   ${q.explanation.trim()}`,
    )
    .join("\n\n");
  return { paper, key, markdown: `${paper}\n\nANSWER KEY\n\n${key}` };
}

export function parseTeacherWorksheet(
  output: string,
  expectedCount: number,
):
  | { worksheet: TeacherWorksheet }
  | {
      errors: string[];
      partial?: {
        style: string;
        valid: TeacherQuestion[];
        invalid: TeacherQuestion[];
      };
    } {
  let data: any;
  try {
    data = extractJsonObject(output);
  } catch {
    return { errors: ["Response was not valid structured JSON."] };
  }
  const rawQuestions = Array.isArray(data?.questions) ? data.questions : [];
  if (!rawQuestions.length) {
    return { errors: [`Expected ${expectedCount} questions, received none.`] };
  }
  const all: TeacherQuestion[] = rawQuestions.map((item: any, idx: number) => ({
    id: Number.isInteger(item?.id) ? item.id : idx + 1,
    difficulty:
      typeof item?.difficulty === "string" && item.difficulty.trim()
        ? item.difficulty.trim()
        : "standard",
    question:
      typeof item?.question === "string"
        ? restoreMangledLatex(item.question)
        : "",
    answer:
      typeof item?.answer === "string" ? restoreMangledLatex(item.answer) : "",
    explanation:
      typeof item?.explanation === "string"
        ? restoreMangledLatex(item.explanation)
        : "",
  }));
  const style = typeof data?.style === "string" ? data.style : "";
  // Enforce exact requested count if the model generated extra valid questions.
  const sliced = all.slice(0, expectedCount).map((q, i) => ({ ...q, id: i + 1 }));
  const valid: TeacherQuestion[] = [];
  const invalid: TeacherQuestion[] = [];
  const errors: string[] = [];
  for (const q of sliced) {
    const qErrors = verifyTeacherQuestion(q);
    if (qErrors.length) {
      invalid.push(q);
      errors.push(...qErrors);
    } else {
      valid.push(q);
    }
  }
  if (sliced.length !== expectedCount) {
    errors.unshift(
      `Expected exactly ${expectedCount} questions, received ${sliced.length}.`,
    );
  }
  if (errors.length) {
    return {
      errors,
      ...(sliced.length === expectedCount && invalid.length > 0 && valid.length > 0
        ? { partial: { style, valid, invalid } }
        : {}),
    };
  }
  const formatted = formatTeacherWorksheet(style, sliced);
  return { worksheet: { style, questions: sliced, ...formatted } };
}

// Share link destinations only. Footnote bodies may contain worked solutions.
function withDefinitions(section: string, other: string) {
  if (!section.includes("[") || !other.includes("]:")) return section;
  const tree = markdown.parse(other);
  const definitions: typeof tree.children = [];
  visit(tree, (node) => {
    if (node.type === "footnoteDefinition") return SKIP;
    if (node.type === "definition") {
      definitions.push(node);
      return SKIP;
    }
  });
  return definitions.length
    ? section +
        "\n\n" +
        markdown.stringify({ type: "root", children: definitions })
    : section;
}

export function splitWorksheet(text: string) {
  let tree = markdown.parse(text);
  const [wrapper] = tree.children;
  if (
    tree.children.length === 1 &&
    wrapper.type === "code" &&
    /^(?:md|markdown)$/i.test(wrapper.lang || "")
  ) {
    text = wrapper.value;
    tree = markdown.parse(text);
  }
  const candidates = Array.from(
    text.matchAll(
      /^[ \t]*(?:#{1,6}[ \t]+)?(?:\*\*)?answer key\b[ \t:*#]*\r?$/gim,
    ),
  );
  const code: [number, number][] = [];
  visit(tree, "code", ({ position }) => {
    if (
      position?.start.offset !== undefined &&
      position.end.offset !== undefined
    )
      code.push([position.start.offset, position.end.offset]);
  });
  const key = candidates.find(
    (match) =>
      !code.some(([start, end]) => match.index! >= start && match.index! < end),
  );
  if (!key) return { paper: text, key: "" };
  const paper = text.slice(0, key.index).trimEnd();
  const answers = text.slice(key.index + key[0].length).replace(/^\r?\n/, "");
  return {
    paper: withDefinitions(paper, answers),
    key: withDefinitions(answers, paper),
  };
}
