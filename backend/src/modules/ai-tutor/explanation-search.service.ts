import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../common/prisma/prisma.service";
import { GeminiClient } from "./gemini.client";
import { knowledgeOnly, passagesOf, searchText, searchWords } from "./passages.util";

interface IndexedPassage {
  questionId: string;
  aboutAnswer: boolean;
  text: string;
  system: string | null;
  topic: string | null;
  /** How often each word occurs, for the word search. */
  words: Map<string, number>;
  length: number;
  vector: Float32Array | null;
}

export interface FoundPassage {
  questionId: string;
  text: string;
  system: string | null;
  topic: string | null;
}

/** Which questions the student may see explained in full, and which are off limits. */
export interface SearchAccess {
  done: Set<string>;
  blocked: Set<string>;
}

const EMBED_BATCH = 50;

/**
 * Finds the explanations that fit a question (RAG): by meaning when the AI is set up,
 * and always by words, which is better at drug names. The index is a copy of the
 * explanations in its own table and follows the questions by itself.
 */
@Injectable()
export class ExplanationSearchService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExplanationSearchService.name);
  private passages: IndexedPassage[] = [];
  /** In how many passages each word occurs. */
  private wordCounts = new Map<string, number>();
  private averageLength = 1;
  private signature = "";
  private running: Promise<void> | null = null;
  private timers: NodeJS.Timeout[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiClient,
    private readonly config: ConfigService
  ) {}

  onModuleInit() {
    const minutes = Number(this.config.get("AI_TUTOR_INDEX_MINUTES")) || 10;
    this.timers = [
      setTimeout(() => void this.refresh(), 5_000),
      setInterval(() => void this.refresh(), minutes * 60_000),
    ];
    this.timers.forEach((timer) => timer.unref());
  }

  onModuleDestroy() {
    this.timers.forEach((timer) => clearTimeout(timer));
  }

  /** Brings the index up to date; does nothing when no question changed. */
  refresh(): Promise<void> {
    this.running ??= this.sync()
      .catch((e) => this.logger.error(`The explanation index was not updated: ${e?.message}`))
      .finally(() => (this.running = null));
    return this.running;
  }

  private async sync() {
    const [state] = await this.prisma.$queryRaw<Record<string, unknown>[]>`
      SELECT (SELECT CONCAT_WS('/', COUNT(*), MAX(updatedAt), SUM(isActive)) FROM questions) AS questions,
             (SELECT CONCAT_WS('/', COUNT(*), MAX(updatedAt)) FROM explanation_blocks) AS blocks,
             (SELECT CONCAT_WS('/', COUNT(*), MAX(updatedAt)) FROM question_choices) AS choices,
             (SELECT CONCAT_WS('/', COUNT(*), MAX(updatedAt)) FROM topics) AS topics,
             (SELECT CONCAT_WS('/', COUNT(*), MAX(updatedAt)) FROM systems) AS systems`;
    const signature = JSON.stringify(state);
    if (signature !== this.signature) {
      await this.updatePassages();
      await this.load();
      this.signature = signature;
    }
    if (this.gemini.isConfigured) await this.embedNew();
  }

  private async updatePassages() {
    const where = { isActive: true, isDemo: false };
    const ids = (await this.prisma.question.findMany({ where, select: { id: true } })).map((q) => q.id);
    await this.prisma.aiTutorPassage.deleteMany({ where: { questionId: { notIn: ids } } });

    let changed = 0;
    for (let i = 0; i < ids.length; i += 100) {
      const batch = ids.slice(i, i + 100);
      const block = { select: { data: true }, orderBy: { order: "asc" as const } };
      const [questions, existing] = await Promise.all([
        this.prisma.question.findMany({
          where: { id: { in: batch } },
          select: {
            id: true,
            explanation: true,
            system: { select: { name: true } },
            topic: { select: { name: true, system: { select: { name: true } } } },
            choices: { select: { text: true, order: true } },
            explanationBlocks: block,
            perAnswerExplanations: {
              select: { choiceLabel: true, blocks: block },
              orderBy: { choiceLabel: "asc" },
            },
          },
        }),
        this.prisma.aiTutorPassage.findMany({
          where: { questionId: { in: batch } },
          select: { id: true, questionId: true, position: true, hash: true },
        }),
      ]);
      for (const q of questions) {
        const wanted = passagesOf({
          explanation: q.explanation,
          system: q.topic?.system.name ?? q.system?.name ?? null,
          topic: q.topic?.name ?? null,
          choices: q.choices,
          blocks: q.explanationBlocks,
          perAnswer: q.perAnswerExplanations,
        });
        const current = new Map(existing.filter((p) => p.questionId === q.id).map((p) => [p.position, p]));
        const fresh = wanted.filter((p) => current.get(p.position)?.hash !== p.hash);
        const stale = [...current.values()].filter((p) => wanted[p.position]?.hash !== p.hash);
        if (fresh.length === 0 && stale.length === 0) continue;
        changed++;
        await this.prisma.$transaction([
          this.prisma.aiTutorPassage.deleteMany({ where: { id: { in: stale.map((p) => p.id) } } }),
          this.prisma.aiTutorPassage.createMany({ data: fresh.map((p) => ({ ...p, questionId: q.id })) }),
        ]);
      }
    }
    if (changed > 0) this.logger.log(`Explanations of ${changed} question(s) were indexed for the AI Tutor`);
  }

  /** Makes the meaning vectors that are missing, a batch at a time. */
  private async embedNew() {
    const model = this.gemini.embeddingModel;
    const missing = { OR: [{ embedding: null }, { embeddingModel: { not: model } }] };
    let made = 0;
    for (;;) {
      const batch = await this.prisma.aiTutorPassage.findMany({
        where: missing,
        select: { id: true, questionId: true, text: true },
        take: EMBED_BATCH,
      });
      if (batch.length === 0) break;
      const about = new Map(this.passages.map((p) => [p.questionId, p]));
      try {
        const vectors = await this.gemini.embed(
          batch.map((p) => searchText(about.get(p.questionId) ?? { system: null, topic: null }, p.text)),
          "document"
        );
        await this.prisma.$transaction(
          batch.map((p, i) =>
            this.prisma.aiTutorPassage.updateMany({
              where: { id: p.id },
              data: {
                embedding: Buffer.from(vectors[i].buffer, vectors[i].byteOffset, vectors[i].byteLength),
                embeddingModel: model,
              },
            })
          )
        );
        made += batch.length;
      } catch (e) {
        // The word search still works; the rest is tried again at the next refresh.
        this.logger.warn(`Search by meaning is incomplete: ${(e as Error).message}`);
        break;
      }
    }
    if (made > 0) {
      this.logger.log(`${made} explanation passage(s) can now be searched by meaning`);
      await this.load();
    }
  }

  private async load() {
    const rows = await this.prisma.aiTutorPassage.findMany();
    const questions = await this.prisma.question.findMany({
      where: { isActive: true, isDemo: false },
      select: {
        id: true,
        system: { select: { name: true } },
        topic: { select: { name: true, system: { select: { name: true } } } },
      },
    });
    const about = new Map(
      questions.map((q) => [
        q.id,
        { system: q.topic?.system.name ?? q.system?.name ?? null, topic: q.topic?.name ?? null },
      ])
    );
    const counts = new Map<string, number>();
    const passages = rows.flatMap((row): IndexedPassage[] => {
      const place = about.get(row.questionId);
      if (!place) return [];
      const list = searchWords(searchText(place, row.text));
      const words = new Map<string, number>();
      for (const word of list) words.set(word, (words.get(word) ?? 0) + 1);
      for (const word of words.keys()) counts.set(word, (counts.get(word) ?? 0) + 1);
      const usable = row.embedding && row.embeddingModel === this.gemini.embeddingModel;
      return [
        {
          questionId: row.questionId,
          aboutAnswer: row.aboutAnswer,
          text: row.text,
          ...place,
          words,
          length: list.length,
          // Copied, because a Float32Array needs its bytes aligned.
          vector: usable ? new Float32Array(new Uint8Array(row.embedding!).buffer) : null,
        },
      ];
    });
    this.wordCounts = counts;
    this.averageLength = passages.reduce((sum, p) => sum + p.length, 0) / (passages.length || 1);
    this.passages = passages;
  }

  /** The best passages for a query, at most two per question. */
  async search(query: string, access: SearchAccess, limit = 6): Promise<FoundPassage[]> {
    const open = this.passages.filter(
      (p) => !access.blocked.has(p.questionId) && (!p.aboutAnswer || access.done.has(p.questionId))
    );
    const ranked = [this.rankByWords(open, query), await this.rankByMeaning(open, query)];

    // A passage high in either list wins; one high in both wins more.
    const points = new Map<IndexedPassage, number>();
    for (const list of ranked) {
      list.slice(0, 40).forEach((p, i) => points.set(p, (points.get(p) ?? 0) + 1 / (60 + i)));
    }

    const found: FoundPassage[] = [];
    const perQuestion = new Map<string, number>();
    for (const [p] of [...points].sort((a, b) => b[1] - a[1])) {
      const used = perQuestion.get(p.questionId) ?? 0;
      if (used >= 2) continue;
      const text = access.done.has(p.questionId) ? p.text : knowledgeOnly(p.text);
      if (text.length < 40) continue;
      perQuestion.set(p.questionId, used + 1);
      found.push({ questionId: p.questionId, text, system: p.system, topic: p.topic });
      if (found.length === limit) break;
    }
    return found;
  }

  /** BM25: rare words count more, and long passages don't win by length. */
  private rankByWords(passages: IndexedPassage[], query: string): IndexedPassage[] {
    const wanted = [...new Set(searchWords(query))];
    const total = this.passages.length;
    return passages
      .map((p) => {
        let points = 0;
        for (const word of wanted) {
          const times = p.words.get(word);
          if (!times) continue;
          const inPassages = this.wordCounts.get(word) ?? 1;
          const rarity = Math.log(1 + (total - inPassages + 0.5) / (inPassages + 0.5));
          points += (rarity * times * 2.2) / (times + 1.2 * (0.25 + (0.75 * p.length) / this.averageLength));
        }
        return { p, points };
      })
      .filter(({ points }) => points > 0)
      .sort((a, b) => b.points - a.points)
      .map(({ p }) => p);
  }

  private async rankByMeaning(passages: IndexedPassage[], query: string): Promise<IndexedPassage[]> {
    const known = passages.filter((p) => p.vector);
    if (known.length === 0 || !this.gemini.isConfigured) return [];
    try {
      const [wanted] = await this.gemini.embed([query], "query", 8_000);
      return known
        .map((p) => ({ p, closeness: p.vector!.reduce((sum, v, i) => sum + v * wanted[i], 0) }))
        .sort((a, b) => b.closeness - a.closeness)
        .map(({ p }) => p);
    } catch (e) {
      this.logger.warn(`Searched by words only: ${(e as Error).message}`);
      return [];
    }
  }
}
