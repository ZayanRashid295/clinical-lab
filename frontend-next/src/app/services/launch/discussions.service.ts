import { BaseApiService } from "../base/base-api.service";
import type {
  Discussion,
  DiscussionContext,
  DiscussionReply,
  DiscussionVoteValue,
  DiscussionWithReplies,
} from "./types";

export interface CreateDiscussionPayload {
  title: string;
  body: string;
  context?: DiscussionContext;
  questionId?: string;
  topicId?: string;
  systemId?: string;
  productId?: string;
}

export interface QueryDiscussionsParams {
  search?: string;
  context?: DiscussionContext;
  questionId?: string;
  topicId?: string;
  systemId?: string;
  productId?: string;
  authorId?: string;
  skip?: number;
  take?: number;
}

type EditableDiscussion = Pick<Discussion, "title" | "body" | "context" | "pinned" | "isClosed">;

export class DiscussionsService extends BaseApiService {
  private endpoint = "/discussions";

  async list(params: QueryDiscussionsParams = {}): Promise<Discussion[]> {
    return this.get(this.endpoint, params as Record<string, any>);
  }

  async findOne(id: string): Promise<DiscussionWithReplies> {
    return this.get(`${this.endpoint}/${id}`);
  }

  async create(payload: CreateDiscussionPayload): Promise<Discussion> {
    return this.post(this.endpoint, payload);
  }

  /** Answers with only the parts that can be changed. */
  async update(id: string, payload: Partial<EditableDiscussion>): Promise<EditableDiscussion> {
    return this.patch(`${this.endpoint}/${id}`, payload);
  }

  async remove(id: string): Promise<{ message: string }> {
    return this.delete(`${this.endpoint}/${id}`);
  }

  async reply(id: string, body: string): Promise<DiscussionReply> {
    return this.post(`${this.endpoint}/${id}/replies`, { body });
  }

  async updateReply(
    id: string,
    replyId: string,
    payload: { body?: string; isAnswer?: boolean }
  ): Promise<DiscussionReply> {
    return this.patch(`${this.endpoint}/${id}/replies/${replyId}`, payload);
  }

  async removeReply(id: string, replyId: string): Promise<{ message: string; replyCount: number }> {
    return this.delete(`${this.endpoint}/${id}/replies/${replyId}`);
  }

  /** 0 takes the vote back. */
  async vote(
    id: string,
    vote: DiscussionVoteValue
  ): Promise<{ upvotes: number; myVote: DiscussionVoteValue }> {
    return this.post(`${this.endpoint}/${id}/vote`, { vote });
  }
}

export const discussionsService = new DiscussionsService();
