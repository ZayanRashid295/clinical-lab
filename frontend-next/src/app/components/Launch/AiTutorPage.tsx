"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { LineChart, ListX, Loader2, MessagesSquare, Plus, Sparkles, Stethoscope, Target } from "lucide-react";
import {
  aiTutorService,
  type AiTutorConversation,
  type AiTutorConversationDetail,
  type AiTutorMessage,
} from "@/app/services/launch";
import type { AiTutorStanding as Standing } from "@/app/services/launch/types";
import { ApiHttpError, getApiErrorMessage } from "@/app/services/base/api-http-error";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { MarkdownContent } from "@/shared/components/MarkdownContent/MarkdownContent";
import {
  AiTutorQuotaModal,
  aiTutorErrorVariant,
  type AiTutorQuotaModalVariant,
} from "@/app/components/Launch/AiTutorQuotaModal";
import { AiTutorAttachments } from "@/app/components/Launch/AiTutorAttachments";
import { AiTutorChatList } from "@/app/components/Launch/AiTutorChatList";
import { AiTutorComposer } from "@/app/components/Launch/AiTutorComposer";
import { ConfirmDialog } from "@/app/components/Launch/FormDialog";
import { AiTutorStanding, AiTutorStandingLoading } from "@/app/components/Launch/AiTutorStanding";
import { cn } from "@/shared/utils/cn";
import { AI_TUTOR_DRAFT_KEY } from "@/app/config/ai-tutor";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const STARTERS: Array<{
  text: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    text: "How am I doing overall, and where am I weakest?",
    hint: "Your progress",
    icon: LineChart,
  },
  {
    text: "How do I distinguish stable angina from unstable angina?",
    hint: "Cardiology pearls",
    icon: Stethoscope,
  },
  {
    text: "What should I practise next, and why?",
    hint: "What to practise",
    icon: Target,
  },
  {
    text: "Explain the questions I keep getting wrong.",
    hint: "Your mistakes",
    icon: ListX,
  },
];

/** Marks a message that is only on the screen until the server has it. */
const UNSENT = "tmp-";
const isUnsent = (m: AiTutorMessage) => m.id.startsWith(UNSENT);

function formatRelativeShort(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const diff = Date.now() - t;
  const sec = Math.floor(diff / 1000);
  const min = Math.floor(sec / 60);
  if (min < 1) return "Just now";
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Left out on a phone, where the answer needs the width. */
const TutorMark = () => (
  <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[rgba(var(--color-primary-500-rgb),0.13)] text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)] sm:flex">
    <Sparkles className="h-4 w-4" aria-hidden />
  </span>
);

