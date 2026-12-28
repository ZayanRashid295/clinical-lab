/**
 * The seconds spent on a question come from the browser. More than what passed since the
 * test was created can't be true.
 */
export function plausibleSeconds(
  seconds: unknown,
  testCreatedAt: Date,
  now = new Date()
): number {
  const value = Math.floor(Number(seconds));
  if (!Number.isFinite(value) || value <= 0) return 0;
  const passed = Math.max(0, Math.ceil((now.getTime() - testCreatedAt.getTime()) / 1000));
  return Math.min(value, passed);
}
