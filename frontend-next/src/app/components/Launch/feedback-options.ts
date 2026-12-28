import { authService } from "@/shared";
import type { FeedbackCategory, FeedbackPriority, FeedbackStatus } from "@/app/services/launch";

export const MAX_SUBJECT = 190;
export const MAX_TICKET_TEXT = 10_000;

export const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  GENERAL: "General",
  BUG: "Bug report",
  FEATURE_REQUEST: "Feature request",
  CONTENT: "Content issue",
  BILLING: "Billing",
  ACCOUNT: "Account",
};

export const PRIORITY_LABELS: Record<FeedbackPriority, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
  URGENT: "Urgent",
};

export const STATUS_COLORS: Record<FeedbackStatus, string> = {
  OPEN: "bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200",
  IN_PROGRESS: "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
  WAITING_USER: "bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-200",
  RESOLVED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
  CLOSED: "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-slate-300",
};

export const STATUSES = Object.keys(STATUS_COLORS) as FeedbackStatus[];

export const statusLabel = (status: FeedbackStatus, forSupport: boolean) =>
  ({
    OPEN: "Open",
    IN_PROGRESS: "In progress",
    WAITING_USER: forSupport ? "Waiting for user" : "Waiting for you",
    RESOLVED: "Resolved",
    CLOSED: "Closed",
  })[status];

/** Staff who answer tickets; the server checks this again. */
export function isSupport(): boolean {
  const roles: unknown[] = authService.getCurrentUser()?.roles ?? [];
  return roles.some((role: any) =>
    ["SUPERADMIN", "ADMIN"].includes(
      String(typeof role === "string" ? role : role?.name ?? role?.role?.name ?? "").toUpperCase()
    )
  );
}
