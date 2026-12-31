"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ClipboardList,
  ClipboardCheck,
  CreditCard,
  Flag,
  GraduationCap,
  LifeBuoy,
  Loader2,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Target,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { EmptyState, MUTED, PageHeader, PageShell, SURFACE } from "@/shared/ui/page";
import { useToast } from "@/shared/ui/use-toast";
import { cn } from "@/shared/utils/cn";
import { launchNotificationsService, type AppNotification } from "@/app/services/launch";
import { getApiErrorMessage, toastApiError } from "@/app/services/base/api-http-error";
import { useRealtimeEvent } from "@/app/services/realtime/use-realtime-room";
import { getNotificationRoute } from "@/lib/notifications/notification-routes";
import { plainPreview, timeAgo } from "./discussion-text";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const PAGE_SIZE = 30;
/** The most the server sends at once. */
const MAX_TAKE = 100;

/** Icon and name for each kind of notification, by the start of its type. */
const KINDS: Array<[prefix: string, icon: React.ComponentType<{ className?: string }>, label: string]> = [
  ["DISCUSSION", MessageSquare, "Discussions"],
  ["STUDY_GROUP", Users, "Study groups"],
  ["FEEDBACK", LifeBuoy, "Support"],
  ["QUESTION_REPORT", Flag, "Question reports"],
  ["ACHIEVEMENT", Trophy, "Achievements"],
  ["STREAK", Trophy, "Study streak"],
  ["GOAL", Target, "Goals"],
  ["BILLING", CreditCard, "Billing"],
  ["PAYMENT", CreditCard, "Billing"],
  ["FACULTY", GraduationCap, "Messages"],
  ["ASSIGNMENT", ClipboardList, "Assignments"],
  ["MOCK_EXAM", ClipboardCheck, "Mock exams"],
  ["SECURITY", ShieldAlert, "Security"],
];

