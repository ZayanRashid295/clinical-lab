import { BaseApiService } from "../base/base-api.service";
import type {
  FeedbackCategory,
  FeedbackPriority,
  FeedbackReply,
  FeedbackStatus,
  FeedbackTicket,
  FeedbackTicketDetail,
} from "./types";

export interface CreateFeedbackPayload {
  subject: string;
  body: string;
  category?: FeedbackCategory;
  priority?: FeedbackPriority;
}

export interface UpdateFeedbackPayload extends Partial<CreateFeedbackPayload> {
  status?: FeedbackStatus;
}

export class FeedbackService extends BaseApiService {
  private endpoint = "/feedback";

  /** All tickets for support, otherwise the user's own. */
  async list(opts: {
    status?: FeedbackStatus;
    search?: string;
    skip: number;
    take: number;
  }): Promise<FeedbackTicket[]> {
    return this.get(this.endpoint, opts);
  }

  /** Tickets per status, regardless of filters; a status without tickets is left out. */
  async counts(): Promise<Partial<Record<FeedbackStatus, number>>> {
    return this.get(`${this.endpoint}/counts`);
  }

  async findOne(id: string): Promise<FeedbackTicketDetail> {
    return this.get(`${this.endpoint}/${id}`);
  }

  async create(payload: CreateFeedbackPayload): Promise<FeedbackTicket> {
    return this.post(this.endpoint, payload);
  }

  async update(id: string, payload: UpdateFeedbackPayload): Promise<FeedbackTicket> {
    return this.patch(`${this.endpoint}/${id}`, payload);
  }

  async reply(id: string, body: string): Promise<FeedbackReply> {
    return this.post(`${this.endpoint}/${id}/replies`, { body });
  }
}

export const feedbackService = new FeedbackService();
