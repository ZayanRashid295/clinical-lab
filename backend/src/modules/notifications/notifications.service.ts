import { Injectable, NotFoundException } from "@nestjs/common";
import { NotificationType, Prisma } from "@prisma/client";
import { Observable, Subject } from "rxjs";
import { tokenMatchesPassword } from "../../common/utils/password-stamp.util";
import { PrismaService } from "../../common/prisma/prisma.service";
import { RealtimeBus } from "../realtime/realtime.bus";

interface CreateNotificationInput {
  userId: string;
  title: string;
  message: string;
  type?: NotificationType;
  data?: Record<string, any>;
}

const MAX_TITLE = 100;
const MAX_MESSAGE = 191; // what the database column holds

/** Cuts a text that is too long, so that the notification still arrives. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  // Don't leave half of an emoji at the end.
  return `${text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, "")}…`;
}

export interface NotificationStreamEvent {
  type: "notification" | "ping";
  data: any;
}

@Injectable()
export class NotificationsService {
  constructor(
    private prisma: PrismaService,
    private realtime: RealtimeBus
  ) {}

  /** The live stream checks its own token: the account is active and the password unchanged. */
  async mayListen(userId: string, payload: { pv?: unknown }): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true, password: true },
    });
    return !!user?.isActive && tokenMatchesPassword(payload, user.password);
  }

  /**
   * Per-user RxJS subject used by the SSE endpoint to push live
   * notifications to connected clients.
   */
  private streams = new Map<string, Subject<NotificationStreamEvent>>();

  private getStream(userId: string): Subject<NotificationStreamEvent> {
    let s = this.streams.get(userId);
    if (!s) {
      s = new Subject<NotificationStreamEvent>();
      this.streams.set(userId, s);
    }
    return s;
  }

  /**
   * Subscribe to live notifications for a user. Used by the SSE controller.
   * The returned observable emits every notification persisted via `create()`.
   */
  stream(userId: string): Observable<NotificationStreamEvent> {
    return this.getStream(userId).asObservable();
  }

  /**
   * Called from controller when an SSE connection closes so we don't
   * leak subjects for users that have disconnected.
   */
  releaseStreamIfIdle(userId: string): void {
    const s = this.streams.get(userId);
    if (s && (s as any).observers?.length === 0) {
      s.complete();
      this.streams.delete(userId);
    }
  }

  async create(createNotificationDto: CreateNotificationInput) {
    if (!createNotificationDto.userId) {
      throw new Error("User ID is required");
    }
    if (!createNotificationDto.title) {
      throw new Error("Title is required");
    }
    if (!createNotificationDto.message) {
      throw new Error("Message is required");
    }

    const created = await this.prisma.notification.create({
      data: {
        userId: createNotificationDto.userId,
        title: shorten(createNotificationDto.title, MAX_TITLE),
        message: shorten(createNotificationDto.message, MAX_MESSAGE),
        type: createNotificationDto.type ?? "GENERAL",
        data: (createNotificationDto.data as Prisma.InputJsonValue) ?? undefined,
      },
    });

    // Push to any live SSE subscribers for this user
    const stream = this.streams.get(created.userId);
    if (stream) {
      stream.next({ type: "notification", data: created });
    }

    // Push to any live socket.io subscribers for this user
    this.realtime.emitToUser(created.userId, "notification", created);

    return created;
  }

  /**
   * Convenience helper for other modules to emit an in-app notification
   * without throwing on validation. Best-effort.
   */
  async emit(input: CreateNotificationInput): Promise<void> {
    try {
      await this.create(input);
    } catch (e) {
      console.error("Failed to emit notification:", (e as Error)?.message);
    }
  }

  /** For reminders: a new one takes the place of the user's older ones of the same type. */
  async replace(input: CreateNotificationInput & { type: NotificationType }): Promise<void> {
    await this.prisma.notification.deleteMany({ where: { userId: input.userId, type: input.type } });
    await this.emit(input);
    this.tellChanged(input.userId);
  }

  /** Lets the bell and the page of a user catch up after something was read or removed. */
  private tellChanged(userId: string, count = 1) {
    if (count > 0) this.realtime.emitToUser(userId, "notification:read", { count });
  }

  /**
   * Fan a single payload out to many recipients. Each recipient gets their
   * own row (and SSE push). Failures for individual users are swallowed so
   * one bad write can't block the rest.
   */
  async emitMany(
    userIds: string[],
    input: Omit<CreateNotificationInput, "userId">
  ): Promise<{ delivered: number }> {
    const unique = Array.from(new Set(userIds.filter(Boolean)));
    let delivered = 0;
    await Promise.all(
      unique.map(async (userId) => {
        try {
          await this.create({ ...input, userId });
          delivered++;
        } catch (e) {
          console.error(
            `emitMany failed for user ${userId}:`,
            (e as Error)?.message
          );
        }
      })
    );
    return { delivered };
  }

  /**
   * Look up active users with any of the given role names and fan out a
   * single payload. Useful for alerts that should land in every admin's
   * inbox (new ticket, new report, etc.).
   *
   * `excludeUserId` skips the actor so they don't notify themselves.
   */
  async emitToRoles(
    roleNames: string[],
    input: Omit<CreateNotificationInput, "userId">,
    excludeUserId?: string
  ): Promise<{ delivered: number }> {
    const upper = roleNames.map((r) => r.toUpperCase());
    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
        roles: { some: { role: { name: { in: upper } } } },
      },
      select: { id: true },
    });
    return this.emitMany(
      users.map((u) => u.id),
      input
    );
  }

  async findAll() {
    // Everybody's notifications: only the newest, the table keeps growing.
    return this.prisma.notification.findMany({
      orderBy: { createdAt: "desc" },
      take: 500,
    });
  }

  async findByUser(
    userId: string,
    opts: { skip?: number; take?: number; unreadOnly?: boolean } = {}
  ) {
    return this.prisma.notification.findMany({
      where: {
        userId,
        ...(opts.unreadOnly ? { isRead: false } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: opts.skip,
      take: opts.take ?? 50,
    });
  }

  async getUnreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: { userId, isRead: false },
    });
  }

  /** ownerUserId set: only that user's notification may be changed. */
  private async assertOwned(id: string, ownerUserId?: string) {
    if (!ownerUserId) return;
    const found = await this.prisma.notification.findFirst({
      where: { id, userId: ownerUserId },
      select: { id: true },
    });
    if (!found) throw new NotFoundException("Notification not found");
  }

  async markAsRead(id: string, ownerUserId?: string) {
    await this.assertOwned(id, ownerUserId);
    const read = await this.prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
    this.tellChanged(read.userId);
    return read;
  }

  async markAllAsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    this.tellChanged(userId, result.count);
    return { count: result.count };
  }

  /** Users who still have an unread notification of this type about a study group. */
  async findUnreadForGroup(groupId: string, type: NotificationType): Promise<Set<string>> {
    const rows = await this.prisma.notification.findMany({
      where: { type, isRead: false, data: { path: "$.groupId", equals: groupId } },
      select: { userId: true },
    });
    return new Set(rows.map((r) => r.userId));
  }

  /** Marks what a user was told about a study group as read and updates their bell. */
  async markGroupAsRead(userId: string, groupId: string) {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, isRead: false, data: { path: "$.groupId", equals: groupId } },
      data: { isRead: true, readAt: new Date() },
    });
    this.tellChanged(userId, count);
    return { count };
  }

  async remove(id: string, ownerUserId?: string) {
    await this.assertOwned(id, ownerUserId);
    const removed = await this.prisma.notification.delete({ where: { id } });
    this.tellChanged(removed.userId);
    return { message: "Notification deleted" };
  }
}
