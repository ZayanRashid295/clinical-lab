import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { AchievementsService } from "../achievements/achievements.service";
import { RealtimeBus } from "../realtime/realtime.bus";
import {
  CreateDiscussionDto,
  CreateReplyDto,
  QueryDiscussionDto,
  UpdateDiscussionDto,
  UpdateReplyDto,
  VoteDto,
} from "./dto/discussion.dto";

/** What everyone may know about an author; never the e-mail address. */
const AUTHOR = { id: true, firstName: true, lastName: true, avatar: true } as const;

@Injectable()
export class DiscussionsService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private achievements: AchievementsService,
    private realtime: RealtimeBus
  ) {}

  async create(authorId: string, dto: CreateDiscussionDto) {
    const created = await this.prisma.discussion.create({
      data: {
        ...dto,
        authorId,
      } as any,
      include: {
        author: { select: AUTHOR },
      },
    });
    this.achievements
      .recordActivity(authorId, "DISCUSSION_POSTS" as any)
      .catch(() => undefined);

    // Light moderation signal: let staff/faculty know a new thread exists
    void this.notifications
      .emitToRoles(
        ["SUPERADMIN", "ADMIN", "FACULTY"],
        {
          type: "DISCUSSION_CREATED",
          title: "New discussion posted",
          message: created.title.slice(0, 120),
          data: { discussionId: created.id, context: created.context },
        },
        authorId
      )
      .catch(() => undefined);

    return created;
  }

  async list(params: QueryDiscussionDto) {
    const where: any = {};
    if (params.context) where.context = params.context;
    if (params.questionId) where.questionId = params.questionId;
    if (params.topicId) where.topicId = params.topicId;
    if (params.systemId) where.systemId = params.systemId;
    if (params.productId) where.productId = params.productId;
    if (params.authorId) where.authorId = params.authorId;
    if (params.search) {
      where.OR = [
        { title: { contains: params.search } },
        { body: { contains: params.search } },
      ];
    }

    return this.prisma.discussion.findMany({
      where,
      orderBy: [{ pinned: "desc" }, { lastActivityAt: "desc" }, { id: "asc" }],
      skip: params.skip ?? 0,
      take: params.take ?? 100,
      include: {
        author: { select: AUTHOR },
      },
    });
  }

  async findOne(id: string, userId?: string) {
    const discussion = await this.prisma.discussion.findUnique({
      where: { id },
      include: {
        author: { select: AUTHOR },
        replies: {
          orderBy: { createdAt: "asc" },
          include: {
            author: { select: AUTHOR },
          },
        },
      },
    });
    if (!discussion) throw new NotFoundException("Discussion not found");
    const mine = userId
      ? await this.prisma.discussionVote.findFirst({
          where: { userId, discussionId: id, replyId: null },
          select: { vote: true },
        })
      : null;
    return { ...discussion, myVote: Math.sign(mine?.vote ?? 0) };
  }

  async update(userId: string, id: string, dto: UpdateDiscussionDto, isModerator = false) {
    const existing = await this.prisma.discussion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Discussion not found");
    const { title, body, context, pinned, isClosed } = dto;
    const editsText = title !== undefined || body !== undefined || context !== undefined;
    if (editsText && existing.authorId !== userId) {
      throw new ForbiddenException("You can only edit your own discussions");
    }
    if (editsText && existing.isClosed && !isModerator) {
      throw new ForbiddenException("Discussion is closed");
    }
    if ((pinned !== undefined || isClosed !== undefined) && !isModerator) {
      throw new ForbiddenException("Only staff can pin or close discussions");
    }
    const updated = await this.prisma.discussion.update({
      where: { id },
      data: { title, body, context, pinned, isClosed },
      select: { title: true, body: true, context: true, pinned: true, isClosed: true },
    });
    this.realtime.emitToDiscussion(id, "discussion:updated", { discussionId: id, changes: updated });
    return updated;
  }

  async remove(userId: string, id: string, isModerator = false) {
    const existing = await this.prisma.discussion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Discussion not found");
    if (existing.authorId !== userId && !isModerator) {
      throw new ForbiddenException("You can only delete your own discussions");
    }
    await this.prisma.discussion.delete({ where: { id } });
    this.realtime.emitToDiscussion(id, "discussion:deleted", { discussionId: id });
    return { message: "Discussion deleted" };
  }

  private async findReply(discussionId: string, replyId: string) {
    const reply = await this.prisma.discussionReply.findFirst({
      where: { id: replyId, discussionId },
      include: { discussion: { select: { authorId: true, isClosed: true } } },
    });
    if (!reply) throw new NotFoundException("Reply not found");
    return reply;
  }

  async updateReply(
    userId: string,
    discussionId: string,
    replyId: string,
    dto: UpdateReplyDto,
    isModerator = false
  ) {
    const reply = await this.findReply(discussionId, replyId);
    if (dto.body !== undefined && reply.authorId !== userId) {
      throw new ForbiddenException("You can only edit your own replies");
    }
    if (dto.body !== undefined && reply.discussion.isClosed && !isModerator) {
      throw new ForbiddenException("Discussion is closed");
    }
    if (dto.isAnswer !== undefined && reply.discussion.authorId !== userId && !isModerator) {
      throw new ForbiddenException("Only the author of the discussion or staff can mark the answer");
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isAnswer) {
        // A discussion has one answer: marking a reply clears the previous mark.
        await tx.discussionReply.updateMany({
          where: { discussionId, isAnswer: true, id: { not: replyId } },
          data: { isAnswer: false },
        });
      }
      return tx.discussionReply.update({
        where: { id: replyId },
        data: { body: dto.body, isAnswer: dto.isAnswer },
        include: { author: { select: AUTHOR } },
      });
    });
    this.realtime.emitToDiscussion(discussionId, "discussion:reply:updated", {
      discussionId,
      reply: updated,
    });
    return updated;
  }

  async removeReply(userId: string, discussionId: string, replyId: string, isModerator = false) {
    const reply = await this.findReply(discussionId, replyId);
    if (reply.authorId !== userId && !isModerator) {
      throw new ForbiddenException("You can only delete your own replies");
    }
    await this.prisma.discussionReply.deleteMany({ where: { id: replyId } });
    const replyCount = await this.updateReplyCount(discussionId);
    this.realtime.emitToDiscussion(discussionId, "discussion:reply:deleted", {
      discussionId,
      replyId,
      replyCount,
    });
    return { message: "Reply deleted", replyCount };
  }

  /** Counts the replies again, so the number shown is always the real one. */
  private async updateReplyCount(discussionId: string, lastActivityAt?: Date): Promise<number> {
    const replyCount = await this.prisma.discussionReply.count({ where: { discussionId } });
    await this.prisma.discussion.updateMany({
      where: { id: discussionId },
      data: { replyCount, lastActivityAt },
    });
    return replyCount;
  }

  async addReply(userId: string, discussionId: string, dto: CreateReplyDto) {
    const discussion = await this.prisma.discussion.findUnique({
      where: { id: discussionId },
    });
    if (!discussion) throw new NotFoundException("Discussion not found");
    if (discussion.isClosed) {
      throw new ForbiddenException("Discussion is closed for replies");
    }

    const reply = await this.prisma.discussionReply.create({
      data: {
        discussionId,
        authorId: userId,
        body: dto.body,
      },
      include: {
        author: { select: AUTHOR },
      },
    });

    const replyCount = await this.updateReplyCount(discussionId, new Date());

    if (discussion.authorId !== userId) {
      this.notifications
        .emit({
          userId: discussion.authorId,
          type: "DISCUSSION_REPLY",
          title: "New reply on your discussion",
          message: discussion.title.slice(0, 80),
          data: { discussionId, replyId: reply.id },
        })
        .catch(() => undefined);
    }

    // Push the new reply to anyone currently viewing this discussion
    this.realtime.emitToDiscussion(discussionId, "discussion:reply:created", {
      discussionId,
      reply,
      replyCount,
    });

    this.achievements
      .recordActivity(userId, "DISCUSSION_POSTS" as any)
      .catch(() => undefined);

    return reply;
  }

  /** Each student has one vote per discussion: 1, -1, or 0 after taking it back. */
  async vote(userId: string, discussionId: string, dto: VoteDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      // Votes on one discussion wait for each other, so a double click counts once.
      const [discussion] = await tx.$queryRaw<{ authorId: string; title: string }[]>`
        SELECT authorId, title FROM discussions WHERE id = ${discussionId} FOR UPDATE`;
      if (!discussion) throw new NotFoundException("Discussion not found");

      const votes = await tx.discussionVote.findMany({
        where: { userId, discussionId, replyId: null },
        orderBy: { createdAt: "asc" },
      });
      const before = votes.reduce((sum, v) => sum + v.vote, 0);
      if (votes.length === 0) {
        await tx.discussionVote.create({ data: { userId, discussionId, vote: dto.vote } });
      } else {
        await tx.discussionVote.update({ where: { id: votes[0].id }, data: { vote: dto.vote } });
        if (votes.length > 1) {
          await tx.discussionVote.deleteMany({ where: { id: { in: votes.slice(1).map((v) => v.id) } } });
        }
      }
      const { upvotes } = await tx.discussion.update({
        where: { id: discussionId },
        data: { upvotes: { increment: dto.vote - before } },
        select: { upvotes: true },
      });
      return { ...discussion, upvotes, changed: dto.vote !== before, isFirst: votes.length === 0 };
    });

    if (result.changed) {
      this.realtime.emitToDiscussion(discussionId, "discussion:vote:changed", {
        discussionId,
        upvotes: result.upvotes,
      });
    }

    // Tell the author only about someone's first vote (avoids spam)
    if (result.isFirst && dto.vote > 0 && result.authorId !== userId) {
      this.notifications
        .emit({
          userId: result.authorId,
          type: "DISCUSSION_UPVOTE",
          title: "Someone upvoted your discussion",
          message: result.title.slice(0, 100),
          data: { discussionId },
        })
        .catch(() => undefined);
    }

    return { ok: true, upvotes: result.upvotes, myVote: dto.vote };
  }
}
