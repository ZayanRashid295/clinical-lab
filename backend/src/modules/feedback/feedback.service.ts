import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { FeedbackStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { RealtimeBus } from "../realtime/realtime.bus";
import { AchievementsService } from "../achievements/achievements.service";
import {
  CreateFeedbackDto,
  CreateFeedbackReplyDto,
  QueryFeedbackDto,
  UpdateFeedbackDto,
} from "./dto/feedback.dto";

const PERSON = { id: true, firstName: true, lastName: true, avatar: true } as const;
const isDone = (status: FeedbackStatus) => status === "RESOLVED" || status === "CLOSED";

@Injectable()
export class FeedbackService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private realtime: RealtimeBus,
    private achievements: AchievementsService
  ) {}

  async create(userId: string, dto: CreateFeedbackDto) {
    const ticket = await this.prisma.feedbackTicket.create({
      data: {
        userId,
        subject: dto.subject,
        body: dto.body,
        category: dto.category,
        priority: dto.priority,
      },
    });

    // Fan out to all active staff so admins know a new ticket arrived
    void this.notifications
      .emitToRoles(
        ["SUPERADMIN", "ADMIN"],
        {
          type: "FEEDBACK_TICKET_CREATED",
          title: `New ${ticket.priority.toLowerCase()} ticket: ${ticket.category.toLowerCase().replace("_", " ")}`,
          message: ticket.subject.slice(0, 120),
          data: { ticketId: ticket.id, category: ticket.category },
        },
        userId
      )
      .catch(() => undefined);

    void this.achievements
      .recordActivity(userId, "FEEDBACK_TICKETS_SUBMITTED", 0)
      .catch(() => undefined);

    return ticket;
  }

  /** Tickets that need work first, the most urgent on top; finished ones at the end. */
  async list(userId: string, query: QueryFeedbackDto, isStaff: boolean) {
    const { search } = query;
    return this.prisma.feedbackTicket.findMany({
      where: {
        ...(!isStaff && { userId }),
        status: query.status,
        ...(search && {
          OR: [
            { subject: { contains: search } },
            { body: { contains: search } },
            ...(isStaff
              ? [
                  { user: { firstName: { contains: search } } },
                  { user: { lastName: { contains: search } } },
                  { user: { email: { contains: search } } },
                ]
              : []),
          ],
        }),
      },
      orderBy: [
        { closedAt: { sort: "desc", nulls: "first" } },
        { priority: "desc" },
        { lastReplyAt: "desc" },
        { id: "asc" },
      ],
      skip: query.skip,
      take: query.take ?? 100,
      include: { user: { select: { ...PERSON, email: isStaff } } },
    });
  }

  async counts(userId: string, isStaff: boolean): Promise<Record<string, number>> {
    const rows = await this.prisma.feedbackTicket.groupBy({
      by: ["status"],
      where: isStaff ? {} : { userId },
      _count: { _all: true },
    });
    return Object.fromEntries(rows.map((row) => [row.status, row._count._all]));
  }

  async findOne(userId: string, id: string, isStaff = false) {
    await this.getAllowed(userId, id, isStaff);
    return this.prisma.feedbackTicket.findUnique({
      where: { id },
      include: {
        user: { select: { ...PERSON, email: isStaff } },
        replies: { orderBy: { createdAt: "asc" }, include: { author: { select: PERSON } } },
      },
    });
  }

  private async getAllowed(userId: string, id: string, isStaff: boolean) {
    const ticket = await this.prisma.feedbackTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundException("Ticket not found");
    if (!isStaff && ticket.userId !== userId) throw new ForbiddenException("Not yours");
    return ticket;
  }

  async update(userId: string, id: string, dto: UpdateFeedbackDto, isStaff = false) {
    const ticket = await this.getAllowed(userId, id, isStaff);
    const status = isStaff ? dto.status : undefined;
    const updated = await this.saveTicket(id, {
      subject: dto.subject,
      body: dto.body,
      category: dto.category,
      priority: dto.priority,
      ...(status && status !== ticket.status && { status, closedAt: isDone(status) ? new Date() : null }),
    });

    if (isDone(updated.status) && updated.status !== ticket.status && ticket.userId !== userId) {
      void this.notifications
        .emit({
          userId: ticket.userId,
          type: "FEEDBACK_REPLY",
          title: `Your ticket was ${updated.status === "RESOLVED" ? "resolved" : "closed"}`,
          message: ticket.subject.slice(0, 80),
          data: { ticketId: id },
        })
        .catch(() => undefined);
    }
    return updated;
  }

  /** Saves the ticket and shows the change to everyone who has it open. */
  private async saveTicket(id: string, data: Prisma.FeedbackTicketUpdateInput) {
    const ticket = await this.prisma.feedbackTicket.update({ where: { id }, data });
    this.realtime.emitToTicket(id, "ticket:updated", { ticketId: id, ticket });
    return ticket;
  }

  async addReply(userId: string, id: string, dto: CreateFeedbackReplyDto, isStaff = false) {
    const ticket = await this.getAllowed(userId, id, isStaff);
    const asSupport = ticket.userId !== userId;
    const reply = await this.prisma.feedbackReply.create({
      data: { ticketId: id, authorId: userId, isStaff: asSupport, body: dto.body },
      include: { author: { select: PERSON } },
    });

    // A reply from the student reopens a finished ticket; a closing word from support doesn't.
    let status: FeedbackStatus;
    if (asSupport) status = isDone(ticket.status) ? ticket.status : "WAITING_USER";
    else status = isDone(ticket.status) || ticket.status === "OPEN" ? "OPEN" : "IN_PROGRESS";
    await this.saveTicket(id, {
      status,
      lastReplyAt: reply.createdAt,
      ...(!isDone(status) && { closedAt: null }),
    });

    this.realtime.emitToTicket(id, "ticket:reply:created", { ticketId: id, reply });

    const message = ticket.subject.slice(0, 80);
    const data = { ticketId: id, replyId: reply.id };
    const notice: Promise<unknown> = asSupport
      ? this.notifications.emit({
          userId: ticket.userId,
          type: "FEEDBACK_REPLY",
          title: "Support replied to your ticket",
          message,
          data,
        })
      : this.notifications.emitToRoles(
          ["SUPERADMIN", "ADMIN"],
          {
            type: "FEEDBACK_USER_REPLY",
            title: isDone(ticket.status) ? "User reopened a ticket" : "User replied on a ticket",
            message,
            data,
          },
          userId
        );
    void notice.catch(() => undefined);

    return reply;
  }
}
