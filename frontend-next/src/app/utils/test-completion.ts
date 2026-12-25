/**
 * A test is finished once the student ends it (skipped questions then count as
 * wrong), or once every question has an answer.
 */
export function isTestFinished(test: {
  completedAt?: string | null;
  questionCount: number;
  answeredCount: number;
}): boolean {
  if (test.questionCount <= 0) return false;
  return Boolean(test.completedAt) || test.answeredCount >= test.questionCount;
}
