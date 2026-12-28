import type { DiscussionContext } from "@/app/services/launch";
import { authService } from "@/shared";

export const MAX_TITLE = 200;
export const MAX_BODY = 10_000;

/** Categories students can choose. */
export const CATEGORIES: Array<{ value: DiscussionContext; label: string }> = [
  { value: "GENERAL", label: "General" },
  { value: "QUESTION", label: "Question" },
];

/** Also names the categories older discussions may still have. */
export const categoryLabel = (context: DiscussionContext) =>
  context.charAt(0) + context.slice(1).toLowerCase();

export const replyCountLabel = (n: number) => `${n} ${n === 1 ? "reply" : "replies"}`;

/** "just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? "yesterday" : `${days} days ago`;
  return `on ${new Date(iso).toLocaleDateString([], { dateStyle: "medium" })}`;
}

/** Post text as one plain line for the list, without formatting characters. */
export const plainPreview = (markdown: string) =>
  markdown
    .slice(0, 600)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+])\s+/gm, "")
    .replace(/(\*\*|__|~~|`+)/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Staff can pin, close and delete any discussion; the server checks this again. */
export function isModerator(): boolean {
  const roles: unknown[] = authService.getCurrentUser()?.roles ?? [];
  return roles.some((role: any) =>
    ["SUPERADMIN", "ADMIN", "FACULTY"].includes(
      String(typeof role === "string" ? role : role?.name ?? role?.role?.name ?? "").toUpperCase()
    )
  );
}
