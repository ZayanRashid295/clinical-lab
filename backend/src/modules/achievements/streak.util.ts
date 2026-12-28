const DAY_MS = 86_400_000;
/** Students are in Pakistan: UTC+5 all year, without daylight saving time. */
const PAKISTAN_OFFSET_MS = 5 * 3_600_000;

/** The study day of a moment: its date in Pakistan, stored as that date at 00:00 UTC. */
export function studyDay(at = new Date()): Date {
  return new Date(Math.floor((at.getTime() + PAKISTAN_OFFSET_MS) / DAY_MS) * DAY_MS);
}

/** The moment today's study day began: midnight in Pakistan. */
export function studyDayStart(at = new Date()): Date {
  return new Date(studyDay(at).getTime() - PAKISTAN_OFFSET_MS);
}

/** Study days since the last active one; null without any activity. */
export function daysSinceActive(lastActiveDate: Date | null, now = new Date()): number | null {
  if (!lastActiveDate) return null;
  return Math.round(studyDay(now).getTime() / DAY_MS) - Math.floor(lastActiveDate.getTime() / DAY_MS);
}

/** The streak as of today: it ends once a whole day passed without activity. */
export function streakToday(
  streak: { currentStreak: number; lastActiveDate: Date | null },
  now = new Date()
): number {
  const days = daysSinceActive(streak.lastActiveDate, now);
  return days === null || days > 1 ? 0 : streak.currentStreak;
}
