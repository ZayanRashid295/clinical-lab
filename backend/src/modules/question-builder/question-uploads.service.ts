import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { readFile } from "node:fs/promises";
import * as path from "node:path";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { ConvertFileResult, QuestionData } from "./converter/types";
import {
  UPLOAD_STATUSES,
  type QueryQuestionUploadsDto,
  type UpdateQuestionUploadDto,
  type UploadStatus,
} from "./dto/question-upload.dto";

export interface DuplicateQuestion {
  id: string;
  title: string | null;
  isActive: boolean;
  topicName: string | null;
  createdAt: Date;
}

const clip = (value: string | null | undefined, max: number): string | null => {
  const text = value?.trim();
  return text ? text.slice(0, max) : null;
};

/** Keeps a record of every uploaded question file and what became of it. */
@Injectable()
export class QuestionUploadsService {
  private readonly logger = new Logger(QuestionUploadsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Record one row per converted file and return the results with their
   * record id and warnings. Never blocks the upload itself: if the record
   * cannot be written, the plain conversion result is returned.
   */
  async recordConversion(
    results: ConvertFileResult[],
    uploadsDir: string,
    userId?: string,
  ): Promise<ConvertFileResult[]> {
    const recorded: ConvertFileResult[] = [];
    for (const result of results) {
      try {
        recorded.push(await this.recordOne(result, uploadsDir, userId));
      } catch (error) {
        this.logger.error(
          `Could not record upload of ${result.sourceName}: ${(error as Error).message}`,
        );
        recorded.push(result);
      }
    }
    return recorded;
  }

  private async recordOne(
    result: ConvertFileResult,
    uploadsDir: string,
    userId?: string,
  ): Promise<ConvertFileResult> {
    const code = result.questionId ?? result.validation?.questionId;
    const error = result.success ? null : this.conversionError(result);
    const meta = result.success
      ? await this.readMetadata(uploadsDir, result.questionId!)
      : undefined;

    const warnings: string[] = [];
    if (result.success) {
      const [duplicate] = await this.findDuplicates(meta?.mcqTitle, code);
      if (duplicate) warnings.push(this.duplicateMessage(duplicate));

      // An unsaved earlier copy of the same question is now out of date.
      await this.prisma.questionUpload.updateMany({
        where: { questionCode: code, status: { in: ["PENDING", "SAVE_FAILED"] } },
        data: { status: "REPLACED" },
      });
    }

    const row = await this.prisma.questionUpload.create({
      data: {
        sourceName: result.sourceName.slice(0, 255),
        questionCode: clip(code, 64),
        title: clip(meta?.mcqTitle, 500),
        systemName: clip(meta?.system, 191),
        topicName: clip(meta?.topic, 255),
        status: result.success ? "PENDING" : "FAILED",
        error,
        warnings: warnings.length ? warnings : undefined,
        uploadedById: userId ?? null,
      },
      select: { id: true },
    });
    return { ...result, ...(error ? { error } : {}), uploadId: row.id, warnings };
  }

  /** The specific problems found in the file, not just a one-line summary. */
  private conversionError(result: ConvertFileResult): string {
    const issues = (result.validation?.errors ?? []).map((e) =>
      [e.message, e.fix].filter(Boolean).join(" "),
    );
    const text = issues.length ? issues.join("\n") : result.error;
    return (text || "The file could not be read.").slice(0, 4000);
  }

  private async readMetadata(uploadsDir: string, questionId: string) {
    try {
      const raw = await readFile(path.join(uploadsDir, questionId, "question.json"), "utf-8");
      return (JSON.parse(raw) as QuestionData).metadata;
    } catch {
      return undefined;
    }
  }

  /** Questions already in the bank with this title, or saved from this Question Id. */
  async findDuplicates(title?: string, code?: string): Promise<DuplicateQuestion[]> {
    const cleanTitle = title?.trim();
    const cleanCode = code?.trim();
    const savedIds = cleanCode
      ? (
          await this.prisma.questionUpload.findMany({
            where: { questionCode: cleanCode, status: "SAVED", questionId: { not: null } },
            select: { questionId: true },
          })
        ).map((row) => row.questionId!)
      : [];

    const or: Prisma.QuestionWhereInput[] = [];
    if (cleanTitle) or.push({ title: cleanTitle });
    if (savedIds.length) or.push({ id: { in: savedIds } });
    if (!or.length) return [];

    const rows = await this.prisma.question.findMany({
      where: { OR: or },
      select: {
        id: true,
        title: true,
        isActive: true,
        createdAt: true,
        topic: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    return rows.map(({ topic, ...row }) => ({ ...row, topicName: topic?.name ?? null }));
  }

  private duplicateMessage(duplicate: DuplicateQuestion): string {
    const where = duplicate.topicName ? ` under "${duplicate.topicName}"` : "";
    const state = duplicate.isActive ? "" : " (inactive)";
    return `This question is already in the bank${where}${state}.`;
  }

  async reportFailed(sourceNames: string[], error: string, userId?: string) {
    const { count } = await this.prisma.questionUpload.createMany({
      data: sourceNames.map((name) => ({
        sourceName: name.slice(0, 255),
        status: "FAILED",
        error,
        uploadedById: userId ?? null,
      })),
    });
    return { recorded: count };
  }

  async update(id: string, dto: UpdateQuestionUploadDto) {
    const row = await this.prisma.questionUpload.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Upload record not found");

    const data: Prisma.QuestionUploadUpdateInput = {};
    // A saved question stays saved, even if a later attempt goes wrong.
    if (dto.status && row.status !== "SAVED") {
      data.status = dto.status;
      data.error = dto.error ?? null;
      if (dto.status === "SAVE_FAILED") data.attempts = { increment: 1 };
    }
    if (dto.warnings?.length) {
      const existing = Array.isArray(row.warnings) ? (row.warnings as string[]) : [];
      data.warnings = [...new Set([...existing, ...dto.warnings])];
    }
    await this.prisma.questionUpload.update({ where: { id }, data });
    return { ok: true };
  }

  /** Called by the server itself once the question exists. */
  async markSaved(id: string, questionId: string): Promise<void> {
    try {
      await this.prisma.questionUpload.updateMany({
        where: { id },
        data: {
          status: "SAVED",
          error: null,
          questionId,
          savedAt: new Date(),
          attempts: { increment: 1 },
        },
      });
    } catch (error) {
      // The question is saved; a missing history entry must not undo that.
      this.logger.error(`Could not mark upload ${id} as saved: ${(error as Error).message}`);
    }
  }

  async list(query: QueryQuestionUploadsDto) {
    const { page = 1, limit = 25, status } = query;
    const search = query.search?.trim();
    const matches: Prisma.QuestionUploadWhereInput = search
      ? {
          OR: [
            { sourceName: { contains: search } },
            { questionCode: { contains: search } },
            { title: { contains: search } },
            { topicName: { contains: search } },
          ],
        }
      : {};
    const where: Prisma.QuestionUploadWhereInput = { ...matches, ...(status ? { status } : {}) };

    const [rows, total, grouped] = await Promise.all([
      this.prisma.questionUpload.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.questionUpload.count({ where }),
      this.prisma.questionUpload.groupBy({ by: ["status"], where: matches, _count: { _all: true } }),
    ]);

    const questionIds = rows.flatMap((r) => (r.questionId ? [r.questionId] : []));
    const userIds = [...new Set(rows.flatMap((r) => (r.uploadedById ? [r.uploadedById] : [])))];
    const [questions, users] = await Promise.all([
      this.prisma.question.findMany({
        where: { id: { in: questionIds } },
        select: { id: true, isActive: true },
      }),
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, firstName: true, lastName: true },
      }),
    ]);
    const activeById = new Map(questions.map((q) => [q.id, q.isActive]));
    const nameById = new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));

    const counts = Object.fromEntries(UPLOAD_STATUSES.map((s) => [s, 0])) as Record<
      UploadStatus,
      number
    >;
    for (const group of grouped) counts[group.status as UploadStatus] = group._count._all;

    return {
      data: rows.map((row) => ({
        ...row,
        uploadedBy: row.uploadedById ? (nameById.get(row.uploadedById) ?? null) : null,
        // Where the saved question is now, so "is it inactive?" has an answer.
        questionState: !row.questionId
          ? null
          : !activeById.has(row.questionId)
            ? "DELETED"
            : activeById.get(row.questionId)
              ? "ACTIVE"
              : "INACTIVE",
      })),
      counts,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}
