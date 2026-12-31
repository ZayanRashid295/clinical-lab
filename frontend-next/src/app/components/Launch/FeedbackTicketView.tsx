"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LifeBuoy, Loader2, RefreshCw, Send } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { EmptyState, MUTED, PageShell, SURFACE } from "@/shared/ui/page";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { useToast } from "@/shared/ui/use-toast";
import { authService } from "@/shared";
import { MessageBubble } from "@/shared/components/Common/MessageBubble";
import { displayName } from "@/shared/components/Common/UserIdentity";
import { cn } from "@/shared/utils/cn";
import {
  feedbackService,
  onNotification,
  type FeedbackPriority,
  type FeedbackReply,
  type FeedbackStatus,
  type FeedbackTicketDetail,
} from "@/app/services/launch";
import {
  ApiHttpError,
  getApiErrorMessage,
  toastApiError,
} from "@/app/services/base/api-http-error";
import { useRealtimeRoom } from "@/app/services/realtime/use-realtime-room";
import {
  CATEGORY_LABELS,
  isSupport,
  MAX_TICKET_TEXT,
  PRIORITY_LABELS,
  STATUS_COLORS,
  statusLabel,
  STATUSES,
} from "./feedback-options";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const NEAR_BOTTOM_PX = 120;

const messageTime = (iso: string) =>
  new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

