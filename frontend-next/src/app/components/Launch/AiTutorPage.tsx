"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Textarea } from "@/shared/ui/textarea";
import {
  Sparkles,
  Plus,
  Send,
  Loader2,
  Bot,
  User,
  Trash2,
  MessageCircle,
  Pin,
  PinOff,
  Archive,
  BookOpen,
  Stethoscope,
  BrainCircuit,
  FlaskConical,
  MessagesSquare,
  ShieldCheck,
} from "lucide-react";
import {
  aiTutorService,
  type AiTutorConversation,
  type AiTutorConversationDetail,
  type AiTutorMessage,
} from "@/app/services/launch";
import { ApiHttpError, getApiErrorMessage } from "@/app/services/base/api-http-error";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { useToast } from "@/shared/ui/use-toast";
import { MarkdownContent } from "@/shared/components/MarkdownContent/MarkdownContent";
import {
  AiTutorQuotaModal,
  aiTutorErrorVariant,
  type AiTutorQuotaModalVariant,
} from "@/app/components/Launch/AiTutorQuotaModal";
import { APP_GLASS_CARD } from "@/app/config/app-shell";
import { cn } from "@/shared/utils/cn";
import { AI_TUTOR_DRAFT_KEY } from "@/app/config/ai-tutor";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

const STARTERS: Array<{
  text: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    text: "Explain Bayes' theorem in clinical reasoning.",
    hint: "Reasoning & stats",
    icon: BrainCircuit,
  },
  {
    text: "How do I distinguish stable angina from unstable angina?",
    hint: "Cardiology pearls",
    icon: Stethoscope,
  },
  {
    text: "Make a 5-step study plan for cardiology this week.",
    hint: "Study planning",
    icon: BookOpen,
  },
  {
    text: "Quiz me on common acid-base disorders.",
    hint: "Quick drill",
    icon: FlaskConical,
  },
];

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

