/** The streak as of today: it ends once a whole day passed without activity. */
export function streakToday(
  streak: { currentStreak: number; lastActiveDate: Date | null },
  now = new Date()
): number {
  if (!streak.lastActiveDate) return 0;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const last = new Date(streak.lastActiveDate);
  last.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - last.getTime()) / 86400000);
  return days > 1 ? 0 : streak.currentStreak;
}
