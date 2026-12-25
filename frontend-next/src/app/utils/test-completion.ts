/**
 * A test is finished once the student ends it (skipped questions then count as
 * wrong), or once every question has an answer. A mock exam stays open until it
 * is ended or its time runs out, because answers can still be changed.
 */
export function isTestFinished(test: {
  type?: string;
  completedAt?: string | null;
  questionCount: number;
  answeredCount: number;
}): boolean {
  if (test.questionCount <= 0) return false;
  if (test.completedAt) return true;
  return test.type !== "mock" && test.answeredCount >= test.questionCount;
}

/** An open mock exam: its answers and results stay hidden until it is finished. */
export function isOpenMockExam(test: { type?: string; completedAt?: string | null }): boolean {
  return test.type === "mock" && !test.completedAt;
}

export function mockExamUrl(questionPaperId: string): string {
  return `/question-generator/student?questionPaperId=${encodeURIComponent(questionPaperId)}&from=mock-exam`;
}
