/**
 * How a test behaves depends on its type:
 * - "timed": explanations after each answer, with a time limit.
 * - "exam": nothing is revealed until the test is finished; the time limit is optional.
 * - "mock": like "exam", started from the Mock Exams page.
 * Any other type is an ordinary practice test, and its time limit is only informative.
 */
export const TIMED_TEST_TYPES = ["timed", "exam", "mock"];

/** These keep their answers open to change, so answering everything does not finish them. */
export function endsOnlyWhenFinished(type: string): boolean {
  return type === "exam" || type === "mock";
}

/**
 * Whether tutor mode can be switched on ("practice") or off ("exam") in a test
 * that already exists. A test with a clock keeps its rules, and tutor mode can't
 * be switched off once an answer was given, because its explanation was shown.
 */
export function canSwitchTutorMode(
  paper: { type: string; timeLimit: number | null; completedAt: Date | null },
  toType: string | undefined,
  answeredCount: number
): boolean {
  if (paper.completedAt) return false;
  if (paper.type === "exam") return toType === "practice" && !paper.timeLimit;
  return !TIMED_TEST_TYPES.includes(paper.type) && toType === "exam" && answeredCount === 0;
}

/** Answers sent just before time ran out may arrive a little late. */
const LATE_ANSWER_GRACE_MS = 60_000;

/** When the test's time runs out; null if it has no clock. */
export function testDeadline(paper: {
  type: string;
  timeLimit: number | null;
  createdAt: Date;
}): Date | null {
  if (!TIMED_TEST_TYPES.includes(paper.type) || !paper.timeLimit) return null;
  return new Date(paper.createdAt.getTime() + paper.timeLimit * 60_000);
}

export function isPastDeadline(deadline: Date | null): boolean {
  return !!deadline && Date.now() > deadline.getTime() + LATE_ANSWER_GRACE_MS;
}

/** An open exam must not give away how many answers are right so far. */
export function hidesScore(paper: { type: string; completedAt: Date | null }): boolean {
  return endsOnlyWhenFinished(paper.type) && !paper.completedAt;
}

/** An exam the student can still answer: not finished, not deleted, and with time left. */
export function isOpenExam(paper: {
  type: string;
  completedAt: Date | null;
  isActive: boolean;
  timeLimit: number | null;
  createdAt: Date;
}): boolean {
  return paper.isActive && hidesScore(paper) && !isPastDeadline(testDeadline(paper));
}
