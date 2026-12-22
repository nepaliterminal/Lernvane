export type Rational = { num: bigint; den: bigint };

const abs = (v: bigint) => (v < 0n ? -v : v);

export function gcd(a: bigint, b: bigint): bigint {
  let x = abs(a);
  let y = abs(b);
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0n ? 1n : x;
}

export function simplify(num: bigint, den: bigint): Rational {
  if (den === 0n) throw new Error("Division by zero");
  const sign = den < 0n ? -1n : 1n;
  const n = num * sign;
  const d = abs(den);
  const g = gcd(n, d);
  return { num: n / g, den: d / g };
}

export function addR(a: Rational, b: Rational): Rational {
  return simplify(a.num * b.den + b.num * a.den, a.den * b.den);
}
export function subR(a: Rational, b: Rational): Rational {
  return simplify(a.num * b.den - b.num * a.den, a.den * b.den);
}
export function mulR(a: Rational, b: Rational): Rational {
  return simplify(a.num * b.num, a.den * b.den);
}
export function divR(a: Rational, b: Rational): Rational {
  if (b.num === 0n) throw new Error("Division by zero");
  return simplify(a.num * b.den, a.den * b.num);
}
export function equalR(a: Rational, b: Rational): boolean {
  const sa = simplify(a.num, a.den);
  const sb = simplify(b.num, b.den);
  return sa.num === sb.num && sa.den === sb.den;
}

/**
 * Normalize LaTeX fraction commands cleanly without gluing a leading whole
 * number onto the numerator (e.g. `4\frac{1}{2}` -> `4 1/2`, never `41/2`).
 */
