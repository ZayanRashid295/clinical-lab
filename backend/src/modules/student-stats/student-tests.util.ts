import {
  endsOnlyWhenFinished,
  hidesScore,
  testDeadline,
} from "../../common/utils/test-rules.util";

type Paper = {
  id: string;
  name: string;
  type: string;
  timeLimit: number | null;
  totalQuestions: number;
  completedAt: Date | null;
  updatedAt: Date;
  createdAt: Date;
  questionPaperQuestions: {
    userAnswer: string | null;
    isCorrect: boolean | null;
    updatedAt: Date;
  }[];
};

/** The student's tests as the dashboard shows them; the score covers finished tests only. */
export function summarizeTests(papers: Paper[]) {
  const now = Date.now();
  // A test without questions was never saved completely; it can't be taken.
  const tests = papers.filter((p) => p.questionPaperQuestions.length > 0).map((p) => {
    const questions = p.questionPaperQuestions;
    const total = questions.length;
    const answered = questions.filter((q) => !!q.userAnswer).length;
    const isCompleted =
      p.completedAt !== null || (!endsOnlyWhenFinished(p.type) && answered === total);
    const endsAt = isCompleted ? null : testDeadline(p);
    return {
      id: p.id,
      name: p.name,
      type: p.type,
      totalQuestions: total,
      answered,
      correct: hidesScore(p) ? null : questions.filter((q) => q.isCorrect === true).length,
      isCompleted,
      // A running clock counts as started, even before the first answer.
      isInProgress: !isCompleted && (endsAt ? endsAt.getTime() > now : answered > 0),
      endsAt,
      updatedAt: p.updatedAt,
      createdAt: p.createdAt,
      // Answering a question does not change the test's own date.
      lastUsed:
        p.completedAt?.getTime() ??
        Math.max(p.createdAt.getTime(), ...questions.map((q) => q.updatedAt.getTime())),
    };
  });
  tests.sort((a, b) => b.lastUsed - a.lastUsed);
  const finished = tests.filter((t) => t.isCompleted);
  const open = tests.filter((t) => t.isInProgress);
  // A test with a running clock can't wait: the one that ends first comes before all others.
  const running = open
    .filter((t) => t.endsAt)
    .sort((a, b) => a.endsAt!.getTime() - b.endsAt!.getTime());
  return {
    total: tests.length,
    completed: finished.length,
    questions: finished.reduce((sum, t) => sum + t.totalQuestions, 0),
    correct: finished.reduce((sum, t) => sum + (t.correct ?? 0), 0),
    lastTest: finished[0] ?? null,
    inProgress: running[0] ?? open[0] ?? null,
  };
}
