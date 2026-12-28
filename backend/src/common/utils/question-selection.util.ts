import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import { isOpenExam } from "./test-rules.util";

export type QuestionPool = "unused" | "incorrect" | "correct" | "omitted";

export interface CurriculumSelection {
  systemIds?: string[];
  topicIds?: string[];
  subtopicIds?: string[];
}

/** In the category either as the main one or as an additional one. */
export const inCategory = (categoryId: string): Prisma.QuestionWhereInput => ({
  OR: [{ categoryId }, { additionalCategories: { some: { categoryId } } }],
});

/**
 * What a student's choice of systems, topics and subtopics means.
 *
 * Each level narrows only its own parent:
 * - a system with no topic chosen inside it counts as the whole system;
 * - a topic with no subtopic chosen inside it counts as the whole topic,
 *   including questions that have no subtopic;
 * - topics outside the chosen systems are ignored.
 */
export async function buildSelectionWhere(
  prisma: PrismaService,
  { systemIds = [], topicIds = [], subtopicIds = [] }: CurriculumSelection,
): Promise<Prisma.QuestionWhereInput> {
  if (systemIds.length === 0 && topicIds.length === 0 && subtopicIds.length === 0) {
    return {};
  }

  const subtopics = subtopicIds.length
    ? await prisma.subtopic.findMany({
        where: { id: { in: subtopicIds } },
        select: { id: true, topicId: true },
      })
    : [];
  const chosenTopicIds = [...new Set([...topicIds, ...subtopics.map((s) => s.topicId)])];
  const topics = chosenTopicIds.length
    ? await prisma.topic.findMany({
        where: {
          id: { in: chosenTopicIds },
          ...(systemIds.length > 0 ? { systemId: { in: systemIds } } : {}),
        },
        select: { id: true, systemId: true },
      })
    : [];

  const topicIdSet = new Set(topics.map((t) => t.id));
  const narrowedSystems = new Set(topics.map((t) => t.systemId));
  const narrowedTopics = new Set(subtopics.map((s) => s.topicId));

  const wholeSystems = systemIds.filter((id) => !narrowedSystems.has(id));
  const wholeTopics = [...topicIdSet].filter((id) => !narrowedTopics.has(id));
  const someSubtopics = subtopics.filter((s) => topicIdSet.has(s.topicId)).map((s) => s.id);

  // An empty OR matches nothing, which is right when every id given is unknown.
  const OR: Prisma.QuestionWhereInput[] = [];
  if (wholeSystems.length > 0) {
    OR.push({ systemId: { in: wholeSystems } }, { topic: { systemId: { in: wholeSystems } } });
  }
  if (wholeTopics.length > 0) {
    OR.push({ topicId: { in: wholeTopics } }, { subtopic: { topicId: { in: wholeTopics } } });
  }
  if (someSubtopics.length > 0) {
    OR.push({ subtopicId: { in: someSubtopics } });
  }
  return { OR };
}

export interface QuestionStatus {
  everCorrect: boolean;
  everIncorrect: boolean;
  everOmitted: boolean;
  /** From the most recent test the question appeared in. */
  isMarked: boolean;
  /** Part of an exam the student is still taking. */
  inOpenExam: boolean;
}

/** How this student has done on every question they have been given in any test. */
export async function loadQuestionStatuses(
  prisma: PrismaService,
  userId: string,
): Promise<Map<string, QuestionStatus>> {
  const answers = await prisma.questionPaperQuestion.findMany({
    where: { questionPaper: { userId } },
    select: {
      questionId: true,
      userAnswer: true,
      isCorrect: true,
      markedForReview: true,
      questionPaper: {
        select: { type: true, completedAt: true, isActive: true, timeLimit: true, createdAt: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const statuses = new Map<string, QuestionStatus>();
  for (const answer of answers) {
    const previous = statuses.get(answer.questionId);
    statuses.set(answer.questionId, {
      everCorrect: previous?.everCorrect || answer.isCorrect === true,
      everIncorrect: previous?.everIncorrect || answer.isCorrect === false,
      everOmitted: previous?.everOmitted || answer.userAnswer === null,
      isMarked: previous ? previous.isMarked : answer.markedForReview === true,
      inOpenExam: previous?.inOpenExam || isOpenExam(answer.questionPaper),
    });
  }
  return statuses;
}

/**
 * Whether a question is counted, and can be picked, for a pool. An unseen question has no status.
 *
 * Questions of an open exam are in no pool until it ends: the counts would show which
 * answers are right, and a tutor mode test made from them would show the explanations.
 */
export function matchesPoolAndMark(
  status: QuestionStatus | undefined,
  pool?: QuestionPool,
  marked?: boolean,
): boolean {
  if (status?.inOpenExam) return false;
  if (marked !== undefined && (status?.isMarked ?? false) !== marked) return false;
  switch (pool) {
    case "unused":
      return !status;
    case "correct":
      return !!status?.everCorrect;
    case "incorrect":
      return !!status && status.everIncorrect && !status.everCorrect;
    case "omitted":
      return !!status && status.everOmitted && !status.everCorrect && !status.everIncorrect;
    default:
      return true;
  }
}
