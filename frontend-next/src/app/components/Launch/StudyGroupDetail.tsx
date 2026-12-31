"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRightLeft,
  Copy,
  Info,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  Send,
  Trash2,
  UserMinus,
  Users,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { EmptyState, MUTED, PageShell, SURFACE } from "@/shared/ui/page";
import { Textarea } from "@/shared/ui/textarea";
import { useToast } from "@/shared/ui/use-toast";
import { authService } from "@/shared";
import { MessageBubble } from "@/shared/components/Common/MessageBubble";
import { displayName, UserIdentity } from "@/shared/components/Common/UserIdentity";
import { cn } from "@/shared/utils/cn";
import {
  onNotification,
  studyGroupsService,
  type StudyGroupDetail as Group,
  type StudyGroupMember,
  type StudyGroupPost,
} from "@/app/services/launch";
import {
  ApiHttpError,
  getApiErrorMessage,
  toastApiError,
} from "@/app/services/base/api-http-error";
import { useRealtimeRoom } from "@/app/services/realtime/use-realtime-room";
import { ActionMenu, type Action } from "./ActionMenu";
import { isModerator } from "./discussion-text";
import { ConfirmDialog } from "./FormDialog";
import {
  EditMessageDialog,
  GroupFormDialog,
  GroupIcon,
  MAX_MESSAGE,
  memberCountLabel,
  TransferDialog,
  type GroupDraft,
} from "./StudyGroupDialogs";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

/** As many messages as the server sends at once. */
const POSTS_PER_PAGE = 50;
const NEAR_BOTTOM_PX = 120;

type OpenDialog =
  | { kind: "info" }
  | { kind: "edit"; value: GroupDraft }
  | { kind: "code" }
  | { kind: "transfer" }
  | { kind: "delete" }
  | { kind: "leave" }
  | { kind: "removeMember"; member: StudyGroupMember }
  | { kind: "editPost"; post: StudyGroupPost }
  | { kind: "deletePost"; id: string };

const time = (p: StudyGroupPost) => new Date(p.createdAt).getTime();

/** Oldest first, each message once; later lists win. */
function mergePosts(...lists: StudyGroupPost[][]): StudyGroupPost[] {
  const byId = new Map(lists.flat().map((p) => [p.id, p]));
  return [...byId.values()].sort((a, b) => time(a) - time(b));
}

const postTime = (iso: string) => {
  const date = new Date(iso);
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
};