export default function NotificationsPage() {
  const { toast } = useToast();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [unread, setUnread] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  /** Only the newest request may fill the list. */
  const latest = useRef(0);
  const shown = useRef(items);
  shown.current = items;

  const fetchPage = useCallback(
    async (skip: number, size = PAGE_SIZE) => {
      // One more than shown tells whether there is a next page.
      const rows = await launchNotificationsService.listMine({ unreadOnly, skip, take: size + 1 });
      return { rows: rows.slice(0, size), more: rows.length > size };
    },
    [unreadOnly]
  );

  /** `quiet` keeps the current list on the page while it is refreshed. */
  const load = useCallback(
    async (quiet = false) => {
      const request = ++latest.current;
      setLoadingMore(false);
      if (!quiet) {
        setItems(null);
        setError(null);
      }
      // The number is an extra; the list works without it.
      launchNotificationsService
        .unreadCount()
        .then((r) => request === latest.current && setUnread(r.count))
        .catch(() => undefined);
      try {
        const size = quiet ? Math.min(Math.max(shown.current?.length ?? 0, PAGE_SIZE), MAX_TAKE - 1) : PAGE_SIZE;
        const { rows, more } = await fetchPage(0, size);
        if (request !== latest.current) return;
        setItems(rows);
        setHasMore(more);
        setError(null);
      } catch (e: unknown) {
        if (request === latest.current && !(quiet && shown.current)) {
          setError(getApiErrorMessage(e, "Couldn’t load your notifications."));
        }
      }
    },
    [fetchPage]
  );

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  // Something arrived, or was read or removed here, in the bell or on another device.
  useRealtimeEvent("notification", () => void load(true));
  useRealtimeEvent("notification:read", () => void load(true));

  useAutoRefresh(() => load(true), { enabled: !loadingMore });

  const loadMore = async () => {
    // A refresh that is still under way knows fewer rows.
    const request = ++latest.current;
    setLoadingMore(true);
    try {
      const { rows, more } = await fetchPage(items?.length ?? 0);
      if (request !== latest.current) return;
      setItems((prev) => {
        const known = new Set(prev?.map((n) => n.id));
        return [...(prev ?? []), ...rows.filter((n) => !known.has(n.id))];
      });
      setHasMore(more);
    } catch (e: unknown) {
      if (request === latest.current) toastApiError(toast, e, "Couldn’t load more notifications");
    } finally {
      if (request === latest.current) setLoadingMore(false);
    }
  };

  const markRead = async (n: AppNotification) => {
    if (n.isRead) return;
    try {
      await launchNotificationsService.markAsRead(n.id);
      setItems((prev) =>
        prev && (unreadOnly ? prev.filter((x) => x.id !== n.id) : prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)))
      );
      void load(true);
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t mark it as read");
    }
  };

  const markAllRead = async () => {
    setMarking(true);
    try {
      await launchNotificationsService.markAllRead();
      await load(true);
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t mark all as read");
    } finally {
      setMarking(false);
    }
  };

  const remove = async (n: AppNotification) => {
    try {
      await launchNotificationsService.remove(n.id);
      setItems((prev) => prev && prev.filter((x) => x.id !== n.id));
      void load(true);
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t delete the notification");
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Notifications"
        icon={Bell}
        description="Answers, messages, assignments, achievements and study reminders."
        actions={
          <Button variant="outline" onClick={markAllRead} disabled={marking || !unread} className="gap-2">
            {marking ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />} Mark all as read
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Show">
        {[false, true].map((only) => (
          <Button
            key={String(only)}
            size="sm"
            variant={unreadOnly === only ? "default" : "outline"}
            aria-pressed={unreadOnly === only}
            onClick={() => setUnreadOnly(only)}
            className="gap-1.5"
          >
            {only ? "Unread" : "All"}
            {only && unread !== null && <span className="text-xs opacity-75">{unread}</span>}
          </Button>
        ))}
      </div>

      {error ? (
        <EmptyState
          icon={RefreshCw}
          title="Your notifications couldn’t be loaded"
          description={error}
          action={<Button onClick={() => void load()}>Try again</Button>}
        />
      ) : !items ? (
        <div className={cn("flex items-center justify-center p-12 text-sm", MUTED)} role="status">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title={unreadOnly ? "You’re all caught up" : "No notifications yet"}
          description={unreadOnly ? "You have read all your notifications." : "New notifications appear here."}
        />
      ) : (
        <>
          <ul className={cn(SURFACE, "divide-y divide-[color:var(--app-border)] overflow-hidden")}>
            {items.map((n) => (
              <NotificationRow key={n.id} notification={n} onRead={() => markRead(n)} onRemove={() => remove(n)} />
            ))}
          </ul>
          {hasMore && (
            <div className="mt-4 flex justify-center">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Show more
              </Button>
            </div>
          )}
        </>
      )}
    </PageShell>
  );
}

function NotificationRow({
  notification: n,
  onRead,
  onRemove,
}: {
  notification: AppNotification;
  onRead: () => void;
  onRemove: () => void;
}) {
  const [, Icon, label] = KINDS.find(([prefix]) => n.type.startsWith(prefix)) ?? ["", Bell, "General"];
  const target = getNotificationRoute(n);
  return (
    <li
      className={cn(
        "relative flex items-start gap-3 p-4 transition-colors focus-within:bg-[color:var(--app-elevated)]",
        target && "hover:bg-[color:var(--app-elevated)]"
      )}
    >
      <span
        className={cn(
          "grid h-9 w-9 shrink-0 place-items-center rounded-lg",
          n.isRead
            ? "bg-[color:var(--app-elevated)] text-[color:var(--app-muted)]"
            : "bg-[rgba(var(--color-primary-500-rgb),0.12)] text-primary-700 dark:text-primary-300"
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className={cn("break-words text-sm leading-snug", n.isRead ? "font-medium" : "font-semibold")}>
          {!n.isRead && (
            <span className="mr-2 inline-block h-2 w-2 rounded-full bg-primary-500 align-middle" role="img" aria-label="Unread" />
          )}
          {target ? (
            // The link covers the whole row.
            <Link href={target} onClick={onRead} className="outline-none after:absolute after:inset-0">
              {n.title}
            </Link>
          ) : (
            n.title
          )}
        </h2>
        <p className={cn("mt-0.5 break-words text-sm", MUTED)}>{plainPreview(n.message)}</p>
        <p className={cn("mt-1 text-xs", MUTED)}>
          {label} · {timeAgo(n.createdAt)}
        </p>
      </div>
      <div className="relative z-10 flex shrink-0 items-center">
        {!n.isRead && (
          <Button variant="ghost" size="icon" onClick={onRead} aria-label={`Mark as read: ${n.title}`} title="Mark as read">
            <Check className="h-4 w-4" />
          </Button>
        )}
        <Button variant="ghost" size="icon" onClick={onRemove} aria-label={`Delete: ${n.title}`} title="Delete">
          <Trash2 className={cn("h-4 w-4", MUTED)} />
        </Button>
      </div>
    </li>
  );
}
