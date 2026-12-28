"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Pin,
  RefreshCw,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Unlock,
} from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Label } from "@/shared/ui/label";
import { EmptyState, MUTED, PageShell, SURFACE } from "@/shared/ui/page";
import { Textarea } from "@/shared/ui/textarea";
import { useToast } from "@/shared/ui/use-toast";
import { authService } from "@/shared";
import { UserIdentity } from "@/shared/components/Common/UserIdentity";
import { MarkdownContent } from "@/shared/components/MarkdownContent/MarkdownContent";
import { cn } from "@/shared/utils/cn";
import {
  discussionsService,
  onNotification,
  type DiscussionReply,
  type DiscussionWithReplies,
} from "@/app/services/launch";
import {
  ApiHttpError,
  getApiErrorMessage,
  toastApiError,
} from "@/app/services/base/api-http-error";
import { useRealtimeRoom } from "@/app/services/realtime/use-realtime-room";
import {
  DeleteDialog,
  DiscussionFormDialog,
  EditReplyDialog,
  type DiscussionDraft,
} from "./DiscussionDialogs";
import { categoryLabel, isModerator, MAX_BODY, replyCountLabel, timeAgo } from "./discussion-text";

type Action = {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
  danger?: boolean;
};

type OpenDialog =
  | { kind: "edit"; value: DiscussionDraft }
  | { kind: "delete" }
  | { kind: "editReply"; reply: DiscussionReply }
  | { kind: "deleteReply"; id: string };

const withReplies = (d: DiscussionWithReplies, replies: DiscussionReply[]) => ({
  ...d,
  replies,
  replyCount: replies.length,
});

const addReply = (d: DiscussionWithReplies, reply: DiscussionReply) =>
  withReplies(d, [...d.replies.filter((r) => r.id !== reply.id), reply]);

/** A discussion has one answer, so a newly marked reply takes the mark from the others. */
const changeReply = (d: DiscussionWithReplies, reply: DiscussionReply) =>
  withReplies(
    d,
    d.replies.map((r) =>
      r.id === reply.id ? { ...r, ...reply } : reply.isAnswer ? { ...r, isAnswer: false } : r
    )
  );

const dropReply = (d: DiscussionWithReplies, id: string) =>
  withReplies(d, d.replies.filter((r) => r.id !== id));