export function StudyGroupDetail({ id }: { id: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [g, setG] = useState<Group | null>(null);
  const [posts, setPosts] = useState<StudyGroupPost[]>([]);
  /** Time of the oldest message loaded page by page; null when there are no older ones. */
  const [olderThan, setOlderThan] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [problem, setProblem] = useState<"gone" | "private" | { message: string } | null>(null);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const [joining, setJoining] = useState(false);
  const [unseen, setUnseen] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const loaded = useRef(false);
  /** Counts changes made here, so that an answer asked for before them is not shown. */
  const changes = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  /** What the next change of the messages does to the scroll position. */
  const scrollTo = useRef<"bottom" | { fromBottom: number } | null>("bottom");
  const meId = authService.getCurrentUser()?.id;

  const update = (change: (prev: Group) => Group) => {
    changes.current++;
    setG((prev) => (prev ? change(prev) : prev));
  };

  /** The first load shows a spinner; later ones refresh what is on the page. */
  const load = useCallback(async () => {
    if (!loaded.current) setProblem(null);
    const before = changes.current;
    try {
      const group = await studyGroupsService.findOne(id);
      if (loaded.current && before !== changes.current) return;
      const newest = mergePosts(group.posts);
      setG(group);
      setPosts((prev) => {
        // Older messages stay, unless so much was missed that there would be a gap.
        const joinsUp = newest.length > 0 && prev.some((p) => p.id === newest[0].id);
        const older = joinsUp
          ? prev.filter((p) => time(p) < time(newest[0])).map((p) => ({ ...p, pinned: false }))
          : [];
        return mergePosts(older, newest, group.pinnedPosts);
      });
      const oldest = group.posts.length === POSTS_PER_PAGE ? newest[0].createdAt : null;
      setOlderThan((prev) => (loaded.current && prev && oldest && prev < oldest ? prev : oldest));
      loaded.current = true;
    } catch (e: unknown) {
      const status = ApiHttpError.is(e) ? e.status : undefined;
      if (status === 404) setProblem("gone");
      else if (status === 403) setProblem("private");
      else if (!loaded.current) {
        setProblem({ message: getApiErrorMessage(e, "Couldn’t load the study group.") });
      }
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(load, { every: 60_000, enabled: !loadingOlder });

  // Whoever has the group on screen has read what they were notified about.
  useEffect(() => {
    const markRead = () => {
      if (document.visibilityState === "visible") {
        studyGroupsService.markRead(id).catch(() => undefined);
      }
    };
    markRead();
    document.addEventListener("visibilitychange", markRead);
    const stop = onNotification((n) => {
      if ((n.data as { groupId?: string } | null)?.groupId === id) markRead();
    });
    return () => {
      document.removeEventListener("visibilitychange", markRead);
      stop();
    };
  }, [id]);

  const nearBottom = () => {
    const el = scrollRef.current;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  const showPost = (post: StudyGroupPost) => {
    changes.current++;
    if (post.authorId === meId || nearBottom()) scrollTo.current = "bottom";
    else setUnseen(true);
    setPosts((prev) => mergePosts(prev, [post]));
  };
  const changePost = (post: StudyGroupPost) => {
    changes.current++;
    if (nearBottom()) scrollTo.current = "bottom";
    setPosts((prev) => (post.pinned || prev.some((p) => p.id === post.id) ? mergePosts(prev, [post]) : prev));
  };
  const dropPost = (postId: string) => {
    changes.current++;
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  };
  const dropMember = (userId: string, memberCount: number) =>
    update((prev) => ({
      ...prev,
      memberCount,
      members: prev.members.filter((m) => m.userId !== userId),
    }));

  useRealtimeRoom("group", id, {
    // Back after a lost connection: fetch what was missed
    connect: () => loaded.current && void load(),
    "group:post:created": (p) => p?.post && showPost(p.post),
    "group:post:updated": (p) => p?.post && changePost(p.post),
    "group:post:deleted": (p) => p?.postId && dropPost(p.postId),
    "group:member:joined": (p) =>
      p?.member &&
      update((prev) => ({
        ...prev,
        memberCount: p.memberCount ?? prev.memberCount,
        members: [...prev.members.filter((m) => m.userId !== p.member.userId), p.member],
      })),
    "group:member:left": (p) => {
      if (!p?.userId) return;
      dropMember(p.userId, p.memberCount);
      // For a private group this ends in "you are not a member".
      if (p.userId === meId) void load();
    },
    "group:ownership:transferred": () => void load(),
    "group:updated": (p) => p?.changes && update((prev) => ({ ...prev, ...p.changes })),
    "group:deleted": (p) => p?.groupId === id && setProblem("gone"),
  });

  useLayoutEffect(() => {
    const el = scrollRef.current;
    const target = scrollTo.current;
    if (!el || !target) return;
    el.scrollTop = target === "bottom" ? el.scrollHeight : el.scrollHeight - target.fromBottom;
    if (target === "bottom") setUnseen(false);
    scrollTo.current = null;
  }, [posts]);

  if (problem || !g) {
    return (
      <PageShell>
        <Link
          href="/study-groups"
          className={cn("mb-4 inline-flex items-center gap-2 text-sm font-medium hover:underline", MUTED)}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to groups
        </Link>
        {problem === "gone" ? (
          <EmptyState icon={Users} title="Study group not found" description="It may have been deleted." />
        ) : problem === "private" ? (
          <EmptyState
            icon={Lock}
            title="This group is private"
            description="Only its members can read it. Ask one of them for the invite code."
          />
        ) : problem ? (
          <EmptyState
            icon={RefreshCw}
            title="The study group couldn’t be loaded"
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

  const isOwner = g.ownerId === meId;
  const isMember = g.members.some((m) => m.userId === meId);
  const moderates = isOwner || (isModerator() && !g.isPrivate);
  const others = g.members.filter((m) => m.userId !== g.ownerId);
  const pinned = posts.filter((p) => p.pinned);
  const thread = posts.filter((p) => !p.pinned);

  const loadOlder = async () => {
    if (!olderThan) return;
    setLoadingOlder(true);
    try {
      const page = await studyGroupsService.listPosts(id, olderThan);
      const el = scrollRef.current;
      // Keep the messages being read where they are.
      if (el) scrollTo.current = { fromBottom: el.scrollHeight - el.scrollTop };
      setPosts((prev) => mergePosts(prev, page));
      setOlderThan(page.length === POSTS_PER_PAGE ? page[page.length - 1].createdAt : null);
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t load older messages");
    } finally {
      setLoadingOlder(false);
    }
  };

  const send = async () => {
    if (!text.trim() || posting) return;
    setPosting(true);
    try {
      showPost(await studyGroupsService.createPost(id, { body: text }));
      setText("");
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t send the message");
    } finally {
      setPosting(false);
    }
  };

  const join = async () => {
    setJoining(true);
    try {
      await studyGroupsService.join(id);
      await load();
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t join the group");
    } finally {
      setJoining(false);
    }
  };

  const pin = async (post: StudyGroupPost) => {
    try {
      changePost(await studyGroupsService.updatePost(id, post.id, { pinned: !post.pinned }));
    } catch (e: unknown) {
      toastApiError(toast, e, "Couldn’t pin the message");
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(g.inviteCode ?? "");
      toast({ title: "Invite code copied" });
    } catch {
      toast({ title: "Couldn’t copy the code", description: "Select it and copy it by hand." });
    }
  };

  const actions: Action[] = [];
  if (isOwner) {
    actions.push({
      label: "Edit group",
      icon: Pencil,
      run: () =>
        setDialog({
          kind: "edit",
          value: {
            name: g.name,
            description: g.description ?? "",
            category: g.category,
            icon: g.icon,
            color: g.color,
            isPrivate: g.isPrivate,
          },
        }),
    });
    if (g.isPrivate) {
      actions.push({ label: "New invite code", icon: RefreshCw, run: () => setDialog({ kind: "code" }) });
    }
    if (others.length > 0) {
      actions.push({
        label: "Transfer ownership",
        icon: ArrowRightLeft,
        run: () => setDialog({ kind: "transfer" }),
      });
    }
  } else if (isMember) {
    actions.push({ label: "Leave group", icon: LogOut, run: () => setDialog({ kind: "leave" }) });
  }
  if (moderates) {
    actions.push({ label: "Delete group", icon: Trash2, danger: true, run: () => setDialog({ kind: "delete" }) });
  }

  const postActions = (p: StudyGroupPost): Action[] => {
    const mine = p.authorId === meId;
    const list: Action[] = [];
    if (mine && isMember) {
      list.push({ label: "Edit", icon: Pencil, run: () => setDialog({ kind: "editPost", post: p }) });
    }
    if (isOwner) {
      list.push({ label: p.pinned ? "Unpin" : "Pin", icon: p.pinned ? PinOff : Pin, run: () => void pin(p) });
    }
    if (mine || moderates) {
      list.push({
        label: "Delete",
        icon: Trash2,
        danger: true,
        run: () => setDialog({ kind: "deletePost", id: p.id }),
      });
    }
    return list;
  };

  const message = (p: StudyGroupPost) => (
    <MessageBubble
      key={p.id}
      mine={p.authorId === meId}
      user={p.author}
      fallbackUserId={p.authorId}
      timestamp={postTime(p.createdAt)}
      roleBadge={<ActionMenu label="Message options" actions={postActions(p)} className="h-6 px-1.5" />}
      className="[overflow-wrap:anywhere]"
    >
      {p.body}
    </MessageBubble>
  );

  const about = (
    <>
      {g.description && <p className="break-words text-sm">{g.description}</p>}
      {g.isPrivate && g.inviteCode && (
        <div>
          <h3 className="text-sm font-semibold">Invite code</h3>
          <div className="mt-1.5 flex items-center gap-2">
            <code className="rounded-md bg-[color:var(--app-elevated)] px-2.5 py-1.5 text-sm dark:bg-white/10">
              {g.inviteCode}
            </code>
            <Button variant="outline" size="sm" onClick={copyCode} className="gap-1.5">
              <Copy className="h-3.5 w-3.5" aria-hidden /> Copy
            </Button>
          </div>
        </div>
      )}
      <div>
        <h3 className="text-sm font-semibold">{memberCountLabel(g.memberCount)}</h3>
        <ul className="mt-1.5 space-y-1">
          {g.members.map((m) => (
            <li key={m.userId} className="flex min-h-10 items-center justify-between gap-2">
              <UserIdentity
                user={m.user}
                fallbackId={m.userId}
                nameClassName="font-medium"
                subtitle={
                  [m.userId === g.ownerId && "Owner", m.userId === meId && "You"].filter(Boolean).join(", ") ||
                  undefined
                }
              />
              {isOwner && m.userId !== meId && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${displayName(m.user, m.userId)}`}
                  title="Remove from the group"
                  onClick={() => setDialog({ kind: "removeMember", member: m })}
                >
                  <UserMinus className="h-4 w-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  );

  return (
    <div className="flex h-[calc(100dvh-85px)] min-h-[360px] w-full flex-col gap-3 text-[color:var(--app-text)] sm:px-4 lg:px-6 lg:py-3">
      <header className="flex shrink-0 items-center gap-2 sm:gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/study-groups" aria-label="Back to groups">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <GroupIcon group={g} className="h-10 w-10" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold leading-tight sm:text-lg" title={g.name}>
            {g.name}
          </h1>
          <p className={cn("flex items-center gap-1 truncate text-xs", MUTED)}>
            {g.isPrivate && <Lock className="h-3 w-3 shrink-0" aria-label="Private" />}
            {memberCountLabel(g.memberCount)} · {g.category}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-label="About the group"
          className="lg:hidden"
          onClick={() => setDialog({ kind: "info" })}
        >
          <Info className="h-4 w-4" />
        </Button>
        <ActionMenu label="Group options" actions={actions} />
      </header>

      <div className="flex min-h-0 flex-1 gap-4">
        <section className={cn(SURFACE, "relative flex min-w-0 flex-1 flex-col overflow-hidden")} aria-label="Messages">
          <div
            ref={scrollRef}
            onScroll={() => unseen && nearBottom() && setUnseen(false)}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-4"
          >
            {pinned.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/25 dark:bg-amber-500/10">
                <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  <Pin className="h-3.5 w-3.5" aria-hidden /> Pinned
                </p>
                <div className="space-y-4">{pinned.map(message)}</div>
              </div>
            )}
            {olderThan && (
              <div className="flex justify-center">
                <Button variant="outline" size="sm" onClick={loadOlder} disabled={loadingOlder}>
                  {loadingOlder && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Show older messages
                </Button>
              </div>
            )}
            {posts.length === 0 ? (
              <div className="py-12 text-center text-sm">
                <p className="font-medium">No messages yet</p>
                {isMember && <p className={cn("mt-1", MUTED)}>Say hello to the group.</p>}
              </div>
            ) : (
              thread.map(message)
            )}
          </div>

          {unseen && (
            <div className="relative">
              <Button
                size="sm"
                className="absolute bottom-3 left-1/2 -translate-x-1/2 gap-1.5 shadow-md"
                onClick={() => {
                  const el = scrollRef.current;
                  if (el) el.scrollTop = el.scrollHeight;
                  setUnseen(false);
                }}
              >
                <ArrowDown className="h-4 w-4" aria-hidden /> New messages
              </Button>
            </div>
          )}

          <div className="shrink-0 border-t border-[color:var(--app-border)] p-3">
            {isMember ? (
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
              >
                <Textarea
                  aria-label="Message to the group"
                  placeholder="Message the group…"
                  title="Enter sends, Shift+Enter starts a new line"
                  rows={2}
                  value={text}
                  maxLength={MAX_MESSAGE}
                  className="min-h-[52px] flex-1 resize-none"
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    void send();
                  }}
                />
                <Button type="submit" aria-label="Send" disabled={!text.trim() || posting} className="h-[52px] px-4">
                  {posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className={cn("text-sm", MUTED)}>Join the group to write messages.</p>
                <Button onClick={join} disabled={joining}>
                  {joining && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Join group
                </Button>
              </div>
            )}
          </div>
        </section>

        <aside className={cn(SURFACE, "hidden w-72 shrink-0 space-y-5 overflow-y-auto p-4 lg:block")} aria-label="About the group">
          {about}
        </aside>
      </div>

      {dialog?.kind === "info" && (
        <Dialog open onOpenChange={(open) => !open && setDialog(null)}>
          <DialogContent className="max-h-[85dvh] overflow-y-auto border-[color:var(--app-border)] bg-[color:var(--app-surface)] text-[color:var(--app-text)]">
            <DialogHeader>
              <DialogTitle className="break-words pr-4">{g.name}</DialogTitle>
              <DialogDescription>{g.isPrivate ? "Private group" : "Open group"}</DialogDescription>
            </DialogHeader>
            <div className="min-w-0 space-y-5">{about}</div>
          </DialogContent>
        </Dialog>
      )}
      {dialog?.kind === "edit" && (
        <GroupFormDialog
          heading="Edit group"
          description="Everyone in the group sees the changes."
          submitLabel="Save"
          value={dialog.value}
          onChange={(value) => setDialog({ kind: "edit", value })}
          onClose={() => setDialog(null)}
          onSubmit={async (value) => {
            const saved = await studyGroupsService.update(id, value);
            update((prev) => ({ ...prev, ...saved }));
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === "code" && (
        <ConfirmDialog
          heading="Make a new invite code?"
          description="The old code stops working. Members stay in the group."
          confirmLabel="New code"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const { inviteCode } = await studyGroupsService.renewInviteCode(id);
            update((prev) => ({ ...prev, inviteCode }));
            setDialog(null);
            toast({ title: "New invite code made", description: "The old one no longer works." });
          }}
        />
      )}
      {dialog?.kind === "transfer" && (
        <TransferDialog
          members={others}
          onClose={() => setDialog(null)}
          onSubmit={async (userId) => {
            await studyGroupsService.transferOwnership(id, userId);
            setDialog(null);
            toast({ title: "Ownership transferred" });
            await load();
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          heading="Delete this group?"
          description="The group and all its messages are deleted for everyone. This can’t be undone."
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await studyGroupsService.remove(id);
            void router.push("/study-groups");
          }}
        />
      )}
      {dialog?.kind === "leave" && (
        <ConfirmDialog
          heading="Leave this group?"
          description={
            g.isPrivate
              ? "You can only come back with an invite code."
              : "You can join again at any time."
          }
          confirmLabel="Leave"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await studyGroupsService.leave(id);
            void router.push("/study-groups");
          }}
        />
      )}
      {dialog?.kind === "removeMember" && (
        <ConfirmDialog
          heading={`Remove ${displayName(dialog.member.user, dialog.member.userId)}?`}
          description={
            g.isPrivate
              ? "They can no longer read the group. It also gets a new invite code, so the old one stops working."
              : "This is an open group, so they can still read it and join again. Make it private to prevent that."
          }
          confirmLabel="Remove"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await studyGroupsService.removeMember(id, dialog.member.userId);
            setDialog(null);
            await load();
          }}
        />
      )}
      {dialog?.kind === "editPost" && (
        <EditMessageDialog
          initial={dialog.post.body}
          onClose={() => setDialog(null)}
          onSubmit={async (body) => {
            changePost(await studyGroupsService.updatePost(id, dialog.post.id, { body }));
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === "deletePost" && (
        <ConfirmDialog
          heading="Delete this message?"
          description="This can’t be undone."
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await studyGroupsService.removePost(id, dialog.id);
            dropPost(dialog.id);
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}
