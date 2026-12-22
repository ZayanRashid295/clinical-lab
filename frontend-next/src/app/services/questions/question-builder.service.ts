import { ApiHttpError } from "../base/api-http-error";
import { BaseApiService } from "../base/base-api.service";
import { withRetry } from "../base/with-retry";
import type {
  ConvertResponse,
  QuestionData,
} from "@/app/components/question-generator/question-builder/types";
import { formatFileSize } from "@/app/utils/compress-image-for-upload";

/** Stay under typical nginx 50MB limit (multipart overhead included). */
const MAX_BATCH_BYTES = 40 * 1024 * 1024;
const MAX_FILES_PER_BATCH = 5;

function chunkFilesForUpload(files: File[]): File[][] {
  const batches: File[][] = [];
  let current: File[] = [];
  let currentSize = 0;

  for (const file of files) {
    const wouldExceedSize = currentSize + file.size > MAX_BATCH_BYTES;
    const wouldExceedCount = current.length >= MAX_FILES_PER_BATCH;

    if (current.length > 0 && (wouldExceedSize || wouldExceedCount)) {
      batches.push(current);
      current = [file];
      currentSize = file.size;
    } else {
      current.push(file);
      currentSize += file.size;
    }
  }

  if (current.length > 0) {
    batches.push(current);
  }

  return batches;
}

export type UploadStatus = "FAILED" | "PENDING" | "SAVED" | "SAVE_FAILED" | "REPLACED";

export interface QuestionUploadRecord {
  id: string;
  sourceName: string;
  questionCode: string | null;
  title: string | null;
  systemName: string | null;
  topicName: string | null;
  status: UploadStatus;
  error: string | null;
  warnings: string[] | null;
  attempts: number;
  questionId: string | null;
  questionState: "ACTIVE" | "INACTIVE" | "DELETED" | null;
  uploadedBy: string | null;
  createdAt: string;
  savedAt: string | null;
}

export interface QuestionUploadList {
  data: QuestionUploadRecord[];
  counts: Record<UploadStatus, number>;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface DuplicateQuestion {
  id: string;
  title: string | null;
  isActive: boolean;
  topicName: string | null;
}

export class QuestionBuilderService extends BaseApiService {
  protected readonly endpoint = "/question-builder";

  private authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("authToken");
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }

  private convertUrl(): string {
    // Multipart uploads must go directly to Nest in the browser. Routing them through
    // a Vercel Function causes Vercel to reject larger DOCX batches before our code runs.
    return `${this.baseURL}${this.endpoint}/convert`;
  }

  private async convertBatch(files: File[]): Promise<ConvertResponse> {
    const formData = new FormData();
    for (const file of files) {
      formData.append("files", file);
    }

    const response = await fetch(this.convertUrl(), {
      method: "POST",
      headers: this.authHeaders(),
      body: formData,
    });

    if (!response.ok) {
      if (response.status === 413) {
        const totalSize = files.reduce((sum, file) => sum + file.size, 0);
        throw new Error(
          `Upload is too large (${formatFileSize(totalSize)} for ${files.length} file(s)). ` +
            "Try fewer files at once or upload smaller documents."
        );
      }

      const errorData = await response.json().catch(() => ({}));
      const message =
        typeof errorData.message === "string"
          ? errorData.message
          : Array.isArray(errorData.message)
            ? errorData.message.join(". ")
            : "Upload failed";
      throw new ApiHttpError(message, response.status);
    }

    return response.json() as Promise<ConvertResponse>;
  }

  async convertFiles(files: File[], onWaiting?: () => () => void): Promise<ConvertResponse> {
    const batches = chunkFilesForUpload(files);

    const merged: ConvertResponse = {
      total: 0,
      succeeded: 0,
      failed: 0,
      results: [],
    };

    for (const batch of batches) {
      let response: ConvertResponse;
      try {
        response = await withRetry(() => this.convertBatch(batch), { onWaiting });
      } catch (err) {
        // One failed group must not lose the groups that already converted.
        const error = err instanceof Error ? err.message : "Upload failed";
        const sourceNames = batch.map((file) => file.name);
        await this.reportFailed(sourceNames, error);
        response = {
          total: batch.length,
          succeeded: 0,
          failed: batch.length,
          results: sourceNames.map((sourceName) => ({ sourceName, success: false, error })),
        };
      }
      merged.total += response.total;
      merged.succeeded += response.succeeded;
      merged.failed += response.failed;
      merged.results.push(...response.results);
    }

    return merged;
  }

  async listUploads(params: {
    page?: number;
    limit?: number;
    status?: UploadStatus;
    search?: string;
  }): Promise<QuestionUploadList> {
    return this.get(`${this.endpoint}/uploads`, { ...params, _t: Date.now() });
  }

  async findDuplicates(title?: string, code?: string): Promise<DuplicateQuestion[]> {
    return withRetry(() =>
      this.get(`${this.endpoint}/uploads/duplicates`, { title, code, _t: Date.now() }),
    );
  }

  /** Record files that never reached conversion. History only, so never throws. */
  async reportFailed(sourceNames: string[], error: string): Promise<void> {
    await withRetry(() =>
      this.post(`${this.endpoint}/uploads/failed`, { sourceNames, error: error.slice(0, 2000) }),
    ).catch(() => undefined);
  }

  /** Record a failed save or a warning. History only, so never throws. */
  async updateUpload(
    uploadId: string | undefined,
    body: { status?: "FAILED" | "SAVE_FAILED"; error?: string; warnings?: string[] },
  ): Promise<void> {
    if (!uploadId) return;
    await withRetry(() =>
      this.patch(`${this.endpoint}/uploads/${uploadId}`, {
        ...body,
        ...(body.error ? { error: body.error.slice(0, 2000) } : {}),
      }),
    ).catch(() => undefined);
  }

  async getQuestion(questionId: string): Promise<QuestionData> {
    return this.get(`${this.endpoint}/preview/${questionId}`);
  }

  async fetchImageBlob(questionId: string, filename: string): Promise<Blob> {
    const response = await fetch(
      `${this.baseURL}${this.endpoint}/preview/${questionId}/images/${filename}`,
      { headers: this.authHeaders() },
    );
    if (!response.ok) {
      throw new ApiHttpError(`Failed to fetch image ${filename}`, response.status);
    }
    return response.blob();
  }
}