export function DiscussionDetail({ id }: { id: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [d, setD] = useState<DiscussionWithReplies | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [posting, setPosting] = useState(false);
  const [voting, setVoting] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const loaded = useRef(false);
  const meId = authService.getCurrentUser()?.id;
  const moderator = isModerator();

  const update = (change: (prev: DiscussionWithReplies) => DiscussionWithReplies) =>
    setD((prev) => (prev ? change(prev) : prev));

  /** The first load shows a spinner; later ones refresh what is on the page. */
  const load = useCallback(async () => {
    if (!loaded.current) setLoading(true);
    setError(null);
    try {
      setD(await discussionsService.findOne(id));
      loaded.current = true;
    } catch (e: unknown) {
      if (ApiHttpError.is(e) && e.status === 404) setGone(true);
      else if (!loaded.current) setError(getApiErrorMessage(e, "Couldn’t load the discussion."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(
    () =>
      onNotification((n) => {
        if ((n.data as { discussionId?: string } | null)?.discussionId === id) void load();
      }),
    [id, load]
  );

  // Changes by others show up at once
  useRealtimeRoom("discussion", id, {
    "discussion:reply:created": (p) => p?.reply && update((prev) => addReply(prev, p.reply)),
    "discussion:reply:updated": (p) => p?.reply && update((prev) => changeReply(prev, p.reply)),
    "discussion:reply:deleted": (p) => p?.replyId && update((prev) => dropReply(prev, p.replyId)),
    "discussion:updated": (p) => p?.changes && update((prev) => ({ ...prev, ...p.changes })),
    "discussion:deleted": (p) => p?.discussionId === id && setGone(true),
    "discussion:vote:changed": (p) =>
      typeof p?.upvotes === "number" && update((prev) => ({ ...prev, upvotes: p.upvotes })),
  });

  const back = (
    <Link
      href="/discussions"
      className={cn("mb-4 inline-flex items-center gap-2 text-sm font-medium hover:underline", MUTED)}
    >
      <ArrowLeft className="h-4 w-4" aria-hidden /> Back to discussions
    </Link>
  );

  if (gone || !d) {
    return (
      <PageShell>
        {back}
        {gone ? (
          <EmptyState
            icon={MessageSquare}
            title="Discussion not found"
            description="It may have been deleted."
          />
        ) : loading ? (
          <div className={cn("flex items-center justify-center p-12 text-sm", MUTED)} role="status">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…
          </div>
        ) : (
          <EmptyState
            icon={RefreshCw}
            title="The discussion couldn’t be loaded"
            description={error}
            action={<Button onClick={load}>Try again</Button>}
          />
        )}
      </PageShell>
    );
  }

  const mine = d.authorId === meId;
  const canWrite = !d.isClosed || moderator;
  const canMarkAnswer = mine || moderator;
  const answer = d.replies.find((r) => r.isAnswer);

  const vote = async (value: 1 | -1) => {
    setVoting(true);
    try {
      // A second click on the same thumb takes the vote back.
      const { upvotes, myVote } = await discussionsService.vote(id, d.myVote === value ? 0 : value);
      update((prev) => ({ ...prev, upvotes, myVote }));
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t update your vote");
    } finally {
      setVoting(false);
    }
  };

  const postReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || posting) return;
    setPosting(true);
    try {
      const reply = await discussionsService.reply(id, replyText);
      update((prev) => addReply(prev, reply));
      setReplyText("");
    } catch (err: unknown) {
      toastApiError(toast, err, "Couldn’t post your reply");
    } finally {
      setPosting(false);
    }
  };

  const change = async (changes: { pinned?: boolean; isClosed?: boolean }) => {
    try {
      const saved = await discussionsService.update(id, changes);
      update((prev) => ({ ...prev, ...saved }));
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t change the discussion");
    }
  };

  const markAnswer = async (reply: DiscussionReply) => {
    try {
      const saved = await discussionsService.updateReply(id, reply.id, { isAnswer: !reply.isAnswer });
      update((prev) => changeReply(prev, saved));
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t mark the answer");
    }
  };

  const actions: Action[] = [];
  if (mine && canWrite) {
    actions.push({
      label: "Edit",
      icon: Pencil,
      run: () =>
        setDialog({ kind: "edit", value: { title: d.title, body: d.body, context: d.context } }),
    });
  }
  if (moderator) {
    actions.push(
      { label: d.pinned ? "Unpin" : "Pin to top", icon: Pin, run: () => void change({ pinned: !d.pinned }) },
      {
        label: d.isClosed ? "Reopen" : "Close for replies",
        icon: d.isClosed ? Unlock : Lock,
        run: () => void change({ isClosed: !d.isClosed }),
      }
    );
  }
  if (mine || moderator) {
    actions.push({ label: "Delete", icon: Trash2, danger: true, run: () => setDialog({ kind: "delete" }) });
  }

  const replyActions = (reply: DiscussionReply): Action[] => {
    const own = reply.authorId === meId;
    const list: Action[] = [];
    if (own && canWrite) {
      list.push({ label: "Edit", icon: Pencil, run: () => setDialog({ kind: "editReply", reply }) });
    }
    if (own || moderator) {
      list.push({
        label: "Delete",
        icon: Trash2,
        danger: true,
        run: () => setDialog({ kind: "deleteReply", id: reply.id }),
      });
    }
    return list;
  };

  return (
    <PageShell>
      <div className="mx-auto max-w-4xl">
        {back}

        <article className={cn(SURFACE, "p-4 sm:p-6")}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                {d.pinned && (
                  <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                    <Pin className="mr-1 h-3 w-3" aria-hidden /> Pinned
                  </Badge>
                )}
                {d.isClosed && (
                  <Badge variant="outline">
                    <Lock className="mr-1 h-3 w-3" aria-hidden /> Closed
                  </Badge>
                )}
                <Badge variant="outline">{categoryLabel(d.context)}</Badge>
              </div>
              <h1 className="break-words text-xl font-semibold tracking-tight sm:text-2xl">{d.title}</h1>
            </div>
            <ActionMenu label="Discussion options" actions={actions} />
          </div>

          <UserIdentity
            className="mt-3"
            user={d.author}
            fallbackId={d.authorId}
            subtitle={`Posted ${timeAgo(d.createdAt)}`}
          />

          <div className="mt-4 break-words text-sm">
            <MarkdownContent>{d.body}</MarkdownContent>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[color:var(--app-border)] pt-4">
            <VoteButton label="Upvote" icon={ThumbsUp} on={d.myVote === 1} busy={voting} onClick={() => vote(1)} />
            <span className="min-w-6 text-center text-sm font-semibold tabular-nums">
              <span className="sr-only">Votes: </span>
              {d.upvotes}
            </span>
            <VoteButton label="Downvote" icon={ThumbsDown} on={d.myVote === -1} busy={voting} onClick={() => vote(-1)} />
            {answer && (
              <a
                href={`#reply-${answer.id}`}
                className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden /> See the answer
              </a>
            )}
          </div>
        </article>

        <h2 className="mb-3 mt-8 text-base font-semibold">
          {d.replies.length === 0 ? "Replies" : replyCountLabel(d.replies.length)}
        </h2>
        {canMarkAnswer && d.replies.length > 0 && !answer && (
          <p className={cn("-mt-2 mb-3 text-sm", MUTED)}>
            Did a reply help? Mark it as the answer so others find it.
          </p>
        )}
        {d.replies.length === 0 ? (
          <p className={cn(SURFACE, "p-6 text-center text-sm", MUTED)}>
            {d.isClosed ? "No replies." : "No replies yet. Be the first."}
          </p>
        ) : (
          <ul className="space-y-3">
            {d.replies.map((r) => (
              <li
                key={r.id}
                id={`reply-${r.id}`}
                className={cn(
                  SURFACE,
                  "scroll-mt-24 p-4",
                  r.isAnswer && "border-emerald-500 dark:border-emerald-500/60"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <UserIdentity
                    user={r.author}
                    fallbackId={r.authorId}
                    subtitle={`${r.authorId === meId ? "You, " : ""}${timeAgo(r.createdAt)}`}
                  />
                  <ActionMenu label="Reply options" actions={replyActions(r)} />
                </div>
                {r.isAnswer && (
                  <Badge className="mt-3 bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden /> Answer
                  </Badge>
                )}
                <div className="mt-3 break-words text-sm">
                  <MarkdownContent>{r.body}</MarkdownContent>
                </div>
                {canMarkAnswer && (
                  <Button variant="ghost" size="sm" className="-ml-2 mt-2 gap-1.5" onClick={() => void markAnswer(r)}>
                    <CheckCircle2 className="h-4 w-4" aria-hidden />
                    {r.isAnswer ? "Remove answer mark" : "Mark as answer"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        {d.isClosed ? (
          <p className={cn("mt-4 flex items-center justify-center gap-2 text-sm", MUTED)}>
            <Lock className="h-4 w-4" aria-hidden /> This discussion is closed for replies.
          </p>
        ) : (
          <form onSubmit={postReply} className={cn(SURFACE, "mt-4 space-y-2 p-4")}>
            <Label htmlFor="new-reply">Your reply</Label>
            <Textarea
              id="new-reply"
              rows={4}
              placeholder="Write a reply…"
              value={replyText}
              maxLength={MAX_BODY}
              onChange={(e) => setReplyText(e.target.value)}
            />
            <div className="flex justify-end">
              <Button type="submit" disabled={!replyText.trim() || posting} className="gap-2">
                {posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Post reply
              </Button>
            </div>
          </form>
        )}
      </div>

      {dialog?.kind === "edit" && (
        <DiscussionFormDialog
          heading="Edit discussion"
          description="Everyone sees the new text."
          submitLabel="Save"
          value={dialog.value}
          onChange={(value) => setDialog({ kind: "edit", value })}
          onClose={() => setDialog(null)}
          onSubmit={async (value) => {
            const saved = await discussionsService.update(id, value);
            update((prev) => ({ ...prev, ...saved }));
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === "editReply" && (
        <EditReplyDialog
          initial={dialog.reply.body}
          onClose={() => setDialog(null)}
          onSubmit={async (body) => {
            const saved = await discussionsService.updateReply(id, dialog.reply.id, { body });
            update((prev) => changeReply(prev, saved));
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteDialog
          heading="Delete this discussion?"
          description="Its replies are deleted too. This can’t be undone."
          onClose={() => setDialog(null)}
          onDelete={async () => {
            await discussionsService.remove(id);
            void router.push("/discussions");
          }}
        />
      )}
      {dialog?.kind === "deleteReply" && (
        <DeleteDialog
          heading="Delete this reply?"
          description="This can’t be undone."
          onClose={() => setDialog(null)}
          onDelete={async () => {
            await discussionsService.removeReply(id, dialog.id);
            update((prev) => dropReply(prev, dialog.id));
            setDialog(null);
          }}
        />
      )}
    </PageShell>
  );
}

function VoteButton({
  label,
  icon: Icon,
  on,
  busy,
  onClick,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  on: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      aria-label={label}
      aria-pressed={on}
      title={on ? "Take your vote back" : label}
      disabled={busy}
      onClick={onClick}
      className={cn(
        on &&
          "border-primary-500 bg-[rgba(var(--color-primary-500-rgb),0.12)] text-primary-700 dark:text-primary-300"
      )}
    >
      <Icon className="h-4 w-4" />
    </Button>
  );
}

function ActionMenu({ label, actions }: { label: string; actions: Action[] }) {
  if (actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={label} className="shrink-0">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map(({ label: text, icon: Icon, run, danger }) => (
          <DropdownMenuItem
            key={text}
            onSelect={run}
            className={cn("gap-2", danger && "text-red-600 focus:text-red-600 dark:text-red-400")}
          >
            <Icon className="h-4 w-4" /> {text}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