export function FeedbackTicketView({ id }: { id: string }) {
  const { toast } = useToast();
  const [t, setT] = useState<FeedbackTicketDetail | null>(null);
  const [problem, setProblem] = useState<"gone" | { message: string } | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const loaded = useRef(false);
  /** Counts changes made here, so that an answer asked for before them is not shown. */
  const changes = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const toBottom = useRef(false);
  const meId = authService.getCurrentUser()?.id;

  /** The first load shows a spinner; later ones refresh what is on the page. */
  const load = useCallback(async () => {
    if (!loaded.current) setProblem(null);
    const before = changes.current;
    try {
      const ticket = await feedbackService.findOne(id);
      if (loaded.current && before !== changes.current) return;
      // A ticket without answers starts at its text, a conversation at its end.
      if (!loaded.current) toBottom.current = ticket.replies.length > 0;
      loaded.current = true;
      setT(ticket);
    } catch (e: unknown) {
      // Someone else's ticket is as good as none.
      if (ApiHttpError.is(e) && (e.status === 404 || e.status === 403)) setProblem("gone");
      else if (!loaded.current) {
        setProblem({ message: getApiErrorMessage(e, "Couldn’t load the ticket.") });
      }
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(load, { every: 60_000 });

  // Also covers a lost live connection
  useEffect(
    () =>
      onNotification((n) => {
        if ((n.data as { ticketId?: string } | null)?.ticketId === id) void load();
      }),
    [id, load]
  );

  const showReply = (reply: FeedbackReply) => {
    changes.current++;
    const el = scrollRef.current;
    toBottom.current =
      reply.authorId === meId ||
      !el ||
      el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    setT((prev) =>
      prev && !prev.replies.some((r) => r.id === reply.id)
        ? { ...prev, replies: [...prev.replies, reply] }
        : prev
    );
  };

  useRealtimeRoom("ticket", id, {
    // Back after a lost connection: fetch what was missed
    connect: () => loaded.current && void load(),
    "ticket:reply:created": (p) => p?.reply && showReply(p.reply),
    "ticket:updated": (p) => {
      if (!p?.ticket) return;
      changes.current++;
      setT((prev) => (prev ? { ...prev, ...p.ticket } : prev));
    },
  });

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && toBottom.current) {
      el.scrollTop = el.scrollHeight;
      toBottom.current = false;
    }
  }, [t]);

  if (problem || !t) {
    return (
      <PageShell>
        <Link
          href="/feedback"
          className={cn("mb-4 inline-flex items-center gap-2 text-sm font-medium hover:underline", MUTED)}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to tickets
        </Link>
        {problem === "gone" ? (
          <EmptyState
            icon={LifeBuoy}
            title="Ticket not found"
            description="Check that the link is complete and that you use the right account."
          />
        ) : problem ? (
          <EmptyState
            icon={RefreshCw}
            title="The ticket couldn’t be loaded"
            description={problem.message}
            action={<Button onClick={load}>Try again</Button>}
          />
        ) : (
          <div className={cn("flex items-center justify-center p-12 text-sm", MUTED)} role="status">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…
          </div>
        )}
      </PageShell>
    );
  }

  const mine = t.userId === meId;
  const support = isSupport();
  const done = t.status === "RESOLVED" || t.status === "CLOSED";

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      showReply(await feedbackService.reply(id, text));
      setText("");
      // The reply can change the status, also without a live connection.
      void load();
    } catch (err: unknown) {
      toastApiError(toast, err, "Couldn’t send the reply");
    } finally {
      setSending(false);
    }
  };

  const change = async (payload: { status?: FeedbackStatus; priority?: FeedbackPriority }) => {
    setSaving(true);
    try {
      const saved = await feedbackService.update(id, payload);
      setT((prev) => (prev ? { ...prev, ...saved } : prev));
    } catch (err: unknown) {
      toastApiError(toast, err, "Couldn’t change the ticket");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-[calc(100dvh-85px)] min-h-[360px] w-full flex-col gap-3 text-[color:var(--app-text)] sm:px-4 lg:px-6 lg:py-3">
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 sm:gap-x-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/feedback" aria-label="Back to tickets">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-base font-semibold leading-tight sm:text-lg">{t.subject}</h1>
          <p className={cn("truncate text-xs", MUTED)}>
            {support && !mine && `${displayName(t.user, t.userId)} · `}
            {CATEGORY_LABELS[t.category]}
            {!support && ` · ${PRIORITY_LABELS[t.priority]} priority`}
          </p>
        </div>
        {support ? (
          <div className="flex w-full gap-2 sm:w-auto">
            <Select
              value={t.status}
              disabled={saving}
              onValueChange={(status) => void change({ status: status as FeedbackStatus })}
            >
              <SelectTrigger aria-label="Status" className="h-9 min-w-0 flex-1 sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {statusLabel(s, true)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={t.priority}
              disabled={saving}
              onValueChange={(priority) => void change({ priority: priority as FeedbackPriority })}
            >
              <SelectTrigger aria-label="Priority" className="h-9 min-w-0 flex-1 sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PRIORITY_LABELS) as FeedbackPriority[]).map((p) => (
                  <SelectItem key={p} value={p}>
                    {PRIORITY_LABELS[p]} priority
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <Badge className={cn("shrink-0", STATUS_COLORS[t.status])}>{statusLabel(t.status, false)}</Badge>
        )}
      </header>

      <section className={cn(SURFACE, "flex min-h-0 flex-1 flex-col overflow-hidden")} aria-label="Conversation">
        <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-4">
          <MessageBubble
            mine={mine}
            user={t.user}
            fallbackUserId={t.userId}
            timestamp={messageTime(t.createdAt)}
            className="[overflow-wrap:anywhere]"
          >
            {t.body}
          </MessageBubble>
          {t.replies.map((r) => (
            <MessageBubble
              key={r.id}
              mine={r.authorId === meId}
              user={r.author}
              fallbackUserId={r.authorId}
              timestamp={messageTime(r.createdAt)}
              roleBadge={
                r.isStaff && (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                    Support
                  </span>
                )
              }
              className="[overflow-wrap:anywhere]"
            >
              {r.body}
            </MessageBubble>
          ))}
        </div>

        <form onSubmit={send} className="shrink-0 border-t border-[color:var(--app-border)] p-3">
          {done && (
            <p className={cn("mb-2 text-sm", MUTED)}>
              This ticket is {t.status === "RESOLVED" ? "resolved" : "closed"}.
              {mine ? " A reply opens it again." : " A reply from you leaves it that way."}
            </p>
          )}
          <div className="flex items-end gap-2">
            <Textarea
              aria-label="Reply"
              placeholder={mine ? "Write a reply…" : "Reply as support…"}
              rows={2}
              value={text}
              maxLength={MAX_TICKET_TEXT}
              className="max-h-40 min-h-[52px] flex-1 resize-none"
              onChange={(e) => setText(e.target.value)}
            />
            <Button
              type="submit"
              aria-label="Send reply"
              disabled={!text.trim() || sending}
              className="h-[52px] px-4"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
