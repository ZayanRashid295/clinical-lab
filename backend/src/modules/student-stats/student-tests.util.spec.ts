import { summarizeTests } from "./student-tests.util";

const day = (n: number) => new Date(2026, 11, n, 12);

function paper(id: string, type: string, marks: (boolean | null)[], extra = {}) {
  return {
    id,
    name: id,
    type,
    timeLimit: null,
    totalQuestions: marks.length,
    completedAt: null,
    createdAt: day(1),
    updatedAt: day(1),
    questionPaperQuestions: marks.map((isCorrect) => ({
      userAnswer: isCorrect === null ? null : "A",
      isCorrect,
      updatedAt: day(1),
    })),
    ...extra,
  };
}

describe("summarizeTests", () => {
  it("counts skipped questions of finished tests as wrong", () => {
    const s = summarizeTests([
      paper("done", "practice", [true, null, null, null], { completedAt: day(5) }),
      paper("open", "practice", [true, null]),
    ]);
    expect([s.correct, s.questions, s.completed, s.total]).toEqual([1, 4, 1, 2]);
    expect(s.lastTest?.id).toBe("done");
    expect(s.inProgress?.id).toBe("open");
  });

  it("keeps the score of an open exam hidden", () => {
    const s = summarizeTests([paper("exam", "exam", [true, false]), paper("mock", "mock", [true, null])]);
    expect([s.correct, s.questions]).toEqual([0, 0]);
    expect(s.inProgress?.correct).toBeNull();
  });

  it("does not offer a test that was never started or ran out of time", () => {
    const s = summarizeTests([
      paper("new", "practice", [null, null], { createdAt: day(20) }),
      paper("late", "timed", [true, null], { timeLimit: 10, createdAt: new Date(2020, 1, 1) }),
    ]);
    expect(s.lastTest).toBeNull();
    expect(s.inProgress).toBeNull();
  });

  it("puts the test used last first", () => {
    const old = paper("old", "practice", [true, null]);
    old.questionPaperQuestions[0].updatedAt = day(25);
    const s = summarizeTests([paper("newer", "practice", [true, null], { createdAt: day(20) }), old]);
    expect(s.inProgress?.id).toBe("old");
  });

  it("puts a running clock first, also before the first answer", () => {
    const started = new Date(Date.now() - 5 * 60_000);
    const s = summarizeTests([
      paper("practice", "practice", [true, null], { createdAt: new Date() }),
      paper("later", "timed", [true, null], { timeLimit: 60, createdAt: started }),
      paper("mock", "mock", [null, null], { timeLimit: 25, createdAt: started }),
    ]);
    expect(s.inProgress?.id).toBe("mock");
    expect(s.inProgress?.endsAt?.getTime()).toBe(started.getTime() + 25 * 60_000);
  });

  it("leaves out tests whose questions were never saved", () => {
    const s = summarizeTests([paper("empty", "practice", [], { totalQuestions: 10 }), paper("new", "practice", [null])]);
    expect([s.total, s.completed]).toEqual([1, 0]);
  });
});
