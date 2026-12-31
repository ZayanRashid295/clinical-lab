"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/shared/utils/cn";
import { studentInstitutionApiService } from "@/app/services/faculty/student-institution-api.service";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

type InstContext =
  | { linked: false }
  | {
      linked: true;
      institution: { id: string; name: string };
      primaryFaculty: {
        id: string;
        firstName: string;
        lastName: string;
        email: string;
      } | null;
    };

// Same card, text and link styles as the blocks below it on the dashboard.
const CARD =
  "flex min-w-0 flex-col rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-5";
const MUTED = "text-[color:var(--app-muted)]";
const HEADER_LINK =
  "shrink-0 text-sm font-medium text-[color:var(--color-primary-600)] hover:underline dark:text-[color:var(--color-primary-400)]";
const ROWS = "mt-2 divide-y divide-[color:var(--app-border)]";

function statusLabel(status?: string) {
  const words = (status ?? "").replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function DueDate({ dueAt }: { dueAt?: string | null }) {
  if (!dueAt) return <>No due date</>;
  const due = new Date(dueAt);
  const label = due.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return due.getTime() < Date.now() ? (
    <span className="font-medium text-amber-700 dark:text-amber-400">Was due {label}</span>
  ) : (
    <>Due {label}</>
  );
}

export function DashboardInstitutionPanel() {
  const [ctx, setCtx] = useState<InstContext | null>(null);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [threads, setThreads] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const [c, a, t] = await Promise.all([
        studentInstitutionApiService.getContext(),
        studentInstitutionApiService.listAssignments(),
        studentInstitutionApiService.listMessageThreads(),
      ]);
      setCtx(c);
      setAssignments(Array.isArray(a) ? a : []);
      setThreads(Array.isArray(t) ? t : []);
    } catch {
      setCtx((known) => known ?? { linked: false });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useAutoRefresh(load, { every: 60_000 });

  if (!ctx?.linked) return null;

  const openAssignments = assignments.filter(
    (p) => p.status !== "SUBMITTED" && p.status !== "GRADED",
  );

  return (
    <div className="mb-4">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-2.5 py-1 text-xs font-medium">
          <Building2 className="h-3.5 w-3.5 text-[color:var(--color-primary-500)]" aria-hidden />
          {ctx.institution.name}
        </span>
        {ctx.primaryFaculty && (
          <span className={cn("text-sm", MUTED)}>
            Faculty contact: Dr. {ctx.primaryFaculty.firstName}{" "}
            {ctx.primaryFaculty.lastName}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <section className={cn(CARD, "xl:col-span-2")} aria-labelledby="dash-assignments">
          <div className="flex items-center justify-between gap-3">
            <h2 id="dash-assignments" className="text-sm font-semibold">
              Faculty assignments
            </h2>
            <Link href="/assignments" className={HEADER_LINK}>
              View all
            </Link>
          </div>
          <p className={cn("mt-1 text-xs", MUTED)}>
            {openAssignments.length} open · {assignments.length} total
          </p>
          {openAssignments.length === 0 ? (
            <p className={cn("mt-3 text-sm", MUTED)}>No open assignments.</p>
          ) : (
            <ul className={ROWS}>
              {openAssignments.slice(0, 3).map((p: any) => (
                <li
                  key={p.id}
                  className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{p.assignment?.title}</p>
                    <p className={cn("mt-0.5 text-xs", MUTED)}>
                      <DueDate dueAt={p.assignment?.dueAt} />
                    </p>
                  </div>
                  <span className={cn("shrink-0 text-xs font-medium", MUTED)}>
                    {statusLabel(p.status)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={CARD} aria-labelledby="dash-faculty-messages">
          <div className="flex items-center justify-between gap-3">
            <h2 id="dash-faculty-messages" className="text-sm font-semibold">
              Messages from faculty
            </h2>
            <Link href="/messages" className={HEADER_LINK}>
              Open
            </Link>
          </div>
          <p className={cn("mt-1 text-xs", MUTED)}>
            {threads.length} conversation{threads.length === 1 ? "" : "s"}
          </p>
          {threads.length > 0 && (
            <ul className={ROWS}>
              {threads.slice(0, 2).map((t: any) => (
                <li key={t.id} className="py-2.5">
                  <p className="text-sm font-medium">
                    {t.faculty?.firstName} {t.faculty?.lastName}
                  </p>
                  <p className={cn("mt-0.5 truncate text-xs", MUTED)}>
                    {t.lastMessage?.content ?? "No messages yet"}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {ctx.primaryFaculty && (
            <div className="mt-auto pt-3">
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link href={`/messages?facultyId=${ctx.primaryFaculty.id}`}>
                  <GraduationCap className="mr-2 h-4 w-4" />
                  Message your faculty contact
                </Link>
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
