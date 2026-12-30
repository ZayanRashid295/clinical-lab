"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bell, Check, X } from "lucide-react";
import { useRouter } from "next/router";
import {
  emitNotification,
  launchNotificationsService,
  type AppNotification,
} from "@/app/services/launch";
import { getNotificationRoute } from "@/lib/notifications/notification-routes";
import { getSocket } from "@/app/services/realtime/socket";
import { plainPreview } from "@/app/components/Launch/discussion-text";

const POLL_MS = 30_000;

function timeAgo(iso: string): string {
  const d = new Date(iso);
  const sec = Math.max(1, Math.round((Date.now() - d.getTime()) / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h`;
  const day = Math.round(h / 24);
  return `${day}d`;
}

export default function NotificationBell({
  buttonClassName,
}: {
  /** Overrides the bell button colours, e.g. on the coloured top bar. */
  buttonClassName?: string;
} = {}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const fetchCount = async () => {
    try {
      const r = await launchNotificationsService.unreadCount();
      setUnread(r.count);
    } catch {
      // swallow — auth may not be ready yet
    }
  };

  const fetchList = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const list = await launchNotificationsService.listMine({ take: 20 });
      setItems(Array.isArray(list) ? list : []);
    } catch {
      setItems([]);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCount();

    // New notifications arrive over the socket. While it is not connected, the
    // count is checked every 30 seconds instead.
    let pollId: number | undefined;

    const startPolling = () => {
      if (pollId !== undefined) return;
      pollId = window.setInterval(fetchCount, POLL_MS);
    };
    const stopPolling = () => {
      window.clearInterval(pollId);
      pollId = undefined;
    };

    const onIncoming = (n: any) => {
      if (!n?.id) return;
      setItems((prev) => {
        if (prev.some((x) => x.id === n.id)) return prev;
        return [n, ...prev].slice(0, 50);
      });
      setUnread((u) => u + (n.isRead ? 0 : 1));
      emitNotification(n);
    };
    const onConnect = () => {
      stopPolling();
      // Picks up anything that arrived while the socket was not connected.
      fetchCount();
    };

    const socket = getSocket();
    if (!socket?.connected) startPolling();
    socket?.on("notification", onIncoming);
    // Read or removed elsewhere, e.g. on the notifications page
    socket?.on("notification:read", fetchCount);
    socket?.on("connect", onConnect);
    socket?.on("disconnect", startPolling);

    return () => {
      socket?.off("notification", onIncoming);
      socket?.off("notification:read", fetchCount);
      socket?.off("connect", onConnect);
      socket?.off("disconnect", startPolling);
      stopPolling();
    };
  }, []);

  useEffect(() => {
    if (open) fetchList();
  }, [open]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  const onMarkRead = async (id: string) => {
    try {
      await launchNotificationsService.markAsRead(id);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnread((u) => Math.max(0, u - 1));
    } catch {
      // ignore
    }
  };

  const onMarkAll = async () => {
    try {
      await launchNotificationsService.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnread(0);
    } catch {
      // ignore
    }
  };

  const onDelete = async (id: string) => {
    try {
      await launchNotificationsService.remove(id);
      setItems((prev) => prev.filter((n) => n.id !== id));
      fetchCount();
    } catch {
      // ignore
    }
  };

  const onItemClick = async (n: AppNotification) => {
    if (!n.isRead) onMarkRead(n.id);
    const target = getNotificationRoute(n);
    if (target) router.push(target);
    setOpen(false);
  };

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`relative h-9 w-9 inline-flex items-center justify-center rounded-md transition-colors ${
          buttonClassName ??
          "text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800"
        }`}
        title="Notifications"
        aria-label="Notifications"
      >
        <Bell size={18} className="sm:w-5 sm:h-5" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 rounded-full bg-rose-600 text-white text-[10px] leading-none min-w-[18px] h-[18px] px-1 flex items-center justify-center font-semibold shadow-sm ring-2 ring-white dark:ring-zinc-950">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-2 top-14 mt-2 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-[420px] bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/40">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</p>
              {unread > 0 && (
                <p className="text-xs text-muted-foreground">
                  {unread} unread
                </p>
              )}
            </div>
            <div className="flex items-center gap-1">
              {unread > 0 && (
                <button
                  onClick={onMarkAll}
                  className="text-xs font-medium text-primary-700 dark:text-primary-300 hover:underline px-2 py-1"
                >
                  Mark all read
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500"
                aria-label="Close"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800">
            {loading ? (
              <div className="p-6 text-sm text-muted-foreground text-center">
                Loading…
              </div>
            ) : failed ? (
              <div className="p-8 text-center text-sm text-muted-foreground" role="alert">
                Couldn&apos;t load your notifications.
                <button onClick={fetchList} className="mt-2 block w-full font-medium text-primary-700 hover:underline dark:text-primary-300">
                  Try again
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                <Bell className="mx-auto mb-2 text-slate-300 dark:text-zinc-700" size={26} />
                You&apos;re all caught up.
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={`group px-4 py-3 cursor-pointer transition-colors ${
                    n.isRead
                      ? "bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800/60"
                      : "bg-[rgba(var(--color-primary-500-rgb),0.07)] hover:bg-[rgba(var(--color-primary-500-rgb),0.12)] dark:bg-[rgba(var(--color-primary-500-rgb),0.12)] dark:hover:bg-[rgba(var(--color-primary-500-rgb),0.18)]"
                  }`}
                  onClick={() => onItemClick(n)}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="mt-1 w-2 h-2 rounded-full bg-primary-500"
                      style={{ visibility: n.isRead ? "hidden" : "visible" }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {n.title}
                        </p>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {timeAgo(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-zinc-300 line-clamp-2 mt-0.5">
                        {plainPreview(n.message)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                      {!n.isRead && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onMarkRead(n.id);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-primary-700 dark:hover:text-primary-300 hover:bg-[rgba(var(--color-primary-500-rgb),0.12)]"
                          title="Mark as read"
                          aria-label={`Mark as read: ${n.title}`}
                        >
                          <Check size={14} />
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(n.id);
                        }}
                        className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Delete"
                        aria-label={`Delete: ${n.title}`}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <button
            onClick={() => {
              router.push("/notifications");
              setOpen(false);
            }}
            className="w-full text-center py-2.5 text-xs font-medium text-primary-700 dark:text-primary-300 hover:bg-slate-50 dark:hover:bg-zinc-800 border-t border-slate-100 dark:border-zinc-800"
          >
            View all notifications
          </button>
        </div>
      )}
    </div>
  );
}
