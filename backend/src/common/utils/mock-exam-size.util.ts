/**
 * What a student really gets when fewer questions match than the exam asks for:
 * all of them, with the time shortened so the pace stays the same.
 */
export function mockExamSize(
  exam: { totalQuestions: number; durationMinutes: number },
  available: number
): { questions: number; minutes: number } {
  if (available >= exam.totalQuestions) {
    return { questions: exam.totalQuestions, minutes: exam.durationMinutes };
  }
  return {
    questions: available,
    minutes: Math.ceil((exam.durationMinutes * available) / exam.totalQuestions),
  };
}
