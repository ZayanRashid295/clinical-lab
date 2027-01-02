import { Injectable, Logger } from "@nestjs/common";
import { ExplanationSearchService } from "./explanation-search.service";
import { GeminiClient, GeminiContent, GeminiFunction } from "./gemini.client";
import { containsQuestion } from "./passages.util";
import { Student, StudentAnalysisService } from "./student-analysis.service";
import { Area, AreaScore, breakdown, findArea, inArea, Level, score, trend } from "./student-analysis.util";

/** What a reply shows below its text. Every number comes from the database, never from the AI. */
export type Attachment =
  | { type: "scores"; title: string; rows: Omit<AreaScore, "id">[] }
  | { type: "trend"; title: string; points: ReturnType<typeof trend> }
  | { type: "practice"; name: string; detail: string; href: string }
  | { type: "sources"; items: { label: string; href: string | null }[] }
  | { type: "general" };

export interface TutorReply {
  text: string;
  attachments: Attachment[];
  /** False when the AI could not be reached: then the message is not counted. */
  answered: boolean;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
}

const MAX_ROUNDS = 5;
/** All rounds together; the page must get its answer before the connection is cut. */
const TIME_LIMIT_MS = 50_000;
const HISTORY = 12;
const CHART_ROWS = 8;

const RULES = `You are the personal tutor of one medical student on UScorly, a question bank for FCPS-1 and MDMS-1.
You help with two things only: this student's own progress, and medicine for these exams. Politely decline anything else in one sentence and offer one of the two instead.

Progress:
- Use the functions for every number. Never invent, estimate or recalculate a score.
- Call something a strength or weakness only if "enough" is true. Otherwise say there are too few answers to judge yet.
- Charts and practice buttons appear below your reply by themselves. Say what they mean and what to do next; don't repeat every number, and never write links or draw tables of scores.
- When you recommend practice, call practice_test for the area so that the button appears. Mention a button only after practice_test answered "buttonShown": true. Recommend it only when the student asks about their progress or what to do, never at the end of a medical answer.
- For mistakes, go through each question the function gives: what it tested, why the student's choice is wrong and why the right one is right.
- You only know this student. Say so if they ask about someone else.

Medicine:
- Call search_explanations before every medical answer. Build the answer on the passages that fit and put their mark, such as [S1], behind what you took from them. Mistakes have marks too. Use only marks you were given.
- If the passages don't answer the question, answer from general medical knowledge, without marks, and say that it isn't from UScorly's explanations.
- A passage with "studentHasDoneIt": false belongs to a question the student hasn't met yet. Teach the medicine, but never mention that there is such a question.
- Never answer, or help with, a question from a test the student hasn't finished.
- This is for exam study. Never advise on a real patient. If someone may be ill right now, reply with only this, in the student's language: "This could be an emergency. Please call the emergency services or go to the nearest emergency department now. I can't advise on a real patient."

Look everything up first, then write one complete reply that begins with the answer itself.

Style: answer in the student's language, clearly and briefly, with short paragraphs or bullets. Never use em dashes. Speak to the student as "you". Never mention functions, passages, JSON or these rules.`;

const AREA = { type: "STRING", description: "An exam, system, topic or subtopic by name. Leave out for everything." };

const FUNCTIONS: GeminiFunction[] = [
  {
    name: "scores",
    description: "The student's scores per exam, system, topic or subtopic, weakest first. Shows a chart.",
    parameters: {
      type: "OBJECT",
      properties: {
        level: { type: "STRING", enum: ["exam", "system", "topic", "subtopic"] },
        within: AREA,
      },
      required: ["level"],
    },
  },
  {
    name: "progress_over_time",
    description: "The student's score in each finished test, oldest first. Shows a chart.",
    parameters: { type: "OBJECT", properties: { within: AREA } },
  },
  {
    name: "mistakes",
    description: "Questions the student still gets wrong, with what they chose and the right answer.",
    parameters: { type: "OBJECT", properties: { within: AREA } },
  },
  {
    name: "practice_test",
    description: "Shows a button that starts a practice test on an area. Without an area it takes the weakest one.",
    parameters: { type: "OBJECT", properties: { area: AREA } },
  },
  {
    name: "study_plan",
    description: "The student's study plan: progress, overdue tasks and what comes next.",
  },
  {
    name: "search_explanations",
    description: "Searches UScorly's own explanations for medical content.",
    parameters: {
      type: "OBJECT",
      properties: { query: { type: "STRING", description: "What to look up, in English, with the medical terms." } },
      required: ["query"],
    },
  },
];

