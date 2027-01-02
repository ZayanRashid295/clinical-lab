import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { endsOnlyWhenFinished, hidesScore } from "../../common/utils/test-rules.util";
import { AssessmentsService } from "../assessments/assessments.service";
import { SearchAccess } from "./explanation-search.service";
import { AnswerRow, Area, AreaScore, breakdown, inArea, openMistakes, score, trend } from "./student-analysis.util";

/** Everything the tutor may know about one student. */
export interface Student extends SearchAccess {
  userId: string;
  /** Answers in finished tests: the same ones the Performance page counts. */
  rows: AnswerRow[];
  /** The questions of exams that are still open. */
  openExamStems: string[];
}

export interface PracticeLink {
  name: string;
  detail: string;
  href: string;
}

const PRACTICE_SIZE = 10;
/** Below this an area is worth practising; from here on it is a strength. */
const STRONG_FROM = 70;

@Injectable()
export class StudentAnalysisService {
  private readonly logger = new Logger(StudentAnalysisService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly assessments: AssessmentsService
  ) {}

  async load(userId: string): Promise<Student> {
    // Tests whose time ran out while the student was away count as finished.
    await this.assessments
      .finishOverdueTests(userId)
      .catch((e) => this.logger.error(`Overdue tests of ${userId} were not finished: ${e?.message}`));

    const area = { select: { id: true, name: true } };
    const papers = await this.prisma.questionPaper.findMany({
      where: { userId, isActive: true },
      select: {
        id: true,
        type: true,
        completedAt: true,
        questionPaperQuestions: {
          select: {
            questionId: true,
            userAnswer: true,
            isCorrect: true,
            updatedAt: true,
            question: {
              select: {
                category: area,
                additionalCategories: { select: { category: area } },
                system: area,
                topic: { select: { id: true, name: true, system: area } },
                subtopic: area,
              },
            },
          },
        },
      },
    });

    const rows: AnswerRow[] = [];
    const done = new Set<string>();
    const blocked = new Set<string>();
    for (const paper of papers) {
      const answers = paper.questionPaperQuestions;
      if (hidesScore(paper)) {
        answers.forEach((a) => blocked.add(a.questionId));
        continue;
      }
      const finished =
        paper.completedAt !== null || (!endsOnlyWhenFinished(paper.type) && answers.every((a) => !!a.userAnswer));
      const at = paper.completedAt ?? new Date(Math.max(0, ...answers.map((a) => a.updatedAt.getTime())));
      for (const { questionId, userAnswer, isCorrect, question } of answers) {
        if (finished || userAnswer) done.add(questionId);
        if (!finished || isCorrect === null) continue;
        rows.push({
          questionId,
          paperId: paper.id,
          correct: isCorrect,
          at,
          exams: [question.category, ...question.additionalCategories.map((c) => c.category)].filter((c) => !!c),
          system: question.topic?.system ?? question.system,
          topic: question.topic,
          subtopic: question.subtopic,
        });
      }
    }

    const openExamStems = blocked.size
      ? await this.prisma.question.findMany({
          where: { id: { in: [...blocked] } },
          select: { question: true },
        })
      : [];
    blocked.forEach((id) => done.delete(id));
    return { userId, rows, done, blocked, openExamStems: openExamStems.map((q) => q.question) };
  }

  /** Every exam, system, topic and subtopic a student can ask about. */
  async areas(): Promise<Area[]> {
    const query = { where: { isActive: true }, select: { id: true, name: true }, orderBy: { order: "asc" as const } };
    const [exams, systems, topics, subtopics] = await Promise.all([
      this.prisma.category.findMany(query),
      this.prisma.system.findMany(query),
      this.prisma.topic.findMany(query),
      this.prisma.subtopic.findMany(query),
    ]);
    return [
      ...exams.map((a): Area => ({ level: "exam", ...a })),
      ...systems.map((a): Area => ({ level: "system", ...a })),
      ...topics.map((a): Area => ({ level: "topic", ...a })),
      ...subtopics.map((a): Area => ({ level: "subtopic", ...a })),
    ];
  }

  /** Strong and weak areas: by topic, or by system while no topic has enough answers. */
  focus(rows: AnswerRow[]) {
    const topics = breakdown(rows, "topic").filter((a) => a.enough);
    const level: "topic" | "system" = topics.length > 0 ? "topic" : "system";
    const areas = topics.length > 0 ? topics : breakdown(rows, "system").filter((a) => a.enough);
    return {
      level,
      weak: areas.filter((a) => a.percent < STRONG_FROM).slice(0, 3),
      strong: areas.filter((a) => a.percent >= STRONG_FROM).reverse().slice(0, 3),
    };
  }

  /** What the page shows before the student asks anything. */
  async standing(userId: string) {
    const { rows } = await this.load(userId);
    const { level, weak, strong } = this.focus(rows);
    const practice = await Promise.all(weak.map((a) => this.practice(userId, { level, id: a.id, name: a.name })));
    return {
      overall: score(rows),
      tests: new Set(rows.map((r) => r.paperId)).size,
      trend: trend(rows),
      systems: breakdown(rows, "system"),
      weak: weak.map((a, i): AreaScore & { practice: PracticeLink | null } => ({ ...a, practice: practice[i] })),
      strong,
    };
  }

