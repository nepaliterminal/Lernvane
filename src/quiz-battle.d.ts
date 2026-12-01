export type BattleQuestion = {
  prompt: string;
  options: string[];
  answer: number;
};
export type Racer = {
  racer: string;
  nickname: string;
  score: number;
  elapsedMs: number;
  you: boolean;
};
export const battleDurationMs: number;
export const maxBattleQuestions: number;
export function battleQuestions(questions: unknown): BattleQuestion[] | null;
export function battleScore(
  questions: BattleQuestion[],
  picks: unknown,
): number | null;
export function rankRacers(racers: Racer[]): (Racer & { rank: number })[];
