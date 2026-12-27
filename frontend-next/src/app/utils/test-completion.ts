/**
 * A test is finished once the student ends it (skipped questions then count as
 * wrong), or once every question has an answer. A test without tutor mode stays
 * open until it is ended or its time runs out, because answers can be changed.
 */
export function isTestFinished(test: {
  type?: string;
  completedAt?: string | null;
  questionCount: number;
  answeredCount: number;
}): boolean {
  if (test.questionCount <= 0) return false;
  if (test.completedAt) return true;
  return !hidesAnswers(test.type) && test.answeredCount >= test.questionCount;
}

/** Mock exams, and tests made with tutor mode off: nothing is revealed until the end. */
export function hidesAnswers(type?: string): boolean {
  return type === "mock" || type === "exam";
}

/** Why tutor mode can't be switched in this test, or null if it can. The server checks the same. */
export function tutorModeLockReason(test: {
  type?: string;
  timeLimit?: number | null;
  completedAt?: string | null;
  questionCount: number;
  answeredCount: number;
}): string | null {
  if (isTestFinished(test)) return "This test is finished";
  if (test.type === "mock") return "Mock exams keep their mode";
  if (test.type === "timed" || (test.type === "exam" && test.timeLimit)) return "Timed tests keep their mode";
  if (!hidesAnswers(test.type) && test.answeredCount > 0) return "You have already seen answers";
  return null;
}

type OpenTest = { type?: string; completedAt?: string | null };

/** Still open, so its answers and results must not be shown yet. */
export function isOpenHiddenTest(test: OpenTest): boolean {
  return hidesAnswers(test.type) && !test.completedAt;
}

/** Still open, and only the test page has the countdown or hides the answers. */
export function needsTestPage(test: OpenTest): boolean {
  return (hidesAnswers(test.type) || test.type === "timed") && !test.completedAt;
}

export function openTestUrl(questionPaperId: string, type?: string): string {
  const from = type === "mock" ? "mock-exam" : "previous-tests";
  return `/question-generator/student?questionPaperId=${encodeURIComponent(questionPaperId)}&from=${from}`;
}

/** Minutes for a test at 90 seconds per question, rounded up to a whole minute. */
export function timeLimitMinutes(questionCount: number): number {
  return Math.ceil(questionCount * 1.5);
}
