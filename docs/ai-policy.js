export const AI_LIMITS = {
  free: { quiz: 3, tutor: 10, writing: 0 },
  pro: { quiz: 10, tutor: 30, writing: 5 },
  max: { quiz: null, tutor: null, writing: null },
};

export function aiBucket(kind) {
  switch (kind) {
    case "quiz": return "quiz";
    case "tutor":
    case "tutor-hint":
    case "teach-it-back":
    case "curriculum-coach": return "tutor";
    case "guide":
    case "summary":
    case "essay":
    case "teacher-practice": return "writing";
    default: return null;
  }
}
