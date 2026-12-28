import { buildSelectionWhere, loadQuestionStatuses, matchesPoolAndMark } from "./question-selection.util";

const TOPICS = [
  { id: "t1", systemId: "s1" },
  { id: "t2", systemId: "s1" },
  { id: "t3", systemId: "s2" },
];
const SUBTOPICS = [
  { id: "u1", topicId: "t1" },
  { id: "u3", topicId: "t3" },
];

const prisma = {
  topic: {
    findMany: async ({ where }: any) =>
      TOPICS.filter(
        (t) => where.id.in.includes(t.id) && (!where.systemId || where.systemId.in.includes(t.systemId)),
      ),
  },
  subtopic: {
    findMany: async ({ where }: any) => SUBTOPICS.filter((s) => where.id.in.includes(s.id)),
  },
} as any;

const wholeSystems = (...ids: string[]) => [
  { systemId: { in: ids } },
  { topic: { systemId: { in: ids } } },
];
const wholeTopics = (...ids: string[]) => [
  { topicId: { in: ids } },
  { subtopic: { topicId: { in: ids } } },
];

describe("buildSelectionWhere", () => {
  it("does not filter when nothing is chosen", async () => {
    expect(await buildSelectionWhere(prisma, {})).toEqual({});
  });

  it("keeps the whole of a system with no topic chosen next to one that has", async () => {
    expect(await buildSelectionWhere(prisma, { systemIds: ["s1", "s2"], topicIds: ["t1"] })).toEqual({
      OR: [...wholeSystems("s2"), ...wholeTopics("t1")],
    });
  });

  it("lets a subtopic narrow only its own topic", async () => {
    expect(
      await buildSelectionWhere(prisma, { systemIds: ["s1"], topicIds: ["t1", "t2"], subtopicIds: ["u1"] }),
    ).toEqual({ OR: [...wholeTopics("t2"), { subtopicId: { in: ["u1"] } }] });
  });

  it("ignores topics and subtopics outside the chosen systems", async () => {
    expect(
      await buildSelectionWhere(prisma, { systemIds: ["s1"], topicIds: ["t3"], subtopicIds: ["u3"] }),
    ).toEqual({ OR: wholeSystems("s1") });
  });

  it("matches nothing for unknown ids", async () => {
    expect(await buildSelectionWhere(prisma, { topicIds: ["gone"] })).toEqual({ OR: [] });
  });
});

describe("matchesPoolAndMark", () => {
  const status = { everCorrect: false, everIncorrect: false, everOmitted: true, isMarked: true, inOpenExam: false };

  it("sorts questions into pools", () => {
    expect(matchesPoolAndMark(undefined, "unused")).toBe(true);
    expect(matchesPoolAndMark(status, "unused")).toBe(false);
    expect(matchesPoolAndMark(status, "omitted")).toBe(true);
    expect(matchesPoolAndMark({ ...status, everCorrect: true }, "omitted")).toBe(false);
    expect(matchesPoolAndMark({ ...status, everIncorrect: true, everCorrect: true }, "incorrect")).toBe(false);
  });

  it("applies the marked filter with or without a pool", () => {
    expect(matchesPoolAndMark(undefined, undefined, true)).toBe(false);
    expect(matchesPoolAndMark(status, undefined, true)).toBe(true);
    expect(matchesPoolAndMark(undefined, "unused", true)).toBe(false);
  });
});

describe("questions of an exam", () => {
  const POOLS = ["unused", "incorrect", "correct", "omitted"] as const;
  const poolsOf = async (...answers: [isCorrect: boolean | null, paper?: object][]) => {
    const rows = answers.map(([isCorrect, paper]) => ({
      questionId: "q",
      userAnswer: isCorrect === null ? null : "A",
      isCorrect,
      markedForReview: false,
      questionPaper: {
        type: "exam",
        completedAt: null,
        isActive: true,
        timeLimit: null,
        createdAt: new Date(),
        ...paper,
      },
    }));
    const prisma = { questionPaperQuestion: { findMany: async () => rows } } as any;
    const status = (await loadQuestionStatuses(prisma, "me")).get("q");
    return POOLS.filter((pool) => matchesPoolAndMark(status, pool));
  };
  const finished = { completedAt: new Date() };

  it("are in no pool while the exam is open, whatever the answer", async () => {
    for (const isCorrect of [true, false, null]) {
      expect(await poolsOf([isCorrect])).toEqual([]);
      expect(await poolsOf([isCorrect, { type: "mock", timeLimit: 60 }])).toEqual([]);
    }
    expect(await poolsOf([null], [true, finished])).toEqual([]);
  });

  it("count once it is finished, deleted or out of time", async () => {
    expect(await poolsOf([true, finished])).toEqual(["correct"]);
    expect(await poolsOf([false, { isActive: false }])).toEqual(["incorrect"]);
    expect(
      await poolsOf([null, { type: "mock", timeLimit: 10, createdAt: new Date(2020, 1, 1) }]),
    ).toEqual(["omitted"]);
  });

  it("count straight away in tests with tutor mode", async () => {
    expect(await poolsOf([false, { type: "practice" }])).toEqual(["incorrect"]);
    expect(await poolsOf([true, { type: "timed", timeLimit: 60 }])).toEqual(["correct"]);
  });
});
