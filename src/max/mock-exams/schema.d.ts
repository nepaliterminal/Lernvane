import type { MockExam } from "./exam";
export const maxQuestions: number;
export function choiceIndex(index: unknown, options: string[]): index is number;
export function validItem(
  value: unknown,
): value is MockExam["questions"][number];
export function validExam(value: unknown): value is MockExam;
