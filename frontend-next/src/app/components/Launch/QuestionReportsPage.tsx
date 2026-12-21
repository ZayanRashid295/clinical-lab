"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Textarea } from "@/shared/ui/textarea";
import {
  Flag,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock3,
  XCircle,
  ShieldQuestion,
  ShieldCheck,
} from "lucide-react";
import {
  questionReportsService,
  onNotification,
  type QuestionReport,
  type QuestionReportStatus,
} from "@/app/services/launch";
import { authService } from "@/shared";
import { UserIdentity } from "@/shared/components/Common/UserIdentity";
import { useToast } from "@/shared/ui/use-toast";
import { toastApiError } from "@/app/services/base/api-http-error";
import { cn } from "@/shared/utils/cn";
import {
  APP_GLASS_CARD,
  APP_PAGE_PADDING,
  APP_PAGE_SHELL,
} from "@/app/config/app-shell";

const STATUSES: QuestionReportStatus[] = [
  "OPEN",
  "TRIAGED",
  "ACCEPTED",
  "REJECTED",
  "RESOLVED",
];

const STATUS: Record<
  QuestionReportStatus,
  { color: string; Icon: any; label: string }
> = {
  OPEN: { color: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-200", Icon: AlertCircle, label: "Open" },
  TRIAGED: {
    color: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-200",
    Icon: Clock3,
    label: "Triaged",
  },
  ACCEPTED: {
    color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200",
    Icon: CheckCircle2,
    label: "Accepted",
  },
  REJECTED: {
    color: "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200",
    Icon: XCircle,
    label: "Rejected",
  },
  RESOLVED: {
    color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200",
    Icon: CheckCircle2,
    label: "Resolved",
  },
};

function normalizeRoles(user: any): string[] {
  const raw = user?.roles ?? [];
  return raw
    .map((r: any) =>
      typeof r === "string"
        ? r.toUpperCase()
        : String(r?.name || r?.role?.name || "").toUpperCase()
    )
    .filter(Boolean);
}

export default function QuestionReportsPage() {
  const [isStaff, setIsStaff] = useState(false);
  const [items, setItems] = useState<QuestionReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<QuestionReportStatus | "ALL">(
    "ALL"
  );

  useEffect(() => {
    try {
      const u = authService.getCurrentUser?.();
      const roles = normalizeRoles(u);
      setIsStaff(roles.some((r) => ["SUPERADMIN", "ADMIN"].includes(r)));
    } catch {
      setIsStaff(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = isStaff
        ? await questionReportsService.listAll(
            statusFilter === "ALL" ? {} : { status: statusFilter }
          )
        : await questionReportsService.listMine();
      setItems(Array.isArray(list) ? list : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [isStaff, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  // Live refresh on report-related notifications
  useEffect(() => {
    return onNotification((n) => {
      if (n.type === "QUESTION_REPORT_UPDATE") load();
    });
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: items.length };
    for (const r of items) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [items]);

  return (
    <div
      className={cn(
        APP_PAGE_SHELL,
        APP_PAGE_PADDING,
        "space-y-4 w-full max-w-none"
      )}
    >
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-[color:var(--app-text)]">
          {isStaff ? (
            <ShieldCheck className="text-primary-600 dark:text-primary-400" />
          ) : (
            <Flag className="text-rose-600 dark:text-rose-400" />
          )}
          {isStaff ? "Reports Triage" : "My Question Reports"}
        </h1>
        <p className="text-muted-foreground mt-1">
          {isStaff
            ? "Review and resolve question reports submitted by students."
            : "Track the status of questions you've flagged for review."}
        </p>
      </div>

      {!isStaff && (
        <Card className="border-[rgba(var(--color-primary-500-rgb),0.25)] bg-[rgba(var(--color-primary-500-rgb),0.06)] dark:bg-[rgba(var(--color-primary-500-rgb),0.1)]">
          <CardContent className="p-4 flex items-start gap-3 text-sm">
            <ShieldQuestion className="h-5 w-5 text-primary-600 dark:text-primary-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-foreground">
                Spotted an issue with a question?
              </p>
              <p className="text-muted-foreground mt-0.5">
                Click the flag icon next to any question in the question bank or
                test session to report it. Our content team reviews every
                report.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        <div className="space-y-4 min-w-0">
          {isStaff && (
            <div className="flex flex-wrap gap-1.5">
              {(["ALL", ...STATUSES] as const).map((s) => (
                <Button
                  key={s}
                  size="sm"
                  variant={statusFilter === s ? "default" : "outline"}
                  onClick={() => setStatusFilter(s as any)}
                  className="gap-1"
                >
                  {(s.charAt(0) + s.slice(1).toLowerCase()).replace(/_/g, " ")}
                  {counts[s] !== undefined && (
                    <span className="ml-1 text-xs opacity-70">({counts[s]})</span>
                  )}
                </Button>
              ))}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center p-12 text-muted-foreground">
              <Loader2 className="animate-spin mr-2" /> Loading…
            </div>
          ) : items.length === 0 ? (
            <Card className={cn(APP_GLASS_CARD)}>
              <CardContent className="p-12 text-center text-muted-foreground">
                <Flag
                  className="mx-auto mb-3 text-gray-300 dark:text-slate-600"
                  size={42}
                />
                <p className="font-medium">
                  {isStaff
                    ? "No reports to triage."
                    : "You haven't reported any questions yet."}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {items.map((r) => (
                <ReportRow
                  key={r.id}
                  report={r}
                  isStaff={isStaff}
                  onUpdated={load}
                />
              ))}
            </div>
          )}
        </div>

        {isStaff ? (
          <div className="space-y-4 lg:sticky lg:top-6">
            <Card className={cn(APP_GLASS_CARD)}>
              <CardHeader>
                <CardTitle className="text-base">Overview</CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-semibold">{counts.ALL ?? 0}</span>
                </div>
                {STATUSES.map((s) => (
                  <div key={s} className="flex items-center justify-between">
                    <span className="text-muted-foreground">{s}</span>
                    <span className="font-semibold">{counts[s] ?? 0}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="hidden lg:block" />
        )}
      </div>
    </div>
  );
}

function ReportRow({
  report,
  isStaff,
  onUpdated,
}: {
  report: QuestionReport;
  isStaff: boolean;
  onUpdated: () => void;
}) {
  const { toast } = useToast();
  const meta = STATUS[report.status];
  const [editing, setEditing] = useState(false);
  const [resolution, setResolution] = useState(report.resolution ?? "");
  const [saving, setSaving] = useState<QuestionReportStatus | null>(null);

  const setStatus = async (status: QuestionReportStatus) => {
    setSaving(status);
    try {
      await questionReportsService.update(report.id, {
        status,
        resolution: resolution || undefined,
      });
      setEditing(false);
      onUpdated();
    } catch (e) {
      toastApiError(toast, e, "Couldn’t update report");
    } finally {
      setSaving(null);
    }
  };

  return (
    <Card className={cn(APP_GLASS_CARD)}>
      <CardContent className="p-4 flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className={meta.color + " gap-1"}>
              <meta.Icon className="h-3 w-3" />
              {meta.label}
            </Badge>
            <Badge variant="outline">{report.reason.replace("_", " ")}</Badge>
            <span className="text-xs text-muted-foreground font-mono truncate">
              Q: {report.questionId.slice(0, 12)}…
            </span>
            {isStaff && (
              <div className="ml-auto">
                <UserIdentity
                  user={(report as any).reporter}
                  fallbackId={report.reporterId}
                  avatarClassName="size-6"
                  nameClassName="text-xs font-semibold"
                  subtitle="Reporter"
                />
              </div>
            )}
          </div>
          {report.details && (
            <p className="text-sm mt-2 line-clamp-3">{report.details}</p>
          )}
          {report.resolution && !editing && (
            <div className="mt-2 p-2 rounded bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 text-sm">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                Resolution
              </p>
              <p className="text-emerald-900 dark:text-emerald-100 mt-0.5">
                {report.resolution}
              </p>
            </div>
          )}
          <p className="text-xs text-muted-foreground mt-2">
            Reported {new Date(report.createdAt).toLocaleString()}
            {report.resolvedAt &&
              ` • Resolved ${new Date(report.resolvedAt).toLocaleString()}`}
          </p>

          {isStaff && (
            <div className="mt-3 space-y-2">
              {editing ? (
                <Textarea
                  rows={2}
                  placeholder="Resolution note (optional)…"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                />
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEditing(true)}
                >
                  Add resolution note
                </Button>
              )}
              <div className="flex flex-wrap gap-1.5">
                {STATUSES.filter((s) => s !== report.status).map((s) => (
                  <Button
                    key={s}
                    size="sm"
                    variant="outline"
                    disabled={saving !== null}
                    onClick={() => setStatus(s)}
                  >
                    {saving === s && (
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    )}
                    Mark {s.toLowerCase()}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
