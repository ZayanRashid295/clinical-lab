import type { PrismaClient } from "@prisma/client";
import { hidesScore } from "./test-rules.util";

type Prisma = Pick<PrismaClient, "questionPaper" | "questionPaperQuestion">;

/** The uploaded title is also kept as a tag. */
const TITLE_TAG = "__mcqTitle:";

/**
 * A question without anything that gives its answer away: the right choice, the
 * explanations, and the title, which often names the answer.
 */
export function withoutAnswer(question: any): any {
  if (!question) return question;
  const { explanation, explanationBlocks, perAnswerExplanations, title, ...rest } = question;
  if (Array.isArray(rest.choices)) {
    rest.choices = rest.choices.map(({ isCorrect, ...choice }: any) => choice);
  }
  if (Array.isArray(rest.tags)) {
    rest.tags = rest.tags.filter((tag: unknown) => !(typeof tag === "string" && tag.startsWith(TITLE_TAG)));
  }
  return rest;
}

/** Hides the answers and results in rows that belong to an exam that is still open. */
export async function hideOpenExamRows<T extends { questionPaperId: string }>(prisma: Prisma, rows: T[]): Promise<T[]> {
  const papers = await prisma.questionPaper.findMany({
    where: { id: { in: [...new Set(rows.map((row) => row.questionPaperId))] } },
    select: { id: true, type: true, completedAt: true },
  });
  const open = new Set(papers.filter(hidesScore).map((paper) => paper.id));
  return rows.map((row: any) =>
    open.has(row.questionPaperId) ? { ...row, isCorrect: null, question: withoutAnswer(row.question) } : row
  );
}

/**
 * Hides the answers of questions that are in one of the student's open exams.
 * A question the student also has in a practice or finished test stays complete,
 * unless it is asked for by the open exam itself (`forPaperId`).
 */
export async function hideOpenExamQuestions<T extends { id: string }>(
  prisma: Prisma,
  userId: string,
  questions: T[],
  forPaperId?: string
): Promise<T[]> {
  if (questions.length === 0) return questions;
  const uses = await prisma.questionPaperQuestion.findMany({
    where: { questionId: { in: questions.map((q) => q.id) }, questionPaper: { userId } },
    select: {
      questionId: true,
      questionPaperId: true,
      questionPaper: { select: { type: true, completedAt: true } },
    },
  });
  const hidden = new Set<string>();
  const seen = new Set<string>();
  const asked = new Set<string>();
  for (const { questionId, questionPaperId, questionPaper } of uses) {
    if (!hidesScore(questionPaper)) seen.add(questionId);
    else {
      hidden.add(questionId);
      if (questionPaperId === forPaperId) asked.add(questionId);
    }
  }
  return questions.map((q) => (asked.has(q.id) || (hidden.has(q.id) && !seen.has(q.id)) ? withoutAnswer(q) : q));
}
