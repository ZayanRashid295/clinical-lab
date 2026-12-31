"use client";

import React, { useEffect, useMemo, useState, useRef } from "react";
import { useRouter } from "next/router";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Skeleton } from "@/shared/ui/skeleton";
import {
  Plus,
  Loader2,
  RefreshCw,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Edit,
  Target,
} from "lucide-react";
import {
  studyPlansService,
  type StudyPlan,
  type StudyTask,
  type StudyTaskStatus,
} from "@/app/services/student";
import type {
  CreateStudyPlanPayload,
  CreateStudyTaskPayload,
} from "@/app/services/student/study-plans.service";
import {
  getApiErrorMessage,
  isSubscriptionUpgradeRequiredError,
} from "@/app/services/base/api-http-error";
import { useSubscriptionUpgradeModal } from "@/hooks/useSubscriptionUpgradeModal";
import { useConfirm } from "@/hooks/useConfirm";
import { APP_GLASS_CARD, APP_PAGE_PADDING, APP_PAGE_SHELL } from "@/app/config/app-shell";
import { cn } from "@/shared/utils/cn";
import { PlanDialog, TaskDialog, typeLabel } from "./StudyPlanDialogs";
import { dateTime } from "@/app/utils/test-labels";
import { dateLabel, daysLeft, daysUntilStart, planStage, taskState, type TaskState } from "./study-plan-dates";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

/** Completed tasks shown before "Show all". */
const COMPLETED_SHOWN = 20;

type OpenDialog =
  | { kind: "task"; task: StudyTask | null }
  | { kind: "plan"; plan: StudyPlan | null };

