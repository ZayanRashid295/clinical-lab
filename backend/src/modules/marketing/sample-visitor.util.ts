/** Seven to fifteen digits, with an optional + and the usual separators. */
export const PHONE_PATTERN = /^(?=(?:\D*\d){7,15}\D*$)\+?[\d\s().-]+$/;

/** "0300 123-4567" and "03001234567" are the same number: keep the digits and a leading +. */
export function normalizePhone(value?: string | null): string | null {
  const text = (value ?? "").trim();
  const digits = text.replace(/\D/g, "");
  if (!digits) return null;
  return (text.startsWith("+") ? "+" : "") + digits;
}

export type VisitorStatus =
  | "FINISHED"
  | "IN_PROGRESS"
  | "STOPPED"
  | "OPENED"
  | "FORM_ONLY"
  | "NOT_RECORDED";

const STILL_THERE_MS = 30 * 60 * 1000;

export function visitorStatus(
  lead: {
    phone: string | null;
    startedAt: Date | null;
    lastActiveAt: Date | null;
    finishedAt: Date | null;
    answeredCount: number;
  },
  now = Date.now(),
): VisitorStatus {
  if (lead.finishedAt) return "FINISHED";
  if (lead.startedAt) {
    const last = (lead.lastActiveAt ?? lead.startedAt).getTime();
    if (now - last < STILL_THERE_MS) return "IN_PROGRESS";
    return lead.answeredCount > 0 ? "STOPPED" : "OPENED";
  }
  // The number and the activity came together: without a number nothing was recorded.
  return lead.phone ? "FORM_ONLY" : "NOT_RECORDED";
}

export function scorePercent(correct: number, answered: number): number | null {
  return answered > 0 ? Math.round((correct / answered) * 100) : null;
}