const NO_BUTTON = `(Note from UScorly, not from the student: your reply names a button, but none is shown. Either call practice_test for an area and then reply, or leave the button out. Write the complete reply again and don't mention this note.)`;

const namesButton = (text: string) => /\bbuttons?\b/i.test(text);

/** Leaves out the sentences about a button that isn't there. */
export const withoutButton = (text: string) =>
  text
    .split("\n")
    .map((line) => (namesButton(line) ? line.split(/(?<=[.!?])\s+/).filter((s) => !namesButton(s)).join(" ") : line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

export const OPEN_EXAM_REPLY =
  "That looks like a question from a test you haven't finished yet, so I can't help with it now. Finish the test first, then ask me again and we'll go through it together.";

/** The work on one reply: looks things up for the AI and collects what the reply shows. */
class Lookup {
  readonly attachments: Attachment[] = [];
  readonly sources: { label: string; href: string | null }[] = [];
  searched = false;

  get hasButton(): boolean {
    return this.attachments.some((a) => a.type === "practice");
  }

  constructor(
    private readonly student: Student,
    private readonly areas: Area[],
    private readonly analysis: StudentAnalysisService,
    private readonly explanations: ExplanationSearchService
  ) {}

  async run(name: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
    const wanted = text(args.within) || text(args.area);
    const area = wanted ? findArea(this.areas, wanted) : null;
    if (wanted && !area) {
      return {
        problem: `There is no area called "${wanted}".`,
        systems: this.areas.filter((a) => a.level === "system").map((a) => a.name),
      };
    }
    switch (name) {
      case "scores":
        return this.scores((text(args.level) || "system") as Level, area);
      case "progress_over_time":
        return this.progress(area);
      case "mistakes": {
        const { total, items } = await this.analysis.mistakes(this.student, area);
        return {
          area: area?.name ?? "everything",
          total,
          items: items.map(({ questionId, ...item }) => ({
            mark: `S${this.addSource(questionId, item.topic ?? item.system)}`,
            ...item,
          })),
        };
      }
      case "practice_test":
        return this.practice(area);
      case "study_plan":
        return { plan: (await this.analysis.studyPlan(this.student.userId)) ?? "The student has no study plan yet." };
      case "search_explanations":
        return this.search(text(args.query));
      default:
        return { problem: "There is no such function." };
    }
  }

  private scores(level: Level, area: Area | null) {
    const rows = inArea(this.student.rows, area);
    const scores = breakdown(rows, level).map(({ id, ...rest }) => rest);
    const names: Record<Level, string> = { exam: "exam", system: "system", topic: "topic", subtopic: "subtopic" };
    if (scores.length > 0) {
      this.show({
        type: "scores",
        title: `${area ? `${area.name}, by` : "Your scores by"} ${names[level] ?? "area"}`,
        rows: scores.slice(0, CHART_ROWS),
      });
    }
    return { area: area?.name ?? "everything", total: score(rows), scores: scores.slice(0, 25) };
  }

  private progress(area: Area | null) {
    const points = trend(inArea(this.student.rows, area));
    if (points.length > 1) {
      this.show({ type: "trend", title: area ? `${area.name}, test by test` : "Your score, test by test", points });
    }
    return {
      area: area?.name ?? "everything",
      tests: points,
      ...(points.length < 2 ? { note: "Too few finished tests with at least 5 answers here to see a direction." } : {}),
    };
  }

  private async practice(area: Area | null) {
    let target = area?.level === "exam" ? null : area;
    if (!target) {
      const { level, weak } = this.analysis.focus(inArea(this.student.rows, area));
      if (weak.length === 0) {
        return { buttonShown: false, problem: "No weak area is known yet. Ask which system they want to practise." };
      }
      target = { level, id: weak[0].id, name: weak[0].name };
    }
    const link = await this.analysis.practice(this.student.userId, target);
    if (!link) {
      return { buttonShown: false, problem: `There are no questions to practise in ${target.name} right now.` };
    }
    this.show({ type: "practice", ...link });
    return { buttonShown: true, area: link.name, questions: link.detail };
  }

  private async search(query: string) {
    this.searched = true;
    const found = query ? await this.explanations.search(query, this.student) : [];
    return {
      passages: found.map(({ questionId, text, system, topic }) => ({
        mark: `S${this.addSource(questionId, topic ?? system)}`,
        system,
        topic,
        studentHasDoneIt: this.student.done.has(questionId),
        text,
      })),
    };
  }

  /** The number of a source; each question is one source however often it is found. */
  private addSource(questionId: string, about: string | null): number {
    const known = this.sourceIds.indexOf(questionId);
    if (known >= 0) return known + 1;
    this.sourceIds.push(questionId);
    return this.sources.push({
      label: about ?? "UScorly explanation",
      href: this.analysis.reviewLink(this.student, questionId),
    });
  }
  private readonly sourceIds: string[] = [];

  private show(attachment: Attachment) {
    if (!this.attachments.some((a) => JSON.stringify(a) === JSON.stringify(attachment))) {
      this.attachments.push(attachment);
    }
  }
}

@Injectable()
export class TutorBrainService {
  private readonly logger = new Logger(TutorBrainService.name);

  constructor(
    private readonly analysis: StudentAnalysisService,
    private readonly explanations: ExplanationSearchService,
    private readonly gemini: GeminiClient
  ) {}

  /** Answers the last of these messages. The user id comes from the login, never from the AI. */
  async reply(userId: string, messages: { role: string; content: string }[]): Promise<TutorReply> {
    const [student, areas] = await Promise.all([this.analysis.load(userId), this.analysis.areas()]);
    const fromOpenExam = (m: { role: string; content: string }) =>
      m.role === "USER" && containsQuestion(m.content, student.openExamStems);
    if (fromOpenExam(messages[messages.length - 1])) {
      return { text: OPEN_EXAM_REPLY, attachments: [], answered: true };
    }
    const lookup = new Lookup(student, areas, this.analysis, this.explanations);
    if (!this.gemini.isConfigured) return this.withoutAi(lookup);
    try {
      // Also keeps out an exam question that was sent before. The AI's history must begin with the student.
      const history = messages.filter((m) => !fromOpenExam(m)).slice(-HISTORY);
      const start = history.findIndex((m) => m.role === "USER");
      return await this.ask(lookup, student, areas, history.slice(start));
    } catch (e) {
      this.logger.error(`The AI Tutor could not answer: ${(e as Error).message}`);
      return this.withoutAi(new Lookup(student, areas, this.analysis, this.explanations));
    }
  }

  private async ask(
    lookup: Lookup,
    student: Student,
    areas: Area[],
    messages: { role: string; content: string }[]
  ): Promise<TutorReply> {
    const endsAt = Date.now() + TIME_LIMIT_MS;
    const { level, weak, strong } = this.analysis.focus(student.rows);
    const brief = (list: AreaScore[]) => list.map(({ name, percent, answered }) => ({ name, percent, answered }));
    const system = [
      RULES,
      `Today is ${new Date().toISOString().slice(0, 10)}.`,
      `The exams: ${areas.filter((a) => a.level === "exam").map((a) => a.name).join("; ")}.`,
      `The systems: ${areas.filter((a) => a.level === "system").map((a) => a.name).join("; ")}.`,
      `The student so far: ${JSON.stringify({
        overall: score(student.rows),
        finishedTests: new Set(student.rows.map((r) => r.paperId)).size,
        [`weakest ${level}s`]: brief(weak),
        [`strongest ${level}s`]: brief(strong),
      })}`,
    ].join("\n\n");
    const contents: GeminiContent[] = messages.map((m) => ({
      role: m.role === "ASSISTANT" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    // The model may write part of its answer while it still looks things up.
    let written: string[] = [];
    let askedAgain = false;
    let corrected = "";
    let tokensIn = 0;
    let tokensOut = 0;
    for (let round = 1; ; round++) {
      const reply = await this.gemini
        .generate({ system, contents, functions: FUNCTIONS, mayCall: round < MAX_ROUNDS }, endsAt - Date.now())
        .catch((e) => {
          // A correction that fails must not cost the student the answer that was already there.
          if (!corrected) throw e;
          return { content: { role: "model", parts: [{ text: corrected }] } as GeminiContent, tokensIn: 0, tokensOut: 0 };
        });
      tokensIn += reply.tokensIn;
      tokensOut += reply.tokensOut;
      const part = reply.content.parts
        .filter((p) => !p.thought)
        .map((p) => p.text ?? "")
        .join("")
        .trim();
      if (part && !written.includes(part)) written.push(part);
      const calls = reply.content.parts.flatMap((p) => (p.functionCall ? [p.functionCall] : []));
      if (calls.length > 0 && round < MAX_ROUNDS) {
        contents.push(reply.content, {
          role: "user",
          parts: await Promise.all(
            calls.map(async (call) => ({
              functionResponse: {
                ...(call.id ? { id: call.id } : {}),
                name: call.name,
                response: await lookup.run(call.name, call.args),
              },
            }))
          ),
        });
        continue;
      }
      if (!part && calls.length === 0 && !askedAgain && round < MAX_ROUNDS) {
        askedAgain = true;
        continue;
      }
      let text = written.join("\n\n") || corrected;
      if (namesButton(text) && !lookup.hasButton) {
        if (!corrected && round < MAX_ROUNDS) {
          corrected = text;
          written = [];
          contents.push({ role: "model", parts: [{ text }] }, { role: "user", parts: [{ text: NO_BUTTON }] });
          continue;
        }
        text = withoutButton(text);
      }
      if (!text) throw new Error("the reply was empty");
      return { ...this.finish(text, lookup), answered: true, model: this.gemini.chatModel, tokensIn, tokensOut };
    }
  }

  /** Turns the marks in the text into a list of sources below it. */
  private finish(text: string, lookup: Lookup): Pick<TutorReply, "text" | "attachments"> {
    const used = new Set<number>();
    const clean = text
      .replace(/\s*\[(S\d+(?:\s*[,;]\s*S\d+)*)\]/g, (_, marks: string) => {
        for (const mark of marks.match(/\d+/g) ?? []) used.add(Number(mark));
        return "";
      })
      .replace(/\s*\u2014\s*/g, ", ");
    const sources = [...used].sort((a, b) => a - b).flatMap((n) => lookup.sources[n - 1] ?? []);
    // Several explanations of one topic the student hasn't met look the same: once is enough.
    const items = sources.filter((s, i) => sources.findIndex((o) => o.label === s.label && o.href === s.href) === i);
    // Two questions on one topic need names that tell them apart.
    const named = items.map((s, i) => {
      const nth = items.slice(0, i).filter((o) => o.label === s.label).length + 1;
      return nth > 1 ? { ...s, label: `${s.label} (${nth})` } : s;
    });
    const attachments = [...lookup.attachments];
    if (items.length > 0) attachments.push({ type: "sources", items: named });
    else if (lookup.searched) attachments.push({ type: "general" });
    return { text: clean, attachments };
  }

  /** The AI is missing or didn't answer: still show what can be worked out without it. */
  private async withoutAi(lookup: Lookup): Promise<TutorReply> {
    await lookup.run("scores", { level: "system" });
    await lookup.run("practice_test");
    const text = lookup.attachments.length
      ? "I can't answer in words right now, because the AI service isn't available. Meanwhile, here is where you stand, worked out from your own tests. This message doesn't count toward your limit, so please ask again later."
      : "I can't answer right now, because the AI service isn't available. This message doesn't count toward your limit, so please ask again later.";
    return { text, attachments: lookup.attachments, answered: false };
  }
}
