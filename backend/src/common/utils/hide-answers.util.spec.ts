import { hideOpenExamQuestions, hideOpenExamRows, withoutAnswer } from "./hide-answers.util";

const question = (id: string) => ({
  id,
  question: "Which one?",
  title: "Topic - The answer",
  tags: ["cvs", "__mcqTitle:Topic - The answer"],
  explanation: "Because",
  explanationBlocks: [{ id: "b" }],
  perAnswerExplanations: [{ id: "p" }],
  choices: [{ id: "c", text: "Yes", isCorrect: true }],
});
const openExam = { type: "exam", completedAt: null };
const doneExam = { type: "exam", completedAt: new Date() };
const practice = { type: "practice", completedAt: null };
const prisma = (uses: [string, string, object][]) =>
  ({
    questionPaper: {
      findMany: async () => uses.map(([, id, paper]) => ({ id, ...paper })),
    },
    questionPaperQuestion: {
      findMany: async () =>
        uses.map(([questionId, questionPaperId, questionPaper]) => ({ questionId, questionPaperId, questionPaper })),
    },
  }) as any;
const hides = (q: any) => !JSON.stringify(q).match(/answer|isCorrect|Because|"b"|"p"/i);

describe("withoutAnswer", () => {
  it("keeps the question and its choices, and drops all that gives the answer away", () => {
    expect(withoutAnswer(question("q"))).toEqual({
      id: "q",
      question: "Which one?",
      tags: ["cvs"],
      choices: [{ id: "c", text: "Yes" }],
    });
  });
});

describe("hideOpenExamQuestions", () => {
  const ask = async (uses: [string, string, object][], forPaperId?: string) =>
    hides((await hideOpenExamQuestions(prisma(uses), "u", [question("q")], forPaperId))[0]);

  it("hides a question of an open exam", async () => expect(await ask([["q", "e", openExam]])).toBe(true));
  it("shows it once the exam is finished", async () => expect(await ask([["q", "e", doneExam]])).toBe(false));
  it("shows a question that is in no test", async () => expect(await ask([])).toBe(false));
  it("shows it if the student also has it in a practice test", async () =>
    expect(await ask([["q", "e", openExam], ["q", "p", practice]])).toBe(false));
  it("hides it from the open exam itself even then", async () =>
    expect(await ask([["q", "e", openExam], ["q", "p", practice]], "e")).toBe(true));
});

describe("hideOpenExamRows", () => {
  it("hides only the rows of open exams", async () => {
    const rows = ["e", "p"].map((questionPaperId) => ({ questionPaperId, isCorrect: true, question: question("q") }));
    const [exam, tutor] = await hideOpenExamRows(prisma([["q", "e", openExam], ["q", "p", practice]]), rows);
    expect(exam.isCorrect).toBeNull();
    expect(hides(exam.question)).toBe(true);
    expect(tutor).toEqual(rows[1]);
  });
});
