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
