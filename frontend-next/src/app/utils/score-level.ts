/** A test or topic is only judged from this many answered questions. */
export const MIN_ANSWERED_TO_JUDGE = 3;
/** From here a score counts as strong. */
export const STRONG_FROM = 80;
/** Below this a score needs work. */
export const WEAK_BELOW = 60;

/** Colours for a score in percent: green when strong, red when it needs work. */
export function scoreTone(score: number | null): string {
  if (score === null) return "text-slate-400";
  if (score >= STRONG_FROM) return "text-green-700 dark:text-green-300";
  return score >= WEAK_BELOW ? "text-amber-700 dark:text-amber-300" : "text-red-700 dark:text-red-300";
}

export function scoreBar(score: number | null): string {
  if (score === null) return "bg-slate-300";
  if (score >= STRONG_FROM) return "bg-green-600";
  return score >= WEAK_BELOW ? "bg-amber-500" : "bg-red-500";
}
