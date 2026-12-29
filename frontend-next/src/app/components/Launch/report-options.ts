import type { QuestionReportReason, QuestionReportStatus } from "@/app/services/launch";

export const MAX_REPORT_TEXT = 2_000;

export const REASON_LABELS: Record<QuestionReportReason, string> = {
  INCORRECT_ANSWER: "Wrong answer",
  TYPO: "Typing mistake",
  UNCLEAR: "Unclear",
  OUTDATED: "Outdated",
  DUPLICATE: "Duplicate",
  OFFENSIVE: "Offensive",
  OTHER: "Something else",
};

export const REPORT_STATUS_LABELS: Record<QuestionReportStatus, string> = {
  OPEN: "Open",
  TRIAGED: "In review",
  ACCEPTED: "Accepted",
  REJECTED: "Declined",
  RESOLVED: "Resolved",
};

export const REPORT_STATUS_COLORS: Record<QuestionReportStatus, string> = {
  OPEN: "bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200",
  TRIAGED: "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
  ACCEPTED: "bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-200",
  REJECTED: "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-slate-300",
  RESOLVED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
};

export const REPORT_STATUSES = Object.keys(REPORT_STATUS_LABELS) as QuestionReportStatus[];
