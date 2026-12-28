/** How a test was taken, in words. */
export function modeLabel(type?: string, timeLimit?: number | null): string {
  if (type === "mock") return "Mock exam";
  if (type === "exam") return timeLimit ? "Timed" : "Untimed";
  return type === "timed" ? "Tutored, Timed" : "Tutored, Untimed";
}

export const dateTime = (value: string) =>
  new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

/** "45s", "2m 5s" or "1h 10m"; a dash when no time was saved. */
export function formatTimeSpent(seconds?: number | null): string {
  if (!seconds) return "—";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return minutes % 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes / 60}h`;
  return seconds % 60 ? `${minutes}m ${seconds % 60}s` : `${minutes}m`;
}