export function normalizeMathText(raw: string): string {
  return raw
    .replace(
      /(\d)\s*\\(?:d|t)?frac\s*\{\s*(\d+)\s*\}\s*\{\s*(\d+)\s*\}/g,
      "$1 $2/$3",
    )
    .replace(/\\(?:d|t)?frac\s*\{\s*(-?\d+)\s*\}\s*\{\s*(\d+)\s*\}/g, "$1/$2")
    .replace(/\\times|×|\\cdot/g, "*")
    .replace(/\\div|÷/g, "÷")
    .replace(/\\approx/g, "≈")
    .replace(/−/g, "-")
    .replace(/[$`]/g, "");
}

export function parseRational(raw: string): Rational | null {
  const text = normalizeMathText(raw).trim().replace(/\s+/g, " ");
  // Mixed number: "1 1/2" or "-2 3/4"
  const mixed = text.match(/^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const sign = mixed[1] === "-" ? -1n : 1n;
    const whole = BigInt(mixed[2]);
    const n = BigInt(mixed[3]);
    const d = BigInt(mixed[4]);
    if (d === 0n) return null;
    return simplify(sign * (whole * d + n), d);
  }
  // Simple fraction: "3/4"
  const frac = text.match(/^(-?\d+)\s*\/\s*(\d+)$/);
  if (frac) {
    const d = BigInt(frac[2]);
    if (d === 0n) return null;
    return simplify(BigInt(frac[1]), d);
  }
  // Integer: "2"
  const intMatch = text.match(/^(-?\d+)$/);
  if (intMatch) return { num: BigInt(intMatch[1]), den: 1n };
  return null;
}

export function formatMixed(r: Rational): string {
  const s = simplify(r.num, r.den);
  if (s.den === 1n) return s.num.toString();
  const neg = s.num < 0n;
  const n = abs(s.num);
  if (n < s.den) return `${neg ? "-" : ""}${n}/${s.den}`;
  const whole = n / s.den;
  const rem = n % s.den;
  return `${neg ? "-" : ""}${whole} ${rem}/${s.den}`;
}

/**
 * Nearest benchmark in {0, 1/2, 1, 1 1/2, ...}.
 * Ties round up to the larger benchmark.
 */
export function nearestBenchmark(r: Rational): Rational {
  const s = simplify(r.num, r.den);
  const twice = s.num * 2n;
  const den = s.den;
  const q = twice / den;
  const rem = abs(twice % den);
  let halfSteps = q;
  if (twice >= 0n) {
    if (rem * 2n >= den) halfSteps = q + 1n;
  } else {
    if (rem * 2n > den) halfSteps = q - 1n;
  }
  return simplify(halfSteps, 2n);
}

const FOOD_OR_UNIT_NOUNS = [
  "yogurt",
  "oats",
  "oatmeal",
  "flour",
  "sugar",
  "milk",
  "butter",
  "water",
  "juice",
  "paint",
  "ribbon",
  "rope",
  "fabric",
  "pizza",
  "cake",
  "bread",
  "apple",
  "apples",
  "orange",
  "oranges",
  "blueberry",
  "blueberries",
  "strawberry",
  "strawberries",
  "cookie",
  "cookies",
  "muffin",
  "muffins",
];

function findDivisionByZero(text: string): boolean {
  return /(?:÷|\/|\\div)\s*0(?![.\d])/.test(text);
}

/**
 * Guard against false mixed-number captures like "denominator 36 15/36"
 * where a preceding prose number (often equal to the denominator or a question
 * number) sits right before a proper fraction.
 */
function isPlausibleMixed(raw: string, before: string): boolean {
  const m = raw.trim().match(/^-?(\d+)\s+(\d+)\/(\d+)$/);
  if (!m) return true;
  const whole = Number(m[1]);
  const num = Number(m[2]);
  const den = Number(m[3]);
  // If the "whole" equals the denominator (e.g. "36 15/36"), it is almost
  // certainly a preceding denominator label, not a mixed number.
  if (whole === den && den >= 6) return false;
  // If preceded directly by prose labels like "denominator", "question", "step", "#":
  if (/(?:denominator|numerator|step|question|problem|lcd|lcm|gcf|#)\s*$/i.test(before))
    return false;
  // Improper numerator inside a mixed number is invalid notation anyway.
  if (num >= den) return false;
  return true;
}

function checkFractionEquations(text: string): string[] {
  const errors: string[] = [];
  const normalized = normalizeMathText(text);
  const pattern =
    /(?<![\w/.])(-?\d+ \d+\/\d+|-?\d+\/\d+)\s*([+\-*÷])\s*(-?\d+ \d+\/\d+|-?\d+\/\d+)\s*=\s*(-?\d+ \d+\/\d+|-?\d+\/\d+|-?\d+)(?![/\d])/g;
  for (const match of normalized.matchAll(pattern)) {
    const [, leftRaw, op, rightRaw, resultRaw] = match;
    const before = normalized.slice(Math.max(0, (match.index ?? 0) - 24), match.index ?? 0);
    if (!isPlausibleMixed(leftRaw, before)) continue;
    const left = parseRational(leftRaw);
    const right = parseRational(rightRaw);
    const claimed = parseRational(resultRaw);
    if (!left || !right || !claimed) continue;
    try {
      const actual =
        op === "+"
          ? addR(left, right)
          : op === "-"
            ? subR(left, right)
            : op === "*"
              ? mulR(left, right)
              : divR(left, right);
      if (!equalR(actual, claimed)) {
        errors.push(
          `Incorrect calculation "${match[0].trim()}": expected ${formatMixed(actual)}`,
        );
      }
    } catch {
      errors.push(`Invalid division by zero in "${match[0].trim()}"`);
    }
  }
  return errors;
}

function checkBenchmarkClaims(text: string): string[] {
  const errors: string[] = [];
  const normalized = normalizeMathText(text);
  // Match either mixed number "4 1/2" or simple fraction "7/10", never glued "41/2".
  const pattern =
    /(?<![\w/.])(\d+ \d+\/\d+|\d+\/\d+)\s*(?:rounds?\s+to|≈|is\s+closest\s+to(?:\s+benchmark)?)\s*(\d+ \d+\/\d+|\d+\/\d+|\d+)(?![/\d])/gi;
  for (const match of normalized.matchAll(pattern)) {
    const [, fracRaw, claimedRaw] = match;
    const before = normalized.slice(Math.max(0, (match.index ?? 0) - 24), match.index ?? 0);
    if (!isPlausibleMixed(fracRaw, before)) continue;
    const frac = parseRational(fracRaw);
    const claimed = parseRational(claimedRaw);
    if (!frac || !claimed) continue;
    const expected = nearestBenchmark(frac);
    const isBenchmarkClaim =
      claimed.den === 1n || (claimed.den === 2n && claimed.num >= 0n);
    if (isBenchmarkClaim && !equalR(expected, claimed)) {
      errors.push(
        `Benchmark mismatch for ${fracRaw}: nearest benchmark is ${formatMixed(expected)}, not ${formatMixed(claimed)}`,
      );
    }
  }
  return errors;
}

function checkNounConsistency(question: string, answer: string, explanation: string): string[] {
  const qLower = question.toLowerCase();
  const aLower = (answer + " " + explanation).toLowerCase();
  const errors: string[] = [];
  const qNouns = FOOD_OR_UNIT_NOUNS.filter((w) => new RegExp(`\\b${w}\\b`).test(qLower));
  if (!qNouns.length) return errors;
  for (const noun of FOOD_OR_UNIT_NOUNS) {
    if (qNouns.includes(noun)) continue;
    if (new RegExp(`\\b${noun}\\b`).test(aLower)) {
      errors.push(
        `Word-problem noun mismatch: question uses "${qNouns[0]}" but solution mentions "${noun}"`,
      );
    }
  }
  return errors;
}

export type TeacherQuestion = {
  id: number;
  difficulty: string;
  question: string;
  answer: string;
  explanation: string;
};

export function verifyTeacherQuestion(item: TeacherQuestion): string[] {
  const errors: string[] = [];
  if (!item.question.trim()) errors.push(`Question ${item.id} is empty.`);
  if (!item.answer.trim()) errors.push(`Question ${item.id} is missing an answer.`);
  if (!item.explanation.trim())
    errors.push(`Question ${item.id} is missing an explanation.`);
  const combined = `${item.answer}\n${item.explanation}`;
  if (findDivisionByZero(combined)) {
    errors.push(`Question ${item.id} contains division by zero.`);
  }
  errors.push(...checkFractionEquations(combined).map((e) => `Q${item.id}: ${e}`));
  errors.push(...checkBenchmarkClaims(combined).map((e) => `Q${item.id}: ${e}`));
  errors.push(
    ...checkNounConsistency(item.question, item.answer, item.explanation).map(
      (e) => `Q${item.id}: ${e}`,
    ),
  );
  return errors;
}

export function verifyTeacherPractice(
  questions: TeacherQuestion[],
  expectedCount: number,
): string[] {
  const errors: string[] = [];
  if (questions.length !== expectedCount) {
    errors.push(
      `Expected exactly ${expectedCount} questions, received ${questions.length}.`,
    );
  }
  const seenIds = new Set<number>();
  for (const item of questions) {
    if (seenIds.has(item.id)) {
      errors.push(`Duplicate question ID: ${item.id}.`);
    }
    seenIds.add(item.id);
    errors.push(...verifyTeacherQuestion(item));
  }
  return errors;
}