export default function AiTutorPage() {
  const [convos, setConvos] = useState<AiTutorConversation[] | null>(null);
  const [convosFailed, setConvosFailed] = useState(false);
  const [archived, setArchived] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [active, setActive] = useState<AiTutorConversationDetail | null>(null);
  const [draft, setDraft] = useState("");
  /** The open chat and list right now, for answers that arrive later. */
  const now = useRef({ activeId, archived });
  now.current = { activeId, archived };

  // A question typed in the dashboard's "Ask AI Tutor" box.
  // The page can mount twice while the route settles, so the key is cleared a
  // moment later rather than on first read.
  useEffect(() => {
    let q: string | null = null;
    try {
      q = sessionStorage.getItem(AI_TUTOR_DRAFT_KEY);
    } catch {
      return;
    }
    if (!q) return;
    setDraft(q);
    const t = window.setTimeout(() => {
      try {
        sessionStorage.removeItem(AI_TUTOR_DRAFT_KEY);
      } catch {
        /* storage unavailable */
      }
    }, 3000);
    return () => window.clearTimeout(t);
  }, []);
  /** The chat that waits for a reply. */
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const sending = sendingTo !== null;
  /** Undefined while loading, null when it could not be loaded. */
  const [standing, setStanding] = useState<Standing | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<AiTutorConversation | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [quotaModal, setQuotaModal] = useState<{
    message: string;
    variant: AiTutorQuotaModalVariant;
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const tryOpenAiTutorQuotaModal = useCallback((e: unknown): boolean => {
    if (!ApiHttpError.is(e) || e.status !== 403) return false;
    const msg = (e.message || "").trim();
    if (
      !/ai tutor|chat limit|quota|subscription package|not included/i.test(
        msg.toLowerCase()
      )
    ) {
      return false;
    }
    setQuotaModal({
      message: msg,
      variant: aiTutorErrorVariant(msg),
    });
    return true;
  }, []);

  const loadConvos = useCallback(async () => {
    try {
      const list = await aiTutorService.listConversations(archived);
      if (now.current.archived !== archived) return;
      setConvos(Array.isArray(list) ? list : []);
      setConvosFailed(false);
    } catch {
      setConvosFailed(true);
    }
  }, [archived]);

  /** The start view; the chat itself is made with its first message. */
  const onNewChat = useCallback(() => {
    setActionError(null);
    setListOpen(false);
    setActiveId(null);
    setActive(null);
  }, []);

  /** `replace` also drops a message that is only on the screen so far. Returns what went wrong. */
  const loadActive = useCallback(async (id: string, replace = false): Promise<unknown> => {
    let loaded: AiTutorConversationDetail | null = null;
    let problem: unknown = null;
    try {
      loaded = await aiTutorService.getConversation(id);
    } catch (e) {
      problem = e;
    }
    setActive((prev) => {
      // Another chat was opened in the meantime.
      if (prev?.id !== id) return prev;
      if (!loaded) return replace ? { ...prev, messages: prev.messages.filter((m) => !isUnsent(m)) } : prev;
      return !replace && prev.messages.length > loaded.messages.length ? prev : loaded;
    });
    return problem;
  }, []);

  useEffect(() => {
    loadConvos();
  }, [loadConvos]);

  const openChat = useCallback(
    (c: AiTutorConversation) => {
      setListOpen(false);
      setActiveId(c.id);
      setActive((prev) => (prev?.id === c.id ? prev : { ...c, messages: [] }));
      setLoadingId(c.id);
      void loadActive(c.id).then((problem) => {
        setLoadingId((id) => (id === c.id ? null : id));
        if (!problem || now.current.activeId !== c.id) return;
        onNewChat();
        setActionError(getApiErrorMessage(problem, "This chat could not be opened. Please try again."));
        void loadConvos();
      });
    },
    [loadActive, loadConvos, onNewChat]
  );

  // Fresh whenever the start view opens: a test may have been finished in the meantime.
  const loadStanding = useCallback(() => {
    aiTutorService
      .getStanding()
      .then(setStanding)
      .catch(() => setStanding((known) => known ?? null));
  }, []);
  useEffect(() => {
    if (!activeId) loadStanding();
  }, [activeId, loadStanding]);

  useAutoRefresh(
    async () => {
      const [list, open] = await Promise.all([
        aiTutorService.listConversations(archived),
        activeId ? aiTutorService.getConversation(activeId) : null,
      ]);
      if (Array.isArray(list) && now.current.archived === archived) {
        setConvos(list);
        setConvosFailed(false);
      }
      // Not when another chat was opened, or a message sent, in the meantime.
      if (open) {
        setActive((prev) =>
          prev?.id === open.id && open.messages.length >= prev.messages.length ? open : prev
        );
      }
    },
    { every: 0, enabled: !sending }
  );

  useEffect(() => {
    // The newest question at the top, so that a long answer is read from its start.
    const view = scrollRef.current;
    if (!view) return;
    const asked = [...view.querySelectorAll<HTMLElement>("[data-asked]")].pop();
    view.scrollTop = asked
      ? view.scrollTop + asked.getBoundingClientRect().top - view.getBoundingClientRect().top - 20
      : 0;
  }, [active?.id, active?.messages.length, sending]);

  const onSend = async (text?: string) => {
    const content = (text ?? draft).trim();
    if (!content || sending) return;
    setActionError(null);
    let convoId = activeId;
    setSendingTo(convoId ?? "new");
    try {
      if (!convoId) {
        const c = await aiTutorService.createConversation({});
        convoId = c.id;
        setActive({ ...c, messages: [] });
        setActiveId(c.id);
      }
    } catch (e) {
      setSendingTo(null);
      const msg = getApiErrorMessage(e, "Could not start a conversation.");
      if (tryOpenAiTutorQuotaModal(e)) return;
      setActionError(msg);
      return;
    }

    setDraft("");
    setSendingTo(convoId);
    setActive((prev) =>
      prev
        ? {
            ...prev,
            messages: [
              ...prev.messages,
              {
                id: `${UNSENT}${Date.now()}`,
                conversationId: convoId!,
                role: "USER",
                content,
                createdAt: new Date().toISOString(),
              } as AiTutorMessage,
            ],
          }
        : prev
    );
    try {
      const sent = await aiTutorService.sendMessage(convoId!, content);
      setActive((prev) =>
        prev?.id === convoId
          ? { ...prev, messages: [...prev.messages.filter((m) => !isUnsent(m)), sent.userMessage, sent.assistantMessage] }
          : prev
      );
      await loadConvos();
    } catch (e) {
      const stillOpen = now.current.activeId === convoId;
      const msg = getApiErrorMessage(
        e,
        "Your message could not be sent. Please try again."
      );
      // Before whatever was typed while waiting.
      setDraft((typed) => (typed.trim() ? `${content}\n${typed}` : content));
      if (tryOpenAiTutorQuotaModal(e)) {
        // A chat made for a message that was refused would stay empty.
        if (!activeId) {
          await aiTutorService.deleteConversation(convoId!).catch(() => undefined);
          if (stillOpen) onNewChat();
          await loadConvos();
        } else {
          await Promise.all([loadActive(convoId!, true), loadConvos()]);
        }
        setActionError(null);
        return;
      }
      // Deleted on another device: the question can be sent in a new chat.
      if (ApiHttpError.is(e) && e.status === 404 && stillOpen) onNewChat();
      else await loadActive(convoId!, true);
      await loadConvos();
      setActionError(msg);
    } finally {
      setSendingTo(null);
    }
  };

  const onTogglePin = async (c: AiTutorConversation) => {
    try {
      await aiTutorService.updateConversation(c.id, { pinned: !c.pinned });
      await loadConvos();
    } catch (e) {
      const msg = getApiErrorMessage(e, "Could not update conversation.");
      setActionError(msg);
    }
  };

  const onArchive = async (c: AiTutorConversation) => {
    try {
      await aiTutorService.updateConversation(c.id, { archive: !archived });
      if (c.id === activeId && !archived) onNewChat();
      await loadConvos();
    } catch (e) {
      const msg = getApiErrorMessage(e, "Could not move this chat.");
      setActionError(msg);
    }
  };

  const onDelete = async (c: AiTutorConversation) => {
    await aiTutorService.deleteConversation(c.id);
    setDeleting(null);
    if (c.id === activeId) onNewChat();
    await loadConvos();
  };

  const started = !!active && active.messages.length > 0;
  const opening = !!active && !started && loadingId === active.id;

  return (
    <div
      className={cn(
        "flex h-full min-h-0 w-full flex-1 flex-col gap-3 overflow-hidden px-3 pb-3 pt-4 sm:gap-4 sm:px-6 sm:pb-4 sm:pt-6 lg:px-8 lg:pt-8",
        "bg-[color:var(--app-bg)] text-[color:var(--app-text)]"
      )}
    >
      <header className="flex w-full shrink-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">AI Tutor</h1>
          <p className="mt-1 hidden max-w-2xl text-sm text-[color:var(--app-muted)] sm:block">
            Your personal tutor: it knows your results, shows where you stand and explains what you got wrong.
          </p>
        </div>
        <div className="flex shrink-0 gap-2 lg:hidden">
          <Button
            variant={listOpen ? "default" : "outline"}
            onClick={() => setListOpen((open) => !open)}
            aria-expanded={listOpen}
            className="h-10 gap-1.5"
          >
            <MessagesSquare className="h-4 w-4" aria-hidden />
            Your chats
          </Button>
          <Button variant="outline" onClick={onNewChat} aria-label="New conversation" className="h-10 w-10 p-0">
            <Plus className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </header>

      {actionError && (
        <Alert className="w-full shrink-0 border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-50">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span className="leading-relaxed">{actionError}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 shrink-0 text-amber-900 hover:bg-amber-100 dark:text-amber-100 dark:hover:bg-amber-900/40"
              onClick={() => setActionError(null)}
            >
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex min-h-0 w-full flex-1 overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)]">
        {/* On a phone the chats take the tutor's place while they are open. */}
        <aside
          className={cn(
            "min-h-0 w-full flex-col lg:flex lg:w-72 lg:shrink-0 lg:border-r lg:border-[color:var(--app-border)]",
            listOpen ? "flex" : "hidden"
          )}
        >
          <AiTutorChatList
            chats={convos}
            failed={convosFailed}
            onRetry={loadConvos}
            archived={archived}
            onShowArchived={(show) => {
              setConvos(null);
              setConvosFailed(false);
              setArchived(show);
            }}
            activeId={activeId}
            onOpen={openChat}
            onNew={onNewChat}
            onPin={onTogglePin}
            onArchive={onArchive}
            onDelete={setDeleting}
          />
        </aside>

        <section className={cn("min-h-0 min-w-0 flex-1 flex-col lg:flex", listOpen ? "hidden" : "flex")}>
          <div ref={scrollRef} data-testid="tutor-view" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 sm:py-8">
            {opening ? (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-[color:var(--app-muted)]" aria-label="Loading" />
              </div>
            ) : !started ? (
              <div className="mx-auto w-full max-w-4xl">
                <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Where should we focus today?</h2>
                <p className="mb-5 mt-1 text-sm text-[color:var(--app-muted)]">
                  Ask about your results, or any medical topic you&apos;re studying.
                </p>
                {standing ? (
                  <AiTutorStanding standing={standing} />
                ) : standing === undefined ? (
                  <AiTutorStandingLoading />
                ) : (
                  <p className="rounded-2xl border border-[color:var(--app-border)] p-5 text-sm text-[color:var(--app-muted)]" role="status">
                    Your results could not be loaded. You can still ask your tutor.{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setStanding(undefined);
                        loadStanding();
                      }}
                      className="font-medium text-[color:var(--color-primary-600)] hover:underline dark:text-[color:var(--color-primary-400)]"
                    >
                      Try again
                    </button>
                  </p>
                )}
              </div>
            ) : (
              <div className="mx-auto w-full max-w-3xl space-y-7" aria-live="polite">
                {active.messages.map((m) =>
                  m.role === "USER" ? (
                    <div key={m.id} data-asked className="flex justify-end">
                      <div
                        title={new Date(m.createdAt).toLocaleString()}
                        className="max-w-[88%] rounded-2xl rounded-br-md bg-[rgba(var(--color-primary-500-rgb),0.13)] px-4 py-2.5 text-sm leading-relaxed"
                      >
                        <p className="whitespace-pre-wrap break-words">{m.content}</p>
                      </div>
                    </div>
                  ) : (
                    <div key={m.id} className="sm:flex sm:gap-4">
                      <TutorMark />
                      <div className="min-w-0 flex-1">
                        <MarkdownContent variant="assistant" className="break-words text-sm">
                          {m.content}
                        </MarkdownContent>
                        {!!m.attachments?.length && <AiTutorAttachments items={m.attachments} />}
                        <p className="mt-3 text-xs text-[color:var(--app-muted)]">{formatRelativeShort(m.createdAt)}</p>
                      </div>
                    </div>
                  )
                )}
                {sendingTo === active.id && (
                  <div className="flex items-center gap-4 text-sm text-[color:var(--app-muted)]" role="status">
                    <TutorMark />
                    <span className="motion-safe:animate-pulse">Thinking…</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 px-3 pb-3 sm:px-6 sm:pb-4">
            <div className={cn("mx-auto w-full", started ? "max-w-3xl" : "max-w-4xl")}>
              {!started && !opening && (
                <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-3 pt-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">
                  {STARTERS.map(({ text, hint, icon: Icon }) => (
                    <button
                      key={text}
                      type="button"
                      onClick={() => onSend(text)}
                      disabled={sending}
                      className="w-[14rem] shrink-0 rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-3 py-2.5 text-left transition-colors hover:border-[rgba(var(--color-primary-500-rgb),0.45)] hover:bg-[color:var(--app-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(var(--color-primary-500-rgb),0.5)] sm:w-full"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]">
                        <Icon className="h-3.5 w-3.5" aria-hidden />
                        {hint}
                      </span>
                      <span className="mt-1 block text-sm leading-snug">{text}</span>
                    </button>
                  ))}
                </div>
              )}
              <AiTutorComposer value={draft} onChange={setDraft} onSend={() => onSend()} sending={sending} />
            </div>
          </div>
        </section>
      </div>

      {deleting && (
        <ConfirmDialog
          heading="Delete this chat?"
          description={`"${deleting.title}" and its messages are deleted for good.`}
          onConfirm={() => onDelete(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}

      <AiTutorQuotaModal
        open={quotaModal !== null}
        onClose={() => setQuotaModal(null)}
        message={quotaModal?.message ?? ""}
        variant={quotaModal?.variant ?? "generic"}
      />
    </div>
  );
}
