import { BaseApiService } from "../base/base-api.service";
import type {
  QuestionReport,
  QuestionReportReason,
  QuestionReportStatus,
} from "./types";

export interface CreateQuestionReportPayload {
  questionId: string;
  reason: QuestionReportReason;
  details?: string;
}

export interface UpdateQuestionReportPayload {
  status?: QuestionReportStatus;
  /** An empty text removes the note. */
  resolution?: string;
}

export class QuestionReportsService extends BaseApiService {
  private endpoint = "/question-reports";

  /** All reports for support, otherwise the user's own. */
  async list(opts: {
    status?: QuestionReportStatus;
    search?: string;
    skip: number;
    take: number;
  }): Promise<QuestionReport[]> {
    return this.get(this.endpoint, opts);
  }

  /** Reports per status, regardless of filters; a status without reports is left out. */
  async counts(): Promise<Partial<Record<QuestionReportStatus, number>>> {
    return this.get(`${this.endpoint}/counts`);
  }

  async create(payload: CreateQuestionReportPayload): Promise<QuestionReport> {
    return this.post(this.endpoint, payload);
  }

  async update(id: string, payload: UpdateQuestionReportPayload): Promise<QuestionReport> {
    return this.patch(`${this.endpoint}/${id}`, payload);
  }
}

export const questionReportsService = new QuestionReportsService();
