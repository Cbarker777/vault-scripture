import type { ComprehensionQuestion } from "./types";

const PASS_THRESHOLD = 2; // out of a 3-question check

export function countCorrect(
  questions: ComprehensionQuestion[],
  answers: (number | null)[],
): number {
  return questions.filter((q, i) => answers[i] === q.correctIndex).length;
}

export function gradeComprehensionCheck(
  questions: ComprehensionQuestion[],
  answers: (number | null)[],
): boolean {
  return countCorrect(questions, answers) >= PASS_THRESHOLD;
}
