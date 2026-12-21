/**
 * Shared page building blocks for signed-in pages.
 *
 * One look everywhere: flat app background, white/zinc surfaces with a hairline
 * border (no gradients, glass or heavy shadows), one header style, and the same
 * horizontal padding as the top navbar so edges line up.
 */
import * as React from "react";
import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { cn } from "@/shared/utils/cn";

/** Surface used by cards and panels. */
export const SURFACE =
  "rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] text-[color:var(--app-text)]";

export const MUTED = "text-[color:var(--app-muted)]";

/** Page wrapper: background + padding. `width="narrow"` for settings-style pages. */
export function PageShell({
  children,
  className,
  width = "full",
}: {
  children: React.ReactNode;
  className?: string;
  width?: "full" | "narrow";
}) {
  return (
    <div className={cn("min-h-full w-full bg-[color:var(--app-bg)] text-[color:var(--app-text)]", className)}>
      <div
        className={cn(
          "w-full px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-8",
          width === "narrow" && "mx-auto max-w-4xl"
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Page title row: title, one-line description, actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
  icon: Icon,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <header className={cn("mb-6 flex flex-wrap items-start justify-between gap-4 lg:mb-8", className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[rgba(var(--color-primary-500-rgb),0.12)] text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {description && <p className={cn("mt-1 max-w-2xl text-sm", MUTED)}>{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Titled group of content inside a page. */
export function Section({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("mb-8", className)}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            {title && <h2 className="text-base font-semibold tracking-tight">{title}</h2>}
            {description && <p className={cn("mt-0.5 text-sm", MUTED)}>{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Plain surface panel. */
export function Panel({
  children,
  className,
  padded = true,
}: {
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return <div className={cn(SURFACE, padded && "p-5", className)}>{children}</div>;
}

/** Number tile: label, big value, optional hint and progress bar. */
export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  progress,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  progress?: number;
  className?: string;
}) {
  return (
    <div className={cn(SURFACE, "p-5", className)} data-testid={`card-stat-${label.toLowerCase().replace(/\s+/g, "-")}`}>
      <div className="flex items-center justify-between gap-2">
        <p className={cn("text-sm font-medium", MUTED)}>{label}</p>
        {Icon && <Icon className="h-4 w-4 text-[color:var(--color-primary-500)]" aria-hidden />}
      </div>
      <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint && <p className={cn("mt-1 text-xs", MUTED)}>{hint}</p>}
      {progress !== undefined && (
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[color:var(--app-elevated)] dark:bg-white/10">
          <div
            className="h-full rounded-full bg-[color:var(--color-primary-500)] transition-[width] duration-500"
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
      )}
    </div>
  );
}

/** Whole-card link: icon, title, description, arrow on hover. */
export function ActionCard({
  href,
  title,
  description,
  icon: Icon,
  badge,
  className,
}: {
  href: string;
  title: string;
  description?: string;
  icon: LucideIcon;
  badge?: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        SURFACE,
        "group flex items-start gap-4 p-5 transition-colors hover:border-[rgba(var(--color-primary-500-rgb),0.45)] hover:bg-[color:var(--app-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-primary-500)]",
        className
      )}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[rgba(var(--color-primary-500-rgb),0.12)] text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="font-medium">{title}</span>
          {badge}
        </span>
        {description && <span className={cn("mt-1 block text-sm leading-relaxed", MUTED)}>{description}</span>}
      </span>
      <ArrowRight
        className={cn("mt-1 h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5", MUTED)}
        aria-hidden
      />
    </Link>
  );
}

/** Empty / zero state. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(SURFACE, "flex flex-col items-center px-6 py-12 text-center", className)}>
      {Icon && (
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[color:var(--app-elevated)] dark:bg-white/5">
          <Icon className={cn("h-5 w-5", MUTED)} aria-hidden />
        </span>
      )}
      <p className="font-medium">{title}</p>
      {description && <p className={cn("mt-1 max-w-sm text-sm", MUTED)}>{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
