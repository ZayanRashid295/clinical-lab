"use client";

import { cn } from "@/shared/utils/cn";

/** Fills MenuSystem main area (negates layout `p-3`, edge-to-edge). Follows the app's light/dark theme. */
export const INSTITUTION_PAGE_OUTER = cn(
  "-m-3 flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden",
  "bg-gradient-to-b from-gray-50 via-white to-gray-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950",
  "text-slate-900 dark:text-slate-100",
);

/** Summary chip in page header — readable on dark backgrounds (no light `primary-50` bleed). */
export function InstitutionStatBadge({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide",
        "border-[rgba(var(--color-primary-500-rgb),0.3)] bg-[rgba(var(--color-primary-500-rgb),0.1)] text-primary-700",
        "dark:bg-[rgba(var(--color-primary-500-rgb),0.15)] dark:text-primary-200",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Sidebar thread row — active state stays dark (no `primary-50` wash). */
export function threadListItemClass(active: boolean): string {
  return cn(
    "w-full border-b px-4 py-3.5 text-left text-sm transition-colors",
    "border-slate-200/70 dark:border-white/5",
    active
      ? "border-l-[3px] border-l-primary-500 bg-[rgba(var(--color-primary-500-rgb),0.08)] pl-[13px] dark:border-l-primary-400 dark:bg-slate-800/95"
      : cn(
          "border-l-[3px] border-l-transparent pl-[13px]",
          "hover:bg-slate-100 dark:hover:bg-slate-800/55",
        ),
  );
}

export function threadListTitleClass(active: boolean): string {
  return cn(
    "font-medium",
    active ? "text-slate-900 dark:text-slate-50" : "text-slate-800 dark:text-slate-100",
  );
}

export function threadListPreviewClass(active: boolean): string {
  return cn(
    "line-clamp-2 text-xs",
    active ? "text-slate-600 dark:text-slate-300" : "text-slate-500 dark:text-slate-400",
  );
}

export function assignmentProgressBadgeClass(status: string): string {
  const s = String(status ?? "").toUpperCase();
  const base =
    "inline-flex shrink-0 items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold capitalize";
  switch (s) {
    case "IN_PROGRESS":
      return cn(
        base,
        "border-amber-200 bg-amber-50 text-amber-800",
        "dark:border-amber-400/45 dark:bg-amber-950 dark:text-amber-100",
      );
    case "SUBMITTED":
      return cn(
        base,
        "border-sky-200 bg-sky-50 text-sky-800",
        "dark:border-sky-400/45 dark:bg-sky-950 dark:text-sky-100",
      );
    case "GRADED":
      return cn(
        base,
        "border-violet-200 bg-violet-50 text-violet-800",
        "dark:border-violet-400/45 dark:bg-violet-950 dark:text-violet-100",
      );
    case "LATE":
      return cn(
        base,
        "border-rose-200 bg-rose-50 text-rose-800",
        "dark:border-rose-400/45 dark:bg-rose-950 dark:text-rose-100",
      );
    default:
      return cn(
        base,
        "border-slate-200 bg-slate-100 text-slate-700",
        "dark:border-slate-500/45 dark:bg-slate-900 dark:text-slate-200",
      );
  }
}

export function InstitutionPageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="shrink-0 border-b border-slate-200/80 bg-white/70 px-4 py-5 backdrop-blur-md dark:border-white/10 dark:bg-white/5 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Institution
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
