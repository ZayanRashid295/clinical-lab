"use client";

import React, { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import type { StudyPlan, StudyTask, StudyTaskType } from "@/app/services/student";
import type {
  CreateStudyPlanPayload,
  CreateStudyTaskPayload,
} from "@/app/services/student/study-plans.service";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { dateLabel, endOfDay, startOfDay, toDateInput, toDateTimeInput } from "./study-plan-dates";

const TYPES: StudyTaskType[] = ["READING", "PRACTICE", "REVIEW", "ASSESSMENT", "GENERAL"];

export const typeLabel = (type: StudyTaskType) => type.charAt(0) + type.slice(1).toLowerCase();

/** Shared frame: errors stay next to the form, and the window can't close while saving. */
function FormDialog({
  title,
  description,
  saveLabel = "Save",
  errorFallback,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  description: string;
  saveLabel?: string;
  errorFallback: string;
  onClose: () => void;
  /** Returns what is wrong with the form, or saves it. */
  onSubmit: () => string | Promise<void>;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const result = onSubmit();
    if (typeof result === "string") {
      setError(result);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await result;
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, errorFallback));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-[color:var(--app-border)] bg-[color:var(--app-surface)] text-[color:var(--app-text)]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {children}
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {saveLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

export function TaskDialog({
  task,
  plan,
  onClose,
  onSave,
}: {
  /** The task to edit, or null for a new one. */
  task: StudyTask | null;
  /** The plan the task belongs to, to point out a date outside of it. */
  plan: StudyPlan | null;
  onClose: () => void;
  onSave: (payload: CreateStudyTaskPayload) => Promise<void>;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [type, setType] = useState<StudyTaskType>(task?.type ?? "GENERAL");
  const [when, setWhen] = useState(() => {
    if (task) return toDateTimeInput(new Date(task.scheduledFor));
    // The next full hour, so a new task isn't overdue as soon as it is saved.
    const next = new Date();
    next.setHours(next.getHours() + 1, 0, 0, 0);
    return toDateTimeInput(next);
  });
  const [minutes, setMinutes] = useState(String(task?.durationMinutes ?? 30));
  const day = when.slice(0, 10);
  const outside =
    !plan || !day
      ? null
      : day > toDateInput(new Date(plan.endDate))
        ? `This is after your plan ends (${dateLabel(plan.endDate)}).`
        : day < toDateInput(new Date(plan.startDate))
          ? `This is before your plan starts (${dateLabel(plan.startDate)}).`
          : null;

  const submit = () => {
    if (!title.trim()) return "Give the task a title.";
    const scheduledFor = new Date(when);
    if (Number.isNaN(scheduledFor.getTime())) return "Choose a date and time.";
    const durationMinutes = Number(minutes);
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) {
      return "Enter how many minutes it takes, from 1 to 1440.";
    }
    return onSave({
      title: title.trim(),
      // Sent even when empty, so an old description can be cleared.
      description: description.trim(),
      type,
      scheduledFor: scheduledFor.toISOString(),
      durationMinutes,
    });
  };

  return (
    <FormDialog
      title={task ? "Edit task" : "New task"}
      description="What to study, and when."
      errorFallback="Could not save the task."
      onClose={onClose}
      onSubmit={submit}
    >
      <Field id="task-title" label="Title">
        <Input
          id="task-title"
          placeholder="e.g. Read chapter 3"
          maxLength={190}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
      <Field id="task-description" label="Description (optional)">
        <Textarea
          id="task-description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <Field id="task-when" label="Date and time">
        <Input id="task-when" type="datetime-local" className="dark:[color-scheme:dark]" value={when} onChange={(e) => setWhen(e.target.value)} />
        {outside && (
          <p className="text-xs text-amber-700 dark:text-amber-300" role="status">
            {outside} You can still save it.
          </p>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="task-type" label="Type">
          <Select value={type} onValueChange={(v) => setType(v as StudyTaskType)}>
            <SelectTrigger id="task-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="z-[110]">
              {TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {typeLabel(t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="task-minutes" label="Minutes">
          <Input
            id="task-minutes"
            type="number"
            inputMode="numeric"
            min={1}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </Field>
      </div>
    </FormDialog>
  );
}

export function PlanDialog({
  plan,
  replaces,
  openTasks,
  onClose,
  onSave,
}: {
  /** The plan to edit, or null for a new one. */
  plan: StudyPlan | null;
  /** The current plan, which a new one takes the place of. */
  replaces: StudyPlan | null;
  /** How many tasks of the current plan are not done yet. */
  openTasks: number;
  onClose: () => void;
  onSave: (payload: CreateStudyPlanPayload) => Promise<void>;
}) {
  const [name, setName] = useState(plan?.name ?? "My Study Plan");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [goal, setGoal] = useState(plan?.goal ?? "");
  const [moveTasks, setMoveTasks] = useState(true);
  const [start, setStart] = useState(() => toDateInput(plan ? new Date(plan.startDate) : new Date()));
  const [end, setEnd] = useState(() => {
    if (plan) return toDateInput(new Date(plan.endDate));
    const inAMonth = new Date();
    inAMonth.setDate(inAMonth.getDate() + 30);
    return toDateInput(inAMonth);
  });

  const submit = () => {
    if (!name.trim()) return "Give the plan a name.";
    if (!start || !end) return "Choose a start and an end date.";
    if (end < start) return "The end date must be on or after the start date.";
    return onSave({
      name: name.trim(),
      description: description.trim(),
      goal: goal.trim(),
      startDate: startOfDay(start).toISOString(),
      endDate: endOfDay(end).toISOString(),
      ...(!plan && replaces && openTasks > 0 && moveTasks ? { moveOpenTasks: true } : {}),
    });
  };

  return (
    <FormDialog
      title={plan ? "Edit study plan" : "New study plan"}
      description="Set your goal and how long you have."
      saveLabel={plan ? "Save" : replaces ? "Replace plan" : "Create plan"}
      errorFallback="Could not save the plan."
      onClose={onClose}
      onSubmit={submit}
    >
      {!plan && replaces && (
        <div className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <p>
            This replaces your current plan, &ldquo;{replaces.name}&rdquo;. Tasks that stay in it are kept under
            &ldquo;Tasks from earlier plans&rdquo;. To change its name or dates, use Edit instead.
          </p>
          {openTasks > 0 && (
            <div className="flex items-start gap-2">
              <Checkbox
                id="plan-move-tasks"
                className="mt-0.5"
                checked={moveTasks}
                onCheckedChange={(checked) => setMoveTasks(checked === true)}
              />
              <Label htmlFor="plan-move-tasks" className="font-normal leading-snug">
                Move {openTasks === 1 ? "the 1 unfinished task" : `the ${openTasks} unfinished tasks`} to the new plan,
                with the same dates
              </Label>
            </div>
          )}
        </div>
      )}
      <Field id="plan-name" label="Name">
        <Input id="plan-name" maxLength={190} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field id="plan-description" label="Description (optional)">
        <Textarea
          id="plan-description"
          rows={2}
          maxLength={190}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <Field id="plan-goal" label="Goal (optional)">
        <Input
          id="plan-goal"
          placeholder="e.g. 75% accuracy on cardio"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id="plan-start" label="Start">
          <Input id="plan-start" type="date" className="dark:[color-scheme:dark]" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field id="plan-end" label="End">
          <Input id="plan-end" type="date" className="dark:[color-scheme:dark]" min={start} value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
    </FormDialog>
  );
}
