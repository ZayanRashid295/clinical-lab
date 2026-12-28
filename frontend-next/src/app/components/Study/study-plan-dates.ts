/** Dates and times in the student's own time zone, as <input type="date"> and "datetime-local" use them. */

const pad = (n: number) => String(n).padStart(2, "0");

export function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toDateTimeInput(date: Date): string {
  return `${toDateInput(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The first moment of a day picked in a date input. */
export function startOfDay(dateInput: string): Date {
  return new Date(`${dateInput}T00:00:00`);
}

/** The last second of a day picked in a date input, so a plan includes its last day. */
export function endOfDay(dateInput: string): Date {
  return new Date(`${dateInput}T23:59:59`);
}

/** Days left in a plan, counting today; 0 once its last day is over. */
export function daysLeft(endDate: string, now = new Date()): number {
  const last = startOfDay(toDateInput(new Date(endDate)));
  const today = startOfDay(toDateInput(now));
  return Math.max(0, Math.round((last.getTime() - today.getTime()) / 86_400_000) + 1);
}

/** "Dec 28, 2026" */
export const dateLabel = (value: string) => new Date(value).toLocaleDateString([], { dateStyle: "medium" });

/** Whether a plan is still to come, running, or over. */
export function planStage(plan: { startDate: string; endDate: string }, now = new Date()): "ahead" | "running" | "ended" {
  if (startOfDay(toDateInput(new Date(plan.startDate))) > now) return "ahead";
  return daysLeft(plan.endDate, now) === 0 ? "ended" : "running";
}

/** Days until a plan starts: 1 the day before. */
export const daysUntilStart = (startDate: string, now = new Date()) => daysLeft(startDate, now) - 1;

export type TaskState = "overdue" | "today" | "upcoming" | "completed";

/** A task is overdue once its time is over, not as soon as it begins. */
export function taskState(
  task: { status: string; scheduledFor: string; durationMinutes?: number | null },
  now = new Date()
): TaskState {
  if (task.status === "COMPLETED") return "completed";
  const start = new Date(task.scheduledFor).getTime();
  if (start + (task.durationMinutes ?? 30) * 60_000 < now.getTime()) return "overdue";
  const tomorrow = startOfDay(toDateInput(now));
  tomorrow.setDate(tomorrow.getDate() + 1);
  return start < tomorrow.getTime() ? "today" : "upcoming";
}

/** "Today, 7:00 PM", "Tomorrow, 9:00 AM", or the date for any other day. */
export function dayLabel(value: string | number, now = new Date()): string {
  const date = new Date(value);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const time = date.toLocaleTimeString([], { timeStyle: "short" });
  if (toDateInput(date) === toDateInput(now)) return `Today, ${time}`;
  if (toDateInput(date) === toDateInput(tomorrow)) return `Tomorrow, ${time}`;
  return date.toLocaleDateString([], { dateStyle: "medium" });
}

/** The same inside a sentence: "ends today, 7:00 PM". */
export const dayLabelInText = (value: string | number) =>
  dayLabel(value).replace(/^To(day|morrow)/, (word) => word.toLowerCase());
