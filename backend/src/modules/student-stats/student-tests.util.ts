import {
  endsOnlyWhenFinished,
  hidesScore,
  isPastDeadline,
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
  const tests = papers.map((p) => {
    const questions = p.questionPaperQuestions;
    const total = questions.length;
    const answered = questions.filter((q) => !!q.userAnswer).length;
    const isCompleted =
      total > 0 &&
      (p.completedAt !== null || (!endsOnlyWhenFinished(p.type) && answered === total));
    return {
      id: p.id,
      name: p.name,
      type: p.type,
      totalQuestions: total || p.totalQuestions,
      answered,
      correct: hidesScore(p) ? null : questions.filter((q) => q.isCorrect === true).length,
      isCompleted,
      isInProgress: !isCompleted && answered > 0 && !isPastDeadline(testDeadline(p)),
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
  return {
    total: tests.length,
    completed: finished.length,
    questions: finished.reduce((sum, t) => sum + t.totalQuestions, 0),
    correct: finished.reduce((sum, t) => sum + (t.correct ?? 0), 0),
    lastTest: finished[0] ?? null,
    inProgress: tests.find((t) => t.isInProgress) ?? null,
  };
}
