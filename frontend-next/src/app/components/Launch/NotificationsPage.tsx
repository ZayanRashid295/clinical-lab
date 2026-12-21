"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import {
  Card,
  CardContent,
} from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import {
  BellOff,
  Check,
  CheckCheck,
  Trash2,
  Loader2,
  MessageSquare,
  Users,
  LifeBuoy,
  Flag,
  Sparkles,
  Target,
  Trophy,
  CreditCard,
  ShieldAlert,
  GraduationCap,
  ClipboardList,
} from "lucide-react";
import {
  launchNotificationsService,
  type AppNotification,
} from "@/app/services/launch";
import { useToast } from "@/shared/ui/use-toast";
import { toastApiError } from "@/app/services/base/api-http-error";
import { useRealtimeEvent } from "@/app/services/realtime/use-realtime-room";
import { MarkdownContent } from "@/shared/components/MarkdownContent/MarkdownContent";
import { getNotificationRoute } from "@/lib/notifications/notification-routes";

function timeAgo(iso: string): string {
  const d = new Date(iso);
  const sec = Math.max(1, Math.round((Date.now() - d.getTime()) / 1000));
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  const day = Math.round(h / 24);
  return `${day}d ago`;
}

export default function NotificationsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [acting, setActing] = useState(false);

  const load = async (unreadOnly = false) => {
    setLoading(true);
    try {
      const list = await launchNotificationsService.listMine({
        unreadOnly,
        take: 100,
      });
      setItems(Array.isArray(list) ? list : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(filter === "unread");
  }, [filter]);

  // Live updates from socket.io (notifications are emitted to user room)
  useRealtimeEvent<AppNotification>("notification", (n) => {
    if (!n?.id) return;
    // If we're filtering unread-only and this arrives as read, ignore.
    if (filter === "unread" && n.isRead) return;
    setItems((prev) => {
      if (prev.some((x) => x.id === n.id)) return prev;
      return [n, ...prev].slice(0, 200);
    });
  });

  const onMarkAll = async () => {
    setActing(true);
    try {
      await launchNotificationsService.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (e) {
      toastApiError(toast, e, "Couldn’t mark all read");
    } finally {
      setActing(false);
    }
  };

  const onMark = async (id: string) => {
    try {
      await launchNotificationsService.markAsRead(id);
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
    } catch (e) {
      toastApiError(toast, e, "Couldn’t update notification");
    }
  };

  const onDelete = async (id: string) => {
    try {
      await launchNotificationsService.remove(id);
      setItems((prev) => prev.filter((n) => n.id !== id));
    } catch (e) {
      toastApiError(toast, e, "Couldn’t remove notification");
    }
  };

  const onClick = (n: AppNotification) => {
    if (!n.isRead) onMark(n.id).catch(() => undefined);
    const target = getNotificationRoute(n);
    if (target) router.push(target);
  };

  const unread = items.filter((n) => !n.isRead).length;

  return (
    <div className="min-h-full w-full bg-[color:var(--app-bg)] px-4 pb-12 pt-6 text-[color:var(--app-text)] sm:px-6 lg:px-8 lg:pt-8">
     <div className="mx-auto w-full max-w-4xl space-y-4">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="mt-1 text-sm text-[color:var(--app-muted)]">
            {unread > 0 ? `${unread} unread` : "You're all caught up"} · assignments, messages,
            achievements and study reminders.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-1" role="tablist">
            {(["all", "unread"] as const).map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={
                  "rounded-md px-3 py-1 text-sm font-medium transition-colors " +
                  (filter === f
                    ? "bg-[color:var(--app-elevated)] text-[color:var(--app-text)] ring-1 ring-[color:var(--app-border)] dark:bg-white/10"
                    : "text-[color:var(--app-muted)] hover:text-[color:var(--app-text)]")
                }
              >
                {f === "all" ? "All" : `Unread${unread > 0 ? ` (${unread})` : ""}`}
              </button>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={onMarkAll}
            disabled={acting || unread === 0}
          >
            <CheckCheck className="h-4 w-4 mr-1" /> Mark all read
          </Button>
        </div>
      </div>

      <div>
        <Card className="w-full gap-0 overflow-hidden py-0">
          <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center p-12 text-muted-foreground">
              <Loader2 className="animate-spin mr-2" /> Loading…
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <BellOff className="mx-auto mb-3 text-gray-300" size={36} />
              <p className="font-medium">You&apos;re all caught up.</p>
              <p className="text-xs">New notifications will appear here.</p>
            </div>
          ) : (
            <div className="divide-y divide-[color:var(--app-border)]">
              {items.map((n) => (
                <div
                  key={n.id}
                  onClick={() => onClick(n)}
                  className="group relative cursor-pointer px-5 py-3.5 transition-colors hover:bg-[color:var(--app-elevated)] dark:hover:bg-white/5"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5">
                      <div
                        className={
                          "flex h-9 w-9 items-center justify-center rounded-lg " +
                          (n.isRead
                            ? "bg-[color:var(--app-elevated)] text-[color:var(--app-muted)] dark:bg-white/5"
                            : "bg-[rgba(var(--color-primary-500-rgb),0.12)] text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]")
                        }
                      >
                        {(() => {
                          const t = n.type;
                          const cls = "h-4 w-4";
                          if (t.startsWith("DISCUSSION")) return <MessageSquare className={cls} />;
                          if (t.startsWith("STUDY_GROUP")) return <Users className={cls} />;
                          if (t.startsWith("FEEDBACK")) return <LifeBuoy className={cls} />;
                          if (t.startsWith("QUESTION_REPORT")) return <Flag className={cls} />;
                          if (t.startsWith("ACHIEVEMENT") || t.startsWith("STREAK"))
                            return <Trophy className={cls} />;
                          if (t.startsWith("GOAL")) return <Target className={cls} />;
                          if (t.startsWith("SUBSCRIPTION")) return <CreditCard className={cls} />;
                          if (t === "FACULTY_MESSAGE") return <GraduationCap className={cls} />;
                          if (t === "ASSIGNMENT_PUBLISHED" || t === "ASSIGNMENT_DUE")
                            return <ClipboardList className={cls} />;
                          if (t.includes("SECURITY")) return <ShieldAlert className={cls} />;
                          return <Sparkles className={cls} />;
                        })()}
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <p
                          className={
                            "flex min-w-0 items-center gap-2 text-sm " +
                            (n.isRead ? "font-medium" : "font-semibold")
                          }
                        >
                          {!n.isRead && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-[color:var(--color-primary-500)]"
                              aria-label="Unread"
                            />
                          )}
                          {n.title}
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs text-[color:var(--app-muted)]">
                            {typeLabel(n.type)} ·
                          </span>
                          <span className="text-xs text-[color:var(--app-muted)]">
                            {timeAgo(n.createdAt)}
                          </span>
                        </div>
                      </div>
                      <div className="text-sm text-muted-foreground mt-0.5">
                        <MarkdownContent variant="muted">{n.message}</MarkdownContent>
                      </div>
                    </div>
                    <div className="absolute right-3 top-3 hidden items-center gap-1 rounded-lg border border-[color:var(--app-border)] bg-[color:var(--app-surface)] group-hover:flex">
                      {!n.isRead && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMark(n.id);
                          }}
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(n.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          </CardContent>
        </Card>

      </div>
     </div>
    </div>
  );
}

/** "STREAK_RISK" -> "Streak risk" */
function typeLabel(type: string): string {
  const t = type.replace(/_/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