  /** A test on an area: new questions if there are enough, else the ones answered wrong. */
  async practice(userId: string, area: Area): Promise<PracticeLink | null> {
    const ids = await this.selection(area);
    if (!ids) return null;
    const counts = await this.assessments.getUserQuestionPoolStats(userId, ids);
    const pool =
      counts.unused >= 5 || (counts.unused > 0 && counts.incorrect === 0)
        ? "unused"
        : counts.incorrect > 0
        ? "incorrect"
        : counts.correct > 0
        ? "correct"
        : null;
    if (!pool) return null;
    const limit = Math.min(counts[pool], PRACTICE_SIZE);
    const params = new URLSearchParams();
    for (const [key, list] of Object.entries(ids)) params.set(key, list.join(","));
    params.set("pool", pool);
    params.set("limit", String(limit));
    params.set("mode", "tutor");
    params.set("from", "ai-tutor");
    const kind = { unused: "new", incorrect: "you got wrong before", correct: "you got right before" }[pool];
    const questions = limit === 1 ? "question" : "questions";
    return {
      name: area.name,
      detail: pool === "unused" ? `${limit} new ${questions}` : `${limit} ${questions} ${kind}`,
      href: `/question-generator/student?${params}`,
    };
  }

  private async selection(area: Area): Promise<Record<string, string[]> | null> {
    if (area.level === "system") return { systemIds: [area.id] };
    if (area.level === "topic") {
      const topic = await this.prisma.topic.findUnique({ where: { id: area.id } });
      return topic && { systemIds: [topic.systemId], topicIds: [topic.id] };
    }
    if (area.level === "subtopic") {
      const subtopic = await this.prisma.subtopic.findUnique({ where: { id: area.id }, include: { topic: true } });
      return (
        subtopic && {
          systemIds: [subtopic.topic.systemId],
          topicIds: [subtopic.topicId],
          subtopicIds: [subtopic.id],
        }
      );
    }
    return null;
  }

  /** Questions the student still gets wrong, with what they chose and what was right. */
  async mistakes(student: Student, area: Area | null, limit = 5) {
    const mistakes = openMistakes(inArea(student.rows, area)).filter((m) => student.done.has(m.latest.questionId));
    const shown = mistakes.slice(0, limit);
    const details = await this.prisma.questionPaperQuestion.findMany({
      where: { OR: shown.map(({ latest }) => ({ questionPaperId: latest.paperId, questionId: latest.questionId })) },
      select: {
        questionId: true,
        userAnswer: true,
        question: {
          select: { question: true, choices: { select: { text: true, isCorrect: true }, orderBy: { order: "asc" } } },
        },
      },
    });
    return {
      total: mistakes.length,
      items: shown.flatMap(({ latest, timesWrong }) => {
        const detail = details.find((d) => d.questionId === latest.questionId);
        if (!detail) return [];
        const { choices, question } = detail.question;
        const answer = detail.userAnswer;
        // Saved as the option's text on one page and as its letter on the other.
        const chosen =
          choices.find((c) => c.text === answer) ??
          (/^[A-Z]$/.test(answer ?? "") ? choices[answer!.charCodeAt(0) - 65] : undefined);
        return [
          {
            questionId: latest.questionId,
            system: latest.system?.name ?? null,
            topic: latest.topic?.name ?? null,
            timesWrong,
            question: question.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 600),
            chosen: answer ? chosen?.text ?? answer : "skipped",
            correct: choices.find((c) => c.isCorrect)?.text ?? null,
          },
        ];
      }),
    };
  }

  /** The study plan the Study Planner shows, with its next tasks. */
  async studyPlan(userId: string) {
    const plan = await this.prisma.studyPlan.findFirst({
      where: { userId },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    });
    if (!plan) return null;
    const tasks = await this.prisma.studyTask.findMany({
      where: { studyPlanId: plan.id },
      orderBy: { scheduledFor: "asc" },
      select: { title: true, scheduledFor: true, durationMinutes: true, status: true },
    });
    const open = tasks.filter((t) => t.status !== "COMPLETED" && t.status !== "SKIPPED");
    const day = (date: Date) => date.toISOString().slice(0, 10);
    return {
      name: plan.name,
      goal: plan.goal,
      endsOn: day(plan.endDate),
      tasks: tasks.length,
      completed: tasks.filter((t) => t.status === "COMPLETED").length,
      overdue: open.filter((t) => t.scheduledFor < new Date()).length,
      next: open.slice(0, 5).map((t) => ({ title: t.title, day: day(t.scheduledFor), minutes: t.durationMinutes })),
    };
  }

  /** Where the student can read a question again: the latest finished test it was in. */
  reviewLink({ rows }: Student, questionId: string): string | null {
    const last = rows.filter((r) => r.questionId === questionId).sort((a, b) => b.at.getTime() - a.at.getTime())[0];
    return last ? `/test-session/${last.paperId}?question=${questionId}` : null;
  }
}
