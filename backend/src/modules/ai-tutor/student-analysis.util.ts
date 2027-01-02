/** One answer in a finished test. A skipped question of a finished test counts as wrong. */
export interface AnswerRow {
  questionId: string;
  paperId: string;
  correct: boolean;
  /** When the test was finished. */
  at: Date;
  exams: { id: string; name: string }[];
  system: { id: string; name: string } | null;
  topic: { id: string; name: string } | null;
  subtopic: { id: string; name: string } | null;
}

export type Level = "exam" | "system" | "topic" | "subtopic";

export interface AreaScore {
  id: string;
  name: string;
  /** The area it is part of, e.g. the system of a topic. */
  parent: string | null;
  answered: number;
  correct: number;
  percent: number;
  /** False while there are too few answers to call it strong or weak. */
  enough: boolean;
}

export interface Area {
  level: Level;
  id: string;
  name: string;
}

/** Fewer answers than this say little about a student. */
export const MIN_ANSWERS = 5;

export const percentOf = (correct: number, answered: number) =>
  answered === 0 ? 0 : Math.round((correct / answered) * 100);

const areasOf = (row: AnswerRow, level: Level) =>
  level === "exam" ? row.exams : row[level] ? [row[level]!] : [];

const parentOf = (row: AnswerRow, level: Level) =>
  level === "topic" ? row.system?.name ?? null : level === "subtopic" ? row.topic?.name ?? null : null;

export const inArea = (rows: AnswerRow[], area: Area | null) =>
  area ? rows.filter((row) => areasOf(row, area.level).some((a) => a.id === area.id)) : rows;

export function score(rows: AnswerRow[]) {
  const correct = rows.filter((row) => row.correct).length;
  return {
    answered: rows.length,
    correct,
    percent: percentOf(correct, rows.length),
    enough: rows.length >= MIN_ANSWERS,
  };
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

/** Scores per area: those with enough answers first, and the weakest at the top. */
export function breakdown(rows: AnswerRow[], level: Level): AreaScore[] {
  const parts = rows.flatMap((row) => areasOf(row, level).map((area) => ({ area, row })));
  return [...groupBy(parts, (p) => p.area.id).values()]
    .map((group) => ({
      id: group[0].area.id,
      name: group[0].area.name,
      parent: parentOf(group[0].row, level),
      ...score(group.map((p) => p.row)),
    }))
    .sort(
      (a, b) =>
        Number(b.enough) - Number(a.enough) ||
        a.percent - b.percent ||
        b.answered - a.answered ||
        a.name.localeCompare(b.name)
    );
}

/** The score of each finished test with enough answers in it, oldest first. */
export function trend(rows: AnswerRow[], last = 10) {
  return [...groupBy(rows, (row) => row.paperId).values()]
    .filter((test) => test.length >= MIN_ANSWERS)
    .sort((a, b) => a[0].at.getTime() - b[0].at.getTime())
    .slice(-last)
    .map((test) => {
      const { answered, correct, percent } = score(test);
      return { at: test[0].at.toISOString(), answered, correct, percent };
    });
}

/** Questions whose latest answer is wrong; the most often missed first. */
export function openMistakes(rows: AnswerRow[]) {
  return [...groupBy(rows, (row) => row.questionId).values()]
    .map((answers) => ({
      latest: answers.reduce((a, b) => (b.at > a.at ? b : a)),
      timesWrong: answers.filter((a) => !a.correct).length,
    }))
    .filter(({ latest }) => !latest.correct)
    .sort((a, b) => b.timesWrong - a.timesWrong || b.latest.at.getTime() - a.latest.at.getTime());
}

const FILLER = ["the", "of", "and", "in", "system", "systems", "disease", "diseases"];
const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !FILLER.includes(w));

/** The area a name means ("CVS", "cardiovascular", "heart failure"); null when it is unclear. */
export function findArea(areas: Area[], name: string): Area | null {
  const wanted = words(name);
  if (wanted.length === 0) return null;
  let best: Area | null = null;
  let bestShare = 0;
  for (const area of areas) {
    const own = words(area.name);
    if (!wanted.every((w) => own.includes(w))) continue;
    const share = new Set(wanted).size / new Set(own).size;
    if (share > bestShare) [best, bestShare] = [area, share];
  }
  return best;
}
