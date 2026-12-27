/** Columns of the Previous Tests table that can be switched off. */
export type OptionalColumn = "score" | "pool" | "subjects" | "systems" | "questions";

/** Only what the student chose; any other column is shown when the screen has room for it. */
export type ColumnChoice = Partial<Record<OptionalColumn, boolean>>;

export const OPTIONAL_COLUMNS: {
  key: OptionalColumn;
  label: string;
  /** Screen width in pixels from which it is shown by default, and the matching classes. */
  from?: number;
  className?: string;
}[] = [
  { key: "score", label: "Score" },
  { key: "pool", label: "Question pool", from: 1024, className: "hidden lg:table-cell" },
  { key: "subjects", label: "Subjects" },
  { key: "systems", label: "Systems", from: 1280, className: "hidden xl:table-cell" },
  { key: "questions", label: "Number of questions" },
];

export function columnClass(choice: ColumnChoice, column: OptionalColumn): string | undefined {
  const chosen = choice[column];
  if (chosen !== undefined) return chosen ? undefined : "hidden";
  return OPTIONAL_COLUMNS.find((c) => c.key === column)?.className;
}

export function isColumnShown(choice: ColumnChoice, column: OptionalColumn): boolean {
  const from = OPTIONAL_COLUMNS.find((c) => c.key === column)?.from ?? 0;
  return choice[column] ?? window.matchMedia(`(min-width: ${from}px)`).matches;
}

const STORAGE_KEY = "previous-tests-columns";

export function loadColumnChoice(): ColumnChoice {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") ?? {};
    return Object.fromEntries(
      OPTIONAL_COLUMNS.filter((c) => typeof saved[c.key] === "boolean").map((c) => [c.key, saved[c.key]])
    );
  } catch {
    return {};
  }
}

export function saveColumnChoice(choice: ColumnChoice) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
  } catch {
    // Storage is full or blocked: the choice then lasts until the page is closed.
  }
}
