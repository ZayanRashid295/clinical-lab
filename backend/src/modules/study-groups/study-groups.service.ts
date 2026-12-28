import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, StudyGroup } from "@prisma/client";
import { randomInt } from "crypto";
import { PrismaService } from "../../common/prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { RealtimeBus } from "../realtime/realtime.bus";
import { AchievementsService } from "../achievements/achievements.service";
import {
  CreateGroupPostDto,
  CreateStudyGroupDto,
  QueryStudyGroupsDto,
  UpdateGroupPostDto,
  UpdateStudyGroupDto,
} from "./dto/study-group.dto";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const newInviteCode = () =>
  Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

/** What members may know about each other; never the e-mail address. */
const PERSON = { id: true, firstName: true, lastName: true, avatar: true } as const;

const POSTS_PER_PAGE = 50;
/** Notifications of a large group are written in portions. */
const NOTIFY_AT_ONCE = 50;

@Injectable()
export class StudyGroupsService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private realtime: RealtimeBus,
    private achievements: AchievementsService
  ) {}

  async create(ownerId: string, dto: CreateStudyGroupDto) {
    const group = await this.prisma.studyGroup.create({
      data: {
        ownerId,
        name: dto.name,
        description: dto.description,
        category: dto.category || "General",
        icon: dto.icon ?? "users",
        color: dto.color ?? "emerald",
        isPrivate: dto.isPrivate ?? false,
        inviteCode: newInviteCode(),
      },
    });

    await this.prisma.studyGroupMember.create({
      data: {
        groupId: group.id,
        userId: ownerId,
        role: "OWNER",
      },
    });

    void this.achievements
      .recordActivity(ownerId, "STUDY_GROUPS_JOINED", 0)
      .catch(() => undefined);

    return group;
  }

  async list(userId: string, query: QueryStudyGroupsDto = {}) {
    if (query.mine === "true") {
      const memberships = await this.prisma.studyGroupMember.findMany({
        where: { userId },
        include: { group: true },
        orderBy: { joinedAt: "desc" },
      });
      return memberships.map((m) => ({ ...m.group, isMember: true }));
    }
    const groups = await this.prisma.studyGroup.findMany({
      where: {
        isPrivate: false,
        ...(query.search && {
          OR: [
            { name: { contains: query.search } },
            { description: { contains: query.search } },
            { category: { contains: query.search } },
          ],
        }),
      },
      orderBy: [{ memberCount: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      skip: query.skip ?? 0,
      take: query.take ?? 100,
      include: { members: { where: { userId }, select: { id: true } } },
    });
    return groups.map(({ members, inviteCode, ...group }) => ({
      ...group,
      isMember: members.length > 0,
      inviteCode: members.length > 0 ? inviteCode : null,
    }));
  }

  private async findGroup(id: string): Promise<StudyGroup> {
    const group = await this.prisma.studyGroup.findUnique({ where: { id } });
    if (!group) throw new NotFoundException("Study group not found");
    return group;
  }

  private async findOwned(userId: string, id: string, action: string): Promise<StudyGroup> {
    const group = await this.findGroup(id);
    if (group.ownerId !== userId) {
      throw new ForbiddenException(`Only the owner can ${action}`);
    }
    return group;
  }

  private async isMember(userId: string, groupId: string): Promise<boolean> {
    const member = await this.prisma.studyGroupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { id: true },
    });
    return !!member;
  }

  /** Open groups can be read by everyone, private ones only by their members. */
  private assertCanRead(group: { isPrivate: boolean }, isMember: boolean) {
    if (group.isPrivate && !isMember) {
      throw new ForbiddenException("This is a private group. You need an invite to view it.");
    }
  }

  async findOne(userId: string, id: string) {
    const group = await this.prisma.studyGroup.findUnique({
      where: { id },
      include: {
        owner: { select: PERSON },
        members: {
          orderBy: { joinedAt: "asc" },
          include: { user: { select: PERSON } },
        },
      },
    });
    if (!group) throw new NotFoundException("Study group not found");
    const isMember = group.members.some((m) => m.userId === userId);
    this.assertCanRead(group, isMember);

    const [posts, pinnedPosts] = await Promise.all([
      this.findPosts({ groupId: id }),
      this.findPosts({ groupId: id, pinned: true }),
    ]);
    return {
      ...group,
      inviteCode: isMember ? group.inviteCode : null,
      isMember,
      posts,
      pinnedPosts,
    };
  }

  private findPosts(where: Prisma.StudyGroupPostWhereInput) {
    return this.prisma.studyGroupPost.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: POSTS_PER_PAGE,
      include: { author: { select: PERSON } },
    });
  }

  async update(userId: string, id: string, dto: UpdateStudyGroupDto) {
    const group = await this.findOwned(userId, id, "edit this group");
    const { name, description, category, icon, color, isPrivate } = dto;
    const closing = isPrivate === true && !group.isPrivate;
    const updated = await this.prisma.studyGroup.update({
      where: { id },
      data: {
        name,
        description,
        category: category === "" ? "General" : category,
        icon,
        color,
        isPrivate,
        // The old code may be known to people outside the group.
        ...(closing && { inviteCode: newInviteCode() }),
      },
    });
    if (closing) await this.limitLiveUpdatesToMembers(id);
    this.emitGroupChanged(updated);
    return updated;
  }

  async renewInviteCode(userId: string, id: string) {
    await this.findOwned(userId, id, "change the invite code");
    const updated = await this.prisma.studyGroup.update({
      where: { id },
      data: { inviteCode: newInviteCode() },
    });
    this.emitGroupChanged(updated);
    return { inviteCode: updated.inviteCode };
  }

  /** Everyone can follow an open group, so its code is not sent along. */
  private emitGroupChanged(group: StudyGroup) {
    const { name, description, category, icon, color, isPrivate, inviteCode } = group;
    this.realtime.emitToGroup(group.id, "group:updated", {
      groupId: group.id,
      changes: {
        name,
        description,
        category,
        icon,
        color,
        isPrivate,
        ...(isPrivate && { inviteCode }),
      },
    });
  }

  private async limitLiveUpdatesToMembers(groupId: string) {
    const members = await this.prisma.studyGroupMember.findMany({
      where: { groupId },
      select: { userId: true },
    });
    await this.realtime.keepInGroup(groupId, members.map((m) => m.userId));
  }

  async remove(userId: string, id: string, isModerator = false) {
    const group = await this.findGroup(id);
    if (group.ownerId !== userId && !(isModerator && !group.isPrivate)) {
      throw new ForbiddenException("Only the owner can delete this group");
    }
    await this.prisma.studyGroup.delete({ where: { id } });
    this.realtime.emitToGroup(id, "group:deleted", { groupId: id });
    return { message: "Group deleted" };
  }

  async join(userId: string, id: string) {
    const group = await this.prisma.studyGroup.findUnique({ where: { id } });
    if (!group) throw new NotFoundException("Study group not found");
    if (group.isPrivate) {
      throw new ForbiddenException("Use invite code to join this private group");
    }
    return this.addMember(group.id, userId);
  }

  async joinByCode(userId: string, inviteCode: string) {
    const group = await this.prisma.studyGroup.findUnique({
      where: { inviteCode: inviteCode.toUpperCase() },
    });
    if (!group) throw new NotFoundException("Invalid invite code");
    return this.addMember(group.id, userId);
  }

  private async addMember(groupId: string, userId: string) {
    const existing = await this.prisma.studyGroupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    if (existing) return existing;
    let m;
    try {
      m = await this.prisma.studyGroupMember.create({
        data: { groupId, userId, role: "MEMBER" },
        include: { user: { select: PERSON } },
      });
    } catch (e) {
      // A double click: the first one has just added this member.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        return this.prisma.studyGroupMember.findUnique({
          where: { groupId_userId: { groupId, userId } },
        });
      }
      throw e;
    }
    const group = await this.updateMemberCount(groupId);

    // Notify the owner that someone joined (skip if owner joined their own group)
    if (group && group.ownerId !== userId) {
      void this.notifications.emit({
        userId: group.ownerId,
        type: "STUDY_GROUP_JOIN",
        title: `New member in ${group.name}`,
        message: `Your study group "${group.name}" just gained a new member.`,
        data: { groupId },
      });
    }

    // Push to anyone currently viewing the group so the member list refreshes live
    this.realtime.emitToGroup(groupId, "group:member:joined", {
      groupId,
      memberCount: group?.memberCount,
      member: m,
    });

    void this.achievements
      .recordActivity(userId, "STUDY_GROUPS_JOINED", 0)
      .catch(() => undefined);

    return m;
  }

  /** Counts the members again, so the number shown is always the real one. */
  private async updateMemberCount(groupId: string): Promise<StudyGroup> {
    const memberCount = await this.prisma.studyGroupMember.count({ where: { groupId } });
    return this.prisma.studyGroup.update({ where: { id: groupId }, data: { memberCount } });
  }

  async transferOwnership(
    userId: string,
    id: string,
    newOwnerUserId: string
  ) {
    if (!newOwnerUserId?.trim()) {
      throw new BadRequestException("newOwnerUserId is required");
    }
    if (newOwnerUserId === userId) {
      throw new BadRequestException(
        "Choose another member — you are already the owner"
      );
    }

    const group = await this.prisma.studyGroup.findUnique({
      where: { id },
      include: { members: true },
    });
    if (!group) throw new NotFoundException("Study group not found");
    if (group.ownerId !== userId) {
      throw new ForbiddenException("Only the owner can transfer ownership");
    }

    const incoming = group.members.find((m) => m.userId === newOwnerUserId);
    if (!incoming) {
      throw new BadRequestException(
        "The new owner must already be a member of this group"
      );
    }

    const currentOwnerMember = group.members.find((m) => m.userId === userId);
    if (!currentOwnerMember) {
      throw new BadRequestException("Owner membership record is missing");
    }

    await this.prisma.$transaction([
      this.prisma.studyGroup.update({
        where: { id },
        data: { ownerId: newOwnerUserId },
      }),
      this.prisma.studyGroupMember.update({
        where: { id: currentOwnerMember.id },
        data: { role: "MEMBER" },
      }),
      this.prisma.studyGroupMember.update({
        where: { id: incoming.id },
        data: { role: "OWNER" },
      }),
    ]);

    this.realtime.emitToGroup(id, "group:ownership:transferred", {
      groupId: id,
      newOwnerId: newOwnerUserId,
      previousOwnerId: userId,
    });

    return this.findOne(userId, id);
  }

  async leave(userId: string, id: string) {
    const group = await this.findGroup(id);
    if (group.ownerId === userId) {
      throw new ForbiddenException(
        "Owner cannot leave the group; transfer ownership or delete instead"
      );
    }
    const left = await this.takeOut(group, userId);
    return { message: left ? "Left group" : "Not a member" };
  }

  async removeMember(userId: string, id: string, memberUserId: string) {
    const group = await this.findOwned(userId, id, "remove members");
    if (memberUserId === userId) {
      throw new BadRequestException("The owner can't be removed");
    }
    if (!(await this.takeOut(group, memberUserId))) {
      throw new NotFoundException("Member not found");
    }
    // The removed member knows the old code of a private group.
    if (group.isPrivate) await this.renewInviteCode(userId, id);
    return { message: "Member removed" };
  }

  /** Returns whether the user was a member. */
  private async takeOut(group: StudyGroup, userId: string): Promise<boolean> {
    const { count } = await this.prisma.studyGroupMember.deleteMany({
      where: { groupId: group.id, userId },
    });
    if (count === 0) return false;
    const { memberCount } = await this.updateMemberCount(group.id);
    this.realtime.emitToGroup(group.id, "group:member:left", {
      groupId: group.id,
      userId,
      memberCount,
    });
    if (group.isPrivate) await this.limitLiveUpdatesToMembers(group.id);
    return true;
  }

  markRead(userId: string, id: string) {
    return this.notifications.markGroupAsRead(userId, id);
  }

  async createPost(userId: string, id: string, dto: CreateGroupPostDto) {
    const group = await this.findGroup(id);
    if (!(await this.isMember(userId, id))) {
      throw new ForbiddenException("You must join the group to post");
    }
    const post = await this.prisma.studyGroupPost.create({
      data: {
        groupId: id,
        authorId: userId,
        body: dto.body,
        attachmentUrl: dto.attachmentUrl,
        pinned: dto.pinned === true && group.ownerId === userId,
      },
      include: { author: { select: PERSON } },
    });

    void this.achievements
      .recordActivity(userId, "STUDY_GROUP_POSTS", 1)
      .catch(() => undefined);
    void this.notifyMembers(group, post).catch(() => undefined);

    // Live-push the new post to anyone currently viewing the group
    this.realtime.emitToGroup(id, "group:post:created", { groupId: id, post });

    return post;
  }

  /** One notification per member and group: the next follows after they have read it. */
  private async notifyMembers(
    group: StudyGroup,
    post: { id: string; authorId: string; body: string }
  ) {
    const [members, waiting] = await Promise.all([
      this.prisma.studyGroupMember.findMany({
        where: { groupId: group.id, userId: { not: post.authorId }, user: { isActive: true } },
        select: { userId: true },
      }),
      this.notifications.findUnreadForGroup(group.id, "STUDY_GROUP_POST"),
    ]);
    const userIds = members.map((m) => m.userId).filter((userId) => !waiting.has(userId));
    for (let i = 0; i < userIds.length; i += NOTIFY_AT_ONCE) {
      await this.notifications.emitMany(userIds.slice(i, i + NOTIFY_AT_ONCE), {
        type: "STUDY_GROUP_POST",
        title: `New post in ${group.name}`,
        message: post.body.slice(0, 80),
        data: { groupId: group.id, postId: post.id },
      });
    }
  }

  async listPosts(userId: string, id: string, before?: string) {
    const group = await this.findGroup(id);
    this.assertCanRead(group, await this.isMember(userId, id));
    return this.findPosts({
      groupId: id,
      ...(before && { createdAt: { lte: new Date(before) } }),
    });
  }

  private async findPost(groupId: string, postId: string) {
    const post = await this.prisma.studyGroupPost.findFirst({
      where: { id: postId, groupId },
      include: { group: true },
    });
    if (!post) throw new NotFoundException("Message not found");
    return post;
  }

  async updatePost(userId: string, id: string, postId: string, dto: UpdateGroupPostDto) {
    const post = await this.findPost(id, postId);
    if (dto.body !== undefined) {
      if (post.authorId !== userId) {
        throw new ForbiddenException("You can only edit your own messages");
      }
      if (!(await this.isMember(userId, id))) {
        throw new ForbiddenException("You are no longer in this group");
      }
    }
    if (dto.pinned !== undefined && post.group.ownerId !== userId) {
      throw new ForbiddenException("Only the owner of the group can pin messages");
    }
    const updated = await this.prisma.studyGroupPost.update({
      where: { id: postId },
      data: { body: dto.body, pinned: dto.pinned },
      include: { author: { select: PERSON } },
    });
    this.realtime.emitToGroup(id, "group:post:updated", { groupId: id, post: updated });
    return updated;
  }

  async removePost(userId: string, id: string, postId: string, isModerator = false) {
    const { authorId, group } = await this.findPost(id, postId);
    const allowed =
      authorId === userId || group.ownerId === userId || (isModerator && !group.isPrivate);
    if (!allowed) throw new ForbiddenException("You can only delete your own messages");
    await this.prisma.studyGroupPost.deleteMany({ where: { id: postId } });
    this.realtime.emitToGroup(id, "group:post:deleted", { groupId: id, postId });
    return { message: "Message deleted" };
  }
}