export default function StudyPlannerPage() {
  const router = useRouter();
  const { confirm } = useConfirm();
  const { openUpgrade, UpgradeModal } = useSubscriptionUpgradeModal("Study Planner");
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  /** Until the first load succeeds we can't tell whether there is a plan. */
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [showAllCompleted, setShowAllCompleted] = useState(false);

  /** A refresh that started before a change must not undo it on the page. */
  const latest = useRef(0);

  /** `quiet` keeps what is on the page while loading, and when it fails. */
  const load = async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    if (!quiet) {
      setLoading(true);
      setError(null);
    }
    try {
      const [activePlan, allTasks] = await Promise.all([
        studyPlansService.getActive(),
        studyPlansService.listTasks(),
      ]);
      if (request !== latest.current) return;
      // Without a plan the server sends an empty answer.
      setPlan(activePlan?.id ? activePlan : null);
      setTasks(allTasks);
      setLoaded(true);
    } catch (e: unknown) {
      if (quiet) return;
      if (isSubscriptionUpgradeRequiredError(e)) {
        setPlan(null);
        setTasks([]);
        setLoaded(true);
        openUpgrade();
      } else {
        setError(getApiErrorMessage(e, "Could not load your study plan."));
      }
    } finally {
      if (!quiet) setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useAutoRefresh(() => load(true), { every: 60_000 });

  // Open the new plan window if the link asks for it
  useEffect(() => {
    if (router.query?.action === "create" && loaded && !plan) {
      setDialog({ kind: "plan", plan: null });
    }
  }, [router.query, loaded, plan]);

  const { groups, earlier } = useMemo(() => {
    const groups: Record<TaskState, StudyTask[]> = { overdue: [], today: [], upcoming: [], completed: [] };
    const earlier: StudyTask[] = [];
    const byTime = [...tasks].sort(
      (a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime()
    );
    for (const t of byTime) {
      if (plan && t.studyPlanId === plan.id) groups[taskState(t)].push(t);
      else earlier.push(t);
    }
    // The last one done comes first.
    const doneAt = (t: StudyTask) => new Date(t.completedAt ?? t.scheduledFor).getTime();
    groups.completed.sort((a, b) => doneAt(b) - doneAt(a));
    earlier.reverse();
    return { groups, earlier };
  }, [tasks, plan]);

  const completedCount = groups.completed.length;
  const totalCount =
    completedCount + groups.overdue.length + groups.today.length + groups.upcoming.length;
  const openCount = totalCount - completedCount;
  const stage = plan ? planStage(plan) : null;
  const percent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  /** Runs a change, closes the window and reloads. */
  const change = async (run: () => Promise<unknown>) => {
    latest.current++;
    try {
      await run();
    } catch (e: unknown) {
      if (!isSubscriptionUpgradeRequiredError(e)) throw e;
      setDialog(null);
      openUpgrade();
      return;
    }
    setDialog(null);
    await load();
  };

  const changeFromList = async (run: () => Promise<unknown>, fallback: string) => {
    try {
      await change(run);
    } catch (e: unknown) {
      setError(getApiErrorMessage(e, fallback));
    }
  };

  const saveTask = (task: StudyTask | null, payload: CreateStudyTaskPayload) =>
    change(() =>
      task ? studyPlansService.updateTask(task.id, payload) : studyPlansService.createTask(payload)
    );

  const savePlan = (edited: StudyPlan | null, payload: CreateStudyPlanPayload) =>
    change(() =>
      edited ? studyPlansService.updatePlan(edited.id, payload) : studyPlansService.createPlan(payload)
    );

  const removeTask = async (t: StudyTask) => {
    const ok = await confirm({
      title: "Delete task?",
      message: `"${t.title}" will be removed from your plan.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (ok) await changeFromList(() => studyPlansService.deleteTask(t.id), "Could not delete the task.");
  };

  const removePlan = async (p: StudyPlan) => {
    let next: StudyPlan | undefined;
    try {
      // Newest first, the order in which the server picks the next current plan.
      next = (await studyPlansService.listPlans()).find((other) => other.id !== p.id);
    } catch (e: unknown) {
      setError(getApiErrorMessage(e, "Could not delete the plan."));
      return;
    }
    const tasksNote =
      totalCount === 0 ? "" : totalCount === 1 ? " and its 1 task" : ` and its ${totalCount} tasks`;
    const ok = await confirm({
      title: "Delete this plan?",
      message: `"${p.name}"${tasksNote} will be deleted. You can't undo this.${
        next ? ` Your earlier plan "${next.name}" then becomes your current plan again.` : ""
      }`,
      confirmText: "Delete plan",
      variant: "danger",
    });
    if (ok) await changeFromList(() => studyPlansService.deletePlan(p.id), "Could not delete the plan.");
  };

  const setStatus = (t: StudyTask, status: StudyTaskStatus) =>
    changeFromList(() => studyPlansService.updateTask(t.id, { status }), "Could not update the task.");

  const taskActions = {
    onToggle: (t: StudyTask) => setStatus(t, t.status === "COMPLETED" ? "PENDING" : "COMPLETED"),
    onEdit: (task: StudyTask) => setDialog({ kind: "task", task }),
    onDelete: removeTask,
  };
  const moveToPlan = (t: StudyTask) =>
    changeFromList(
      () => studyPlansService.updateTask(t.id, { moveToCurrentPlan: true }),
      "Could not move the task."
    );

  return (
    <div className={cn(APP_PAGE_SHELL, APP_PAGE_PADDING, "space-y-6")} data-testid="page-study-planner">
      {UpgradeModal}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--app-text)]">Study Planner</h1>
          <p className="mt-1 text-sm text-[color:var(--app-muted)]">
            Plan, schedule, and check off your prep tasks
          </p>
        </div>
        {loaded && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => void load()} disabled={loading} aria-label="Refresh" title="Refresh">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
            <Button variant="outline" onClick={() => setDialog({ kind: "plan", plan: null })}>
              <Plus className="mr-2 h-4 w-4" /> New Plan
            </Button>
            <Button onClick={() => setDialog({ kind: "task", task: null })}>
              <Plus className="mr-2 h-4 w-4" /> Add Task
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-900/20 dark:text-red-300"
        >
          <p>{loaded ? error : "Your study plan could not be loaded. Check your connection and try again."}</p>
          {!loaded && (
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Try again
            </Button>
          )}
        </div>
      )}

      {!loaded && loading && (
        <div className="space-y-6" role="status" aria-label="Loading your study plan">
          <Skeleton className="h-52 w-full bg-slate-200 dark:bg-white/10" />
          <Skeleton className="h-32 w-full bg-slate-200 dark:bg-white/10" />
        </div>
      )}

      {loaded && plan && (
        <Card className={cn(APP_GLASS_CARD)}>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <CardTitle className="break-words">{plan.name}</CardTitle>
                {plan.description && (
                  <CardDescription className="break-words">{plan.description}</CardDescription>
                )}
                {plan.goal && (
                  <p className="mt-1 break-words text-sm text-muted-foreground">
                    <Target className="mr-1 inline h-4 w-4" /> {plan.goal}
                  </p>
                )}
                <p className="mt-1 text-sm text-muted-foreground">
                  <Calendar className="mr-1 inline h-4 w-4" />{" "}
                  {dateLabel(plan.startDate)} – {dateLabel(plan.endDate)}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "plan", plan })}>
                  <Edit className="mr-2 h-4 w-4" /> Edit
                </Button>
                <Button variant="ghost" size="sm" onClick={() => removePlan(plan)}>
                  <Trash2 className="mr-2 h-4 w-4 text-red-500" /> Delete
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {stage === "ended" && (
              <div
                role="status"
                className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
              >
                <p>This plan ended on {dateLabel(plan.endDate)}. Give it a later end date, or start a new plan.</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setDialog({ kind: "plan", plan })}>
                    Change dates
                  </Button>
                  <Button size="sm" onClick={() => setDialog({ kind: "plan", plan: null })}>
                    New plan
                  </Button>
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Stat label="Total tasks" value={totalCount} />
              <Stat label="Completed" value={completedCount} color="text-emerald-600 dark:text-emerald-400" />
              <Stat label="Overdue" value={groups.overdue.length} color="text-red-600 dark:text-red-400" />
              <Stat
                label={stage === "ahead" ? "Days until start" : "Days left"}
                value={stage === "ahead" ? daysUntilStart(plan.startDate) : daysLeft(plan.endDate)}
              />
              <Stat
                label="Progress"
                value={`${percent}%`}
                color="text-primary-600 dark:text-primary-400"
                className="col-span-2 md:col-span-1"
              />
            </div>
            <div className="mt-3 h-2 w-full rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className="h-2 rounded-full bg-primary-600 transition-all dark:bg-primary-500"
                style={{ width: `${percent}%` }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {loaded && !plan && (
        <Card className={cn(APP_GLASS_CARD)}>
          <CardContent className="p-8 text-center">
            <Calendar className="mx-auto mb-3 h-10 w-10 text-gray-400" />
            <h2 className="mb-1 text-lg font-semibold">No active plan</h2>
            <p className="mb-4 text-muted-foreground">
              Set up a study plan and we&apos;ll keep your daily tasks in line.
            </p>
            <Button onClick={() => setDialog({ kind: "plan", plan: null })}>
              <Plus className="mr-2 h-4 w-4" /> Create plan
            </Button>
          </CardContent>
        </Card>
      )}

      <TaskGroup title="Overdue" tone="overdue" tasks={groups.overdue} {...taskActions} />
      <TaskGroup title="Today" tone="today" tasks={groups.today} {...taskActions} />
      <TaskGroup title="Upcoming" tone="upcoming" tasks={groups.upcoming} {...taskActions} />
      <TaskGroup
        title="Completed"
        tone="completed"
        tasks={showAllCompleted ? groups.completed : groups.completed.slice(0, COMPLETED_SHOWN)}
        {...taskActions}
        footer={
          !showAllCompleted &&
          completedCount > COMPLETED_SHOWN && (
            <Button variant="outline" size="sm" onClick={() => setShowAllCompleted(true)}>
              Show all {completedCount} completed tasks
            </Button>
          )
        }
      />
      {earlier.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-[color:var(--app-muted)] hover:text-[color:var(--app-text)]">
            Tasks from earlier plans ({earlier.length})
          </summary>
          <div className="mt-3">
            <TaskGroup title="Earlier plans" tasks={earlier} {...taskActions} onMove={plan ? moveToPlan : undefined} />
          </div>
        </details>
      )}

      {dialog?.kind === "task" && (
        <TaskDialog
          task={dialog.task}
          plan={!dialog.task || dialog.task.studyPlanId === plan?.id ? plan : null}
          onClose={() => setDialog(null)}
          onSave={(payload) => saveTask(dialog.task, payload)}
        />
      )}
      {dialog?.kind === "plan" && (
        <PlanDialog
          plan={dialog.plan}
          replaces={plan}
          openTasks={openCount}
          onClose={() => setDialog(null)}
          onSave={(payload) => savePlan(dialog.plan, payload)}
        />
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  color = "text-foreground",
  className,
}: {
  label: string;
  value: string | number;
  color?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-md border border-slate-200/80 bg-white/70 p-3 dark:border-white/10 dark:bg-white/5",
        className
      )}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-xl font-bold", color)}>{value}</p>
    </div>
  );
}

const TONE_BORDER: Record<TaskState, string> = {
  overdue: "border-red-300/90 dark:border-red-500/35",
  today: "border-primary-300/90 dark:border-primary-600/40",
  upcoming: "border-slate-200/90 dark:border-white/10",
  completed: "border-emerald-300/90 dark:border-emerald-600/35",
};

function TaskGroup({
  title,
  tone,
  tasks,
  onToggle,
  onEdit,
  onDelete,
  onMove,
  footer,
}: {
  title: string;
  /** Left out for a mixed list, where each task shows its own state. */
  tone?: TaskState;
  tasks: StudyTask[];
  onToggle: (t: StudyTask) => Promise<void>;
  onEdit: (t: StudyTask) => void;
  onDelete: (t: StudyTask) => void;
  /** Offered on open tasks of earlier plans. */
  onMove?: (t: StudyTask) => Promise<void>;
  footer?: React.ReactNode;
}) {
  const [savingId, setSavingId] = useState<string | null>(null);
  if (tasks.length === 0) return null;

  const save = async (t: StudyTask, run: (t: StudyTask) => Promise<void>) => {
    setSavingId(t.id);
    await run(t);
    setSavingId(null);
  };

  return (
    <Card className={cn(APP_GLASS_CARD, tone && TONE_BORDER[tone])}>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg dark:text-slate-100">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {tasks.map((t) => {
          const state = tone ?? taskState(t);
          return (
            <div
              key={t.id}
              className="flex flex-col gap-2 rounded-md border border-slate-200/80 bg-slate-50/90 p-3 dark:border-white/10 dark:bg-white/5 sm:flex-row sm:items-start sm:gap-3"
            >
              <div className="flex min-w-0 flex-1 gap-3">
                <div className="pt-0.5">
                  {state === "overdue" ? (
                    <AlertCircle className="h-5 w-5 text-red-500" />
                  ) : state === "completed" ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  ) : (
                    <Clock className="h-5 w-5 text-primary-600 dark:text-primary-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium text-foreground">{t.title}</p>
                  {t.description && (
                    <p className="line-clamp-2 break-words text-xs text-muted-foreground">{t.description}</p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary" className="text-xs">
                      {typeLabel(t.type)}
                    </Badge>
                    <span>
                      {t.completedAt && state === "completed"
                        ? `Done ${dateTime(t.completedAt)}`
                        : dateTime(t.scheduledFor)}{" "}
                      · {t.durationMinutes ?? 30} min
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1">
                {onMove && state !== "completed" && (
                  <Button size="sm" variant="outline" onClick={() => save(t, onMove)} disabled={savingId !== null}>
                    Move to current plan
                  </Button>
                )}
                <Button
                  size="sm"
                  variant={state === "completed" ? "outline" : "default"}
                  onClick={() => save(t, onToggle)}
                  disabled={savingId !== null}
                >
                  {state === "completed" ? (
                    "Reopen"
                  ) : (
                    <>
                      <CheckCircle2 className="mr-1 h-4 w-4" /> Done
                    </>
                  )}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => onEdit(t)} aria-label={`Edit ${t.title}`} title="Edit">
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(t)}
                  aria-label={`Delete ${t.title}`}
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            </div>
          );
        })}
        {footer}
      </CardContent>
    </Card>
  );
}
