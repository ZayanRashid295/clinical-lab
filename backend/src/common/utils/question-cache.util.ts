/** Tables whose rows are part of a question as it is shown. */
const QUESTION_MODELS = new Set([
  "Question",
  "QuestionChoice",
  "QuestionStemBlock",
  "ExplanationBlock",
  "PerAnswerExplanation",
  "QuestionCategory",
  "Category",
  "Product",
  "System",
  "Topic",
  "Subtopic",
]);
const READS = /^(find|count|aggregate|groupBy)/;

/** Longest time an edit made directly in the database stays unseen. */
const KEEP_MS = 60_000;
/** After an edit nothing is kept for a while: its transaction may still be open. */
const PAUSE_MS = 10_000;
const MAX_ENTRIES = 1000;

/**
 * Questions are read on every page of a test and hardly ever change, so they are kept in
 * memory. Entries are shared between requests: never change them, make a copy.
 */
export class QuestionCache<T extends { id: string }> {
  private readonly entries = new Map<string, { value: T; until: number }>();
  private pausedUntil = 0;
  private version = 0;

  constructor(private readonly now: () => number = Date.now) {}

  /** Call for every database action; writes to question tables empty the cache. */
  onDatabaseAction(model: string | undefined, action: string): void {
    if (!model || !QUESTION_MODELS.has(model) || READS.test(action)) return;
    this.entries.clear();
    this.version++;
    this.pausedUntil = this.now() + PAUSE_MS;
  }

  /** The questions with these ids in the same order; unknown ids are left out. */
  async getMany(ids: string[], load: (missing: string[]) => Promise<T[]>): Promise<T[]> {
    const found = new Map<string, T>();
    for (const id of ids) {
      const entry = this.entries.get(id);
      if (entry && entry.until > this.now()) found.set(id, entry.value);
    }
    const missing = [...new Set(ids)].filter((id) => !found.has(id));
    if (missing.length > 0) {
      const version = this.version;
      const loaded = await load(missing);
      for (const value of loaded) found.set(value.id, value);
      // Something may have been edited while these were being read.
      if (version === this.version && this.now() >= this.pausedUntil) this.keep(loaded);
    }
    return ids.flatMap((id) => found.get(id) ?? []);
  }

  private keep(values: T[]) {
    const until = this.now() + KEEP_MS;
    for (const value of values) {
      this.entries.delete(value.id);
      this.entries.set(value.id, { value, until });
    }
    for (const oldest of this.entries.keys()) {
      if (this.entries.size <= MAX_ENTRIES) break;
      this.entries.delete(oldest);
    }
  }
}
