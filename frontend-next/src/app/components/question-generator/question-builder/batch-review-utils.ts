import type { ConvertFileResult } from "./types";

export type BatchItemStatus = "pending" | "saved";

export function initialStatuses(
  results: ConvertFileResult[],
): Record<string, BatchItemStatus> {
  const statuses: Record<string, BatchItemStatus> = {};
  for (const result of results) {
    if (result.success && result.questionId) {
      statuses[result.questionId] = "pending";
    }
  }
  return statuses;
}

export function nextPendingId(
  results: ConvertFileResult[],
  statuses: Record<string, BatchItemStatus>,
  afterId?: string | null,
): string | null {
  const succeeded = results.filter((r) => r.success && r.questionId);
  const startIdx =
    afterId != null
      ? Math.max(
          0,
          succeeded.findIndex((r) => r.questionId === afterId) + 1,
        )
      : 0;

  for (let i = startIdx; i < succeeded.length; i += 1) {
    const id = succeeded[i].questionId!;
    if (statuses[id] !== "saved") return id;
  }
  for (let i = 0; i < startIdx; i += 1) {
    const id = succeeded[i].questionId!;
    if (statuses[id] !== "saved") return id;
  }
  return null;
}

export function countSaved(
  results: ConvertFileResult[],
  statuses: Record<string, BatchItemStatus>,
): number {
  return results.filter(
    (r) => r.success && r.questionId && statuses[r.questionId] === "saved",
  ).length;
}

/** Add new results to the batch. A file uploaded again replaces its earlier result. */
export function mergeBatchResults(
  previous: ConvertFileResult[],
  incoming: ConvertFileResult[],
): ConvertFileResult[] {
  const names = new Set(incoming.map((r) => r.sourceName));
  return [...previous.filter((r) => !names.has(r.sourceName)), ...incoming];
}

/**
 * The Question Id identifies a question while it is being reviewed, so two
 * files with the same Id would overwrite each other unnoticed. Reject them
 * and say which files clash. A question that is already saved is left alone.
 */
export function rejectIdClashes(
  results: ConvertFileResult[],
  statuses: Record<string, BatchItemStatus>,
): { results: ConvertFileResult[]; rejected: ConvertFileResult[] } {
  const filesById = new Map<string, string[]>();
  for (const r of results) {
    if (!r.success || !r.questionId) continue;
    filesById.set(r.questionId, [...(filesById.get(r.questionId) ?? []), r.sourceName]);
  }

  const seen = new Set<string>();
  const rejected: ConvertFileResult[] = [];
  const next = results.map((r) => {
    if (!r.success || !r.questionId) return r;
    const files = filesById.get(r.questionId)!;
    if (files.length < 2) return r;
    const keepFirst = statuses[r.questionId] === "saved" && !seen.has(r.questionId);
    seen.add(r.questionId);
    if (keepFirst) return r;
    const failed: ConvertFileResult = {
      ...r,
      success: false,
      error: `Question Id ${r.questionId} is used by more than one file: ${files.join(", ")}. Give each file its own Question Id and upload again.`,
    };
    rejected.push(failed);
    return failed;
  });
  return { results: next, rejected };
}
