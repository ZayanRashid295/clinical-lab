import { mockExamSize } from "./mock-exam-size.util";

describe("mockExamSize", () => {
  const exam = { totalQuestions: 40, durationMinutes: 50 };
  it("keeps the exam as planned with enough questions", () => {
    expect(mockExamSize(exam, 40)).toEqual({ questions: 40, minutes: 50 });
    expect(mockExamSize(exam, 900)).toEqual({ questions: 40, minutes: 50 });
  });
  it("keeps the pace with fewer questions", () =>
    expect(mockExamSize(exam, 10)).toEqual({ questions: 10, minutes: 13 }));
  it("is empty without questions", () => expect(mockExamSize(exam, 0)).toEqual({ questions: 0, minutes: 0 }));
});
