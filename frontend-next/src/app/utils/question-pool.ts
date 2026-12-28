/** Which questions a new test is made from. */
export type QuestionPool = "unused" | "incorrect" | "omitted" | "correct";

export const POOL_LABELS: Record<QuestionPool, string> = {
  unused: "Unused",
  incorrect: "Incorrect",
  omitted: "Omitted",
  correct: "Correct",
};

const PREFIX = "Question pool: ";

/** Saved as the description of a new test, so Previous Tests can show the pool. */
export function poolDescription(pool: string | null, marked: boolean): string | undefined {
  const label = POOL_LABELS[pool as QuestionPool];
  if (!label) return undefined;
  return `${PREFIX}${label}${marked ? ", marked" : ""}`;
}

/** The pool of a saved test; null for mock exams and for tests from before it was saved. */
export function poolFromDescription(description?: string | null): string | null {
  return description?.startsWith(PREFIX) ? description.slice(PREFIX.length) : null;
}