export default function AiTutorPage() {
  const { toast } = useToast();
  const [convos, setConvos] = useState<AiTutorConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [active, setActive] = useState<AiTutorConversationDetail | null>(null);
  const [draft, setDraft] = useState("");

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
  const [sending, setSending] = useState(false);
  const [creating, setCreating] = useState(false);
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
      const list = await aiTutorService.listConversations();
      setConvos(Array.isArray(list) ? list : []);
      setActiveId((prev) => prev ?? (list?.[0]?.id ?? null));
    } catch {
      setConvos([]);
    }
  }, []);

  const loadActive = useCallback(async () => {
    if (!activeId) {
      setActive(null);
      return;
    }
    try {
      setActive(await aiTutorService.getConversation(activeId));
    } catch {
      setActive(null);
    }
  }, [activeId]);

  useEffect(() => {
    loadConvos();
  }, [loadConvos]);

  useEffect(() => {
    loadActive();
  }, [loadActive]);

  useAutoRefresh(
    async () => {
      const [list, open] = await Promise.all([
        aiTutorService.listConversations(),
        activeId ? aiTutorService.getConversation(activeId) : null,
      ]);
      if (Array.isArray(list)) setConvos(list);
      // Not when another chat was opened, or a message sent, in the meantime.
      if (open) {
        setActive((prev) =>
          prev?.id === open.id && open.messages.length >= prev.messages.length ? open : prev
        );
      }
    },
    { every: 0, enabled: !sending && !creating }
  );

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [active?.messages.length, sending]);

  const onNewChat = async () => {
    setCreating(true);
    setActionError(null);
    try {
      const c = await aiTutorService.createConversation({
        title: "New conversation",
      });
      await loadConvos();
      setActiveId(c.id);
    } catch (e) {
      const msg = getApiErrorMessage(e, "Could not start a new chat.");
      if (tryOpenAiTutorQuotaModal(e)) return;
      setActionError(msg);
      toast({
        variant: "destructive",
        title: "Could not create conversation",
        description: msg,
      });
    } finally {
      setCreating(false);
    }
  };

  const onSend = async (text?: string) => {
    const content = (text ?? draft).trim();
    if (!content) return;
    setActionError(null);
    let convoId = activeId;
    try {
      if (!convoId) {
        const c = await aiTutorService.createConversation({});
        await loadConvos();
        convoId = c.id;
        setActiveId(c.id);
      }
    } catch (e) {
      const msg = getApiErrorMessage(e, "Could not start a conversation.");
      if (tryOpenAiTutorQuotaModal(e)) return;
      setActionError(msg);
      toast({
        variant: "destructive",
        title: "Chat unavailable",
        description: msg,
      });
      return;
    }

    setDraft("");
    setSending(true);
    setActive((prev) =>
      prev
        ? {
            ...prev,
            messages: [
              ...prev.messages,
              {
                id: `tmp-${Date.now()}`,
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
      await aiTutorService.sendMessage(convoId!, content);
      await Promise.all([loadActive(), loadConvos()]);
    } catch (e) {
      const msg = getApiErrorMessage(
        e,
        "Your message could not be sent. Please try again."
      );
      setDraft(content);
      await Promise.all([loadActive(), loadConvos()]);
      if (tryOpenAiTutorQuotaModal(e)) {
        setActionError(null);
        return;
      }
      setActionError(msg);
      toast({
        variant: "destructive",
        title: "Message not sent",
        description: msg,
      });
    } finally {
      setSending(false);
    }
  };

  const onTogglePin = async (c: AiTutorConversation) => {
    try {
      await aiTutorService.updateConversation(c.id, { pinned: !c.pinned });
      await loadConvos();
    } catch (e) {
      const msg = getApiErrorMessage(e, "Could not update conversation.");
      setActionError(msg);
      toast({ variant: "destructive", title: "Action failed", description: msg });
    }
  };

  const onArchive = async (c: AiTutorConversation) => {
    try {
      await aiTutorService.updateConversation(c.id, { archive: true });
      if (c.id === activeId) setActiveId(null);
      await loadConvos();
    } catch (e) {
      const msg = getApiErrorMessage(e, "Could not archive conversation.");
      setActionError(msg);
      toast({ variant: "destructive", title: "Action failed", description: msg });
    }
  };

  const onDelete = async (c: AiTutorConversation) => {
    try {
      await aiTutorService.deleteConversation(c.id);
      if (c.id === activeId) setActiveId(null);
      await loadConvos();
    } catch (e) {
      const msg = getApiErrorMessage(e, "Could not delete conversation.");
      setActionError(msg);
      toast({ variant: "destructive", title: "Action failed", description: msg });
    }
  };

  const activeTitle =
    active?.title && active.title !== "New conversation"
      ? active.title
      : "New conversation";

  return (
    <div
      className={cn(
        "flex h-full min-h-0 w-full flex-1 flex-col gap-4 overflow-hidden px-4 pb-4 pt-6 sm:px-6 lg:px-8 lg:pt-8",
        "bg-[color:var(--app-bg)] text-[color:var(--app-text)]"
      )}
    >
      <header className="flex w-full shrink-0 flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">AI Tutor</h1>
          <p className="mt-1 max-w-2xl text-sm text-[color:var(--app-muted)]">
            Explanations, quizzes and exam-style reasoning on any topic you&apos;re studying.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-2.5 py-1 text-xs text-[color:var(--app-muted)]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          For education only, not medical advice
        </span>
      </header>

      {actionError && (
        <div className="w-full shrink-0">
          <Alert className="border-amber-200/90 bg-amber-50/95 text-amber-950 shadow-sm backdrop-blur-sm dark:bg-amber-950/30 dark:text-amber-50">
            <AlertDescription className="flex flex-wrap items-start justify-between gap-3">
              <span className="leading-relaxed">{actionError}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 shrink-0 text-amber-900 hover:bg-amber-100/90 dark:text-amber-100 dark:hover:bg-amber-900/40"
                onClick={() => setActionError(null)}
              >
                Dismiss
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      )}

      <div className="grid min-h-0 w-full min-w-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,2fr)] gap-4 lg:min-h-0 lg:grid-cols-[minmax(260px,300px)_1fr] lg:grid-rows-1 lg:gap-5">
        {/* Sidebar */}
        <Card
          className={cn(
            APP_GLASS_CARD,
            "flex min-h-0 flex-col gap-0 overflow-hidden py-0"
          )}
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-[color:var(--app-border)] px-4 py-3">
            <MessagesSquare className="h-4 w-4 text-[color:var(--app-muted)]" aria-hidden />
            <p className="text-sm font-semibold">Your chats</p>
          </div>
          <CardContent className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
            <Button
              onClick={onNewChat}
              disabled={creating}
              variant="outline"
              className="h-9 w-full shrink-0 gap-1.5"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              New conversation
            </Button>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain pr-0.5">
              {convos.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[color:var(--app-border)] px-4 py-10 text-center">
                  <MessageCircle className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-slate-500" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No chats yet</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Start with a prompt below or tap{" "}
                    <span className="font-medium text-primary-700 dark:text-primary-300">New conversation</span>.
                  </p>
                </div>
              ) : (
                convos.map((c) => (
                  <div
                    key={c.id}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setActiveId(c.id);
                      }
                    }}
                    className={`group flex cursor-pointer items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-all ${
                      c.id === activeId
                        ? "border-transparent bg-[rgba(var(--color-primary-500-rgb),0.1)]"
                        : "border-transparent bg-transparent hover:bg-[color:var(--app-elevated)] dark:hover:bg-white/5"
                    }`}
                    onClick={() => setActiveId(c.id)}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                        c.id === activeId
                          ? "bg-[rgba(var(--color-primary-500-rgb),0.16)] text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]"
                          : "bg-[color:var(--app-elevated)] text-[color:var(--app-muted)] dark:bg-white/5"
                      }`}
                    >
                      <MessageCircle className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="line-clamp-2 text-sm font-medium leading-snug text-slate-900 dark:text-slate-100">
                          {c.title}
                        </span>
                        <span className="shrink-0 text-[10px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                          {formatRelativeShort(c.lastMessageAt)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        {c.pinned && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium uppercase tracking-wide text-primary-600 dark:text-primary-400">
                            <Pin className="h-3 w-3" />
                            Pinned
                          </span>
                        )}
                        <div className="ml-auto flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onTogglePin(c);
                            }}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100"
                            aria-label={c.pinned ? "Unpin" : "Pin"}
                          >
                            {c.pinned ? (
                              <PinOff className="h-3.5 w-3.5" />
                            ) : (
                              <Pin className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onArchive(c);
                            }}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100"
                            aria-label="Archive"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(c);
                            }}
                            className="rounded-md p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50"
                            aria-label="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Main thread */}
        <Card
          className={cn(
            APP_GLASS_CARD,
            "relative flex min-h-0 flex-col gap-0 overflow-hidden py-0"
          )}
        >
          {active && active.messages.length > 0 && (
            <div className="shrink-0 border-b border-[color:var(--app-border)] px-5 py-3">
              <p className="line-clamp-1 text-sm font-semibold">{activeTitle}</p>
            </div>
          )}

          <div
            ref={scrollRef}
            className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6"
          >
            {!active || active.messages.length === 0 ? (
              <div className="relative flex w-full flex-col items-stretch px-0 py-6">
                <div className="relative flex flex-col items-center text-center">
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[color:var(--color-primary-600)]">
                    <Bot className="h-7 w-7 text-white" strokeWidth={1.5} />
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight">
                    Where should we focus today?
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    Pick a starter or type your own question. Long-form answers stay in this
                    pane. Scroll inside the chat, not the whole page.
                  </p>
                </div>

                <div className="relative mt-8 grid w-full gap-2.5 sm:grid-cols-2">
                  {STARTERS.map(({ text, hint, icon: Icon }) => (
                    <button
                      key={text}
                      type="button"
                      onClick={() => onSend(text)}
                      className="group flex gap-2.5 rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-3 text-left transition-colors hover:border-[rgba(var(--color-primary-500-rgb),0.45)] hover:bg-[color:var(--app-elevated)]"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700 transition group-hover:bg-primary-100 dark:bg-primary-950/60 dark:text-primary-300 dark:ring-1 dark:ring-primary-500/20 dark:group-hover:bg-primary-900/50">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]">
                          {hint}
                        </span>
                        <span className="mt-1 block text-sm font-medium leading-snug text-slate-800 dark:text-slate-200">
                          {text}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="w-full space-y-4 pb-4">
                {active.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex w-full min-w-0 gap-3 ${m.role === "USER" ? "justify-end" : "justify-start"}`}
                  >
                    {m.role !== "USER" && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[rgba(var(--color-primary-500-rgb),0.14)] text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]">
                        <Bot className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </div>
                    )}
                    <div
                      className={`min-w-0 rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        m.role === "USER"
                          ? "max-w-[min(100%,42rem)] shrink-0 rounded-tr-sm bg-[color:var(--color-primary-600)] text-white"
                          : "max-w-none flex-1 rounded-tl-sm border border-[color:var(--app-border)] bg-[color:var(--app-elevated)] text-[color:var(--app-text)] dark:bg-white/5"
                      }`}
                    >
                      {m.role === "USER" ? (
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      ) : (
                        <div className="prose prose-sm max-w-none dark:prose-invert prose-p:my-2 prose-headings:my-3 [&>:first-child]:mt-0">
                          <MarkdownContent variant="assistant">{m.content}</MarkdownContent>
                        </div>
                      )}
                      <p
                        className={`mt-2 text-[10px] font-medium tabular-nums ${
                          m.role === "USER" ? "text-white/75" : "text-slate-400"
                        }`}
                      >
                        {formatRelativeShort(m.createdAt)}
                      </p>
                    </div>
                    {m.role === "USER" && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-white dark:bg-white/15 dark:text-slate-100">
                        <User className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </div>
                    )}
                  </div>
                ))}
                {sending && (
                  <div className="flex items-center gap-2 pl-12 text-sm text-slate-500">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 dark:bg-primary-900/40">
                      <Bot className="h-4 w-4 text-primary-600 dark:text-primary-400" />
                    </span>
                    <Loader2 className="h-4 w-4 animate-spin text-primary-500 dark:text-primary-400" />
                    <span className="font-medium">Thinking…</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-[color:var(--app-border)] p-3">
            <div className="flex w-full min-w-0 items-end gap-2.5">
              <div className="relative min-w-0 flex-1">
                <Textarea
                  placeholder="Ask a mechanism, request a quiz, or paste a vignette…"
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      onSend();
                    }
                  }}
                  className="min-h-[44px] resize-none rounded-lg border-slate-200/90 bg-white pr-3 text-sm text-slate-900 shadow-inner ring-0 transition placeholder:text-slate-400 focus-visible:ring-[1.5px] focus-visible:ring-primary-500/30 dark:border-white/10 dark:bg-slate-900/90 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:border-white/15 dark:bg-slate-800 dark:text-slate-300">
                    Enter
                  </kbd>{" "}
                  to send ·{" "}
                  <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:border-white/15 dark:bg-slate-800 dark:text-slate-300">
                    Shift+Enter
                  </kbd>{" "}
                  new line
                </p>
              </div>
              <Button
                type="button"
                size="default"
                onClick={() => onSend()}
                disabled={sending || !draft.trim()}
                className="h-11 min-w-[44px] shrink-0 rounded-lg bg-gradient-to-r from-primary-600 to-primary-700 px-4 font-medium text-white shadow-sm shadow-primary-500/20 hover:from-primary-700 hover:to-primary-800 disabled:opacity-40"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <AiTutorQuotaModal
        open={quotaModal !== null}
        onClose={() => setQuotaModal(null)}
        message={quotaModal?.message ?? ""}
        variant={quotaModal?.variant ?? "generic"}
      />
    </div>
  );
}
