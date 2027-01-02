"use client";

import React, { useState } from "react";
import { Archive, ArchiveRestore, ArrowLeft, Pin, PinOff, Plus, Search, Trash2 } from "lucide-react";
import type { AiTutorConversation } from "@/app/services/launch";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/utils/cn";
import { ActionMenu } from "./ActionMenu";

const GROUPS = ["Pinned", "Today", "Yesterday", "Previous 7 days", "Older"] as const;

function groupOf(chat: AiTutorConversation): (typeof GROUPS)[number] {
  if (chat.pinned) return "Pinned";
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const at = new Date(chat.lastMessageAt).getTime();
  const days = Math.ceil((midnight.getTime() - at) / 86_400_000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days <= 7 ? "Previous 7 days" : "Older";
}

const LINK =
  "font-medium text-[color:var(--color-primary-600)] hover:underline dark:text-[color:var(--color-primary-400)]";

/** With fewer chats than this, a search box only takes up room. */
const SEARCH_FROM = 9;

export function AiTutorChatList({
  chats,
  failed,
  onRetry,
  archived,
  onShowArchived,
  activeId,
  onOpen,
  onNew,
  onPin,
  onArchive,
  onDelete,
}: {
  /** Null while loading. */
  chats: AiTutorConversation[] | null;
  /** The chats could not be loaded. */
  failed: boolean;
  onRetry: () => void;
  /** Shows the archived chats instead. */
  archived: boolean;
  onShowArchived: (archived: boolean) => void;
  activeId: string | null;
  onOpen: (chat: AiTutorConversation) => void;
  onNew: () => void;
  onPin: (chat: AiTutorConversation) => void;
  /** Archives a chat, or brings an archived one back. */
  onArchive: (chat: AiTutorConversation) => void;
  onDelete: (chat: AiTutorConversation) => void;
}) {
  const [query, setQuery] = useState("");
  const searchable = (chats?.length ?? 0) >= SEARCH_FROM;
  const wanted = searchable ? query.trim().toLowerCase() : "";
  const shown = (chats ?? []).filter((chat) => chat.title.toLowerCase().includes(wanted));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-2 p-3">
        <Button onClick={onNew} variant="outline" className="h-10 w-full gap-1.5 lg:h-9">
          <Plus className="h-4 w-4" aria-hidden />
          New conversation
        </Button>
        {searchable && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--app-muted)]" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your chats"
              aria-label="Search your chats"
              className="h-10 w-full rounded-lg border border-[color:var(--app-border)] bg-[color:var(--app-surface)] pl-9 pr-3 text-base placeholder:text-[color:var(--app-muted)] focus:outline-none focus:ring-2 focus:ring-[rgba(var(--color-primary-500-rgb),0.4)] sm:text-sm lg:h-9"
            />
          </div>
        )}
      </div>

      <nav aria-label={archived ? "Archived chats" : "Your chats"} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        {failed && chats === null ? (
          <p className="px-2 pt-4 text-sm leading-relaxed text-[color:var(--app-muted)]">
            Your chats could not be loaded.{" "}
            <button type="button" onClick={onRetry} className={LINK}>
              Try again
            </button>
          </p>
        ) : chats === null ? (
          <div className="space-y-2 pt-1" aria-hidden>
            {[80, 60, 70].map((width) => (
              <div key={width} className="h-8 animate-pulse rounded-lg bg-[color:var(--app-elevated)]" style={{ width: `${width}%` }} />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <p className="px-2 pt-4 text-sm leading-relaxed text-[color:var(--app-muted)]">
            {wanted
              ? "No chat matches your search."
              : archived
              ? "No archived chats."
              : "No chats yet. Ask something, and the chat is kept here."}
          </p>
        ) : (
          GROUPS.map((group) => {
            const members = shown.filter((chat) => groupOf(chat) === group);
            if (members.length === 0) return null;
            return (
              <section key={group} className="mb-4 last:mb-0">
                <h3 className="px-2 pb-1 text-xs font-medium text-[color:var(--app-muted)]">{group}</h3>
                <ul>
                  {members.map((chat) => {
                    const active = chat.id === activeId;
                    return (
                      <li
                        key={chat.id}
                        className={cn(
                          "group flex items-center rounded-lg transition-colors",
                          active
                            ? "bg-[rgba(var(--color-primary-500-rgb),0.12)]"
                            : "hover:bg-[color:var(--app-elevated)]"
                        )}
                      >
                        <button
                          type="button"
                          data-testid="tutor-chat"
                          onClick={() => onOpen(chat)}
                          aria-current={active ? "true" : undefined}
                          title={chat.title}
                          className={cn(
                            "min-w-0 flex-1 truncate rounded-lg py-3 pl-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(var(--color-primary-500-rgb),0.5)] lg:py-2",
                            active && "font-medium"
                          )}
                        >
                          {chat.title}
                        </button>
                        <ActionMenu
                          label={`Options for ${chat.title}`}
                          className="h-8 w-8 p-0 text-[color:var(--app-muted)] focus-visible:opacity-100 data-[state=open]:opacity-100 group-hover:opacity-100 lg:opacity-0"
                          actions={[
                            ...(archived
                              ? [{ label: "Move back", icon: ArchiveRestore, run: () => onArchive(chat) }]
                              : [
                                  chat.pinned
                                    ? { label: "Unpin", icon: PinOff, run: () => onPin(chat) }
                                    : { label: "Pin", icon: Pin, run: () => onPin(chat) },
                                  { label: "Archive", icon: Archive, run: () => onArchive(chat) },
                                ]),
                            { label: "Delete", icon: Trash2, run: () => onDelete(chat), danger: true },
                          ]}
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })
        )}
      </nav>

      <div className="shrink-0 border-t border-[color:var(--app-border)] p-2">
        <button
          type="button"
          onClick={() => {
            setQuery("");
            onShowArchived(!archived);
          }}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-[color:var(--app-muted)] transition-colors hover:bg-[color:var(--app-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(var(--color-primary-500-rgb),0.5)] lg:py-2"
        >
          {archived ? <ArrowLeft className="h-4 w-4" aria-hidden /> : <Archive className="h-4 w-4" aria-hidden />}
          {archived ? "Back to your chats" : "Archived chats"}
        </button>
      </div>
    </div>
  );
}
