import { BaseApiService } from "../base/base-api.service";
import type { StudyGroup, StudyGroupDetail, StudyGroupPost } from "./types";

export interface CreateStudyGroupPayload {
  name: string;
  description?: string;
  category?: string;
  icon?: string;
  color?: string;
  isPrivate?: boolean;
}

export interface CreateGroupPostPayload {
  body: string;
}

export class StudyGroupsService extends BaseApiService {
  private endpoint = "/study-groups";

  async listMine(): Promise<StudyGroup[]> {
    return this.get(this.endpoint, { mine: "true" });
  }

  /** Open groups, largest first. */
  async discover(opts: { search?: string; skip: number; take: number }): Promise<StudyGroup[]> {
    return this.get(this.endpoint, opts);
  }

  async findOne(id: string): Promise<StudyGroupDetail> {
    return this.get(`${this.endpoint}/${id}`);
  }

  async create(payload: CreateStudyGroupPayload): Promise<StudyGroup> {
    return this.post(this.endpoint, payload);
  }

  async update(id: string, payload: Partial<CreateStudyGroupPayload>): Promise<StudyGroup> {
    return this.patch(`${this.endpoint}/${id}`, payload);
  }

  async remove(id: string) {
    return this.delete(`${this.endpoint}/${id}`);
  }

  async join(id: string) {
    return this.post(`${this.endpoint}/${id}/join`, {});
  }

  async joinByCode(inviteCode: string): Promise<{ groupId: string }> {
    return this.post(`${this.endpoint}/join-code`, { inviteCode });
  }

  async leave(id: string) {
    return this.post(`${this.endpoint}/${id}/leave`, {});
  }

  async transferOwnership(id: string, newOwnerUserId: string) {
    return this.post(`${this.endpoint}/${id}/transfer-ownership`, {
      newOwnerUserId,
    });
  }

  async removeMember(id: string, userId: string) {
    return this.delete(`${this.endpoint}/${id}/members/${userId}`);
  }

  async renewInviteCode(id: string): Promise<{ inviteCode: string }> {
    return this.post(`${this.endpoint}/${id}/invite-code`, {});
  }

  /** Marks the user's notifications about this group as read. */
  async markRead(id: string) {
    return this.post(`${this.endpoint}/${id}/read`, {});
  }

  /** Messages up to and including `before`, newest first. */
  async listPosts(id: string, before: string): Promise<StudyGroupPost[]> {
    return this.get(`${this.endpoint}/${id}/posts`, { before });
  }

  async updatePost(
    id: string,
    postId: string,
    payload: { body?: string; pinned?: boolean }
  ): Promise<StudyGroupPost> {
    return this.patch(`${this.endpoint}/${id}/posts/${postId}`, payload);
  }

  async removePost(id: string, postId: string) {
    return this.delete(`${this.endpoint}/${id}/posts/${postId}`);
  }

  async createPost(id: string, payload: CreateGroupPostPayload): Promise<StudyGroupPost> {
    return this.post(`${this.endpoint}/${id}/posts`, payload);
  }
}

export const studyGroupsService = new StudyGroupsService();
