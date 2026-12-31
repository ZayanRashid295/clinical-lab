import type { Prisma } from "@prisma/client";

const ID_TAG = "__questionId:";

/** The Question Id printed in the source file; it is kept with the question's tags. */
export function questionIdOf(tags: unknown): string {
  if (!Array.isArray(tags)) return "";
  const tag = tags.find((t) => typeof t === "string" && t.startsWith(ID_TAG));
  return tag ? tag.slice(ID_TAG.length).trim() : "";
}

export const searchWords = (search?: string): string[] =>
  (search ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 10);

/** Every word has to be found, each one in any of the names or in the question itself. */
export function searchWhere(
  words: string[],
  idsByWord: Map<string, string[]>,
  withExplanation = false
): Prisma.QuestionWhereInput[] {
  return words.map((word) => {
    const name = { name: { contains: word } };
    const ids = idsByWord.get(word) ?? [];
    return {
      OR: [
        { title: { contains: word } },
        { question: { contains: word } },
        { system: name },
        { topic: name },
        { subtopic: name },
        { product: name },
        { system: { product: name } },
        ...(ids.length ? [{ id: { in: ids } }] : []),
        ...(withExplanation ? [{ explanation: { contains: word } }] : []),
      ],
    };
  });
}

export interface ListedQuestion {
  id: string;
  tags: unknown;
  createdAt: Date;
  product: { name: string } | null;
  system: { name: string; product: { name: string } | null } | null;
  topic: { name: string } | null;
  subtopic: { name: string } | null;
}

/** Empty values go last; numbers are compared as text, so 52240 stays next to 522039. */
const compare = (a: string, b: string) =>
  a === b ? 0 : !a ? 1 : !b ? -1 : a < b ? -1 : 1;

const compareNames = (a: string, b: string) =>
  a === b ? 0 : !a ? 1 : !b ? -1 : a.localeCompare(b, "en", { sensitivity: "base" });

/**
 * The order of the source files: subject, system, topic, subtopic, Question Id. Systems and topics
 * follow their lowest Question Id, which is how the files number them.
 */
export function sortLikeSourceFiles<T extends ListedQuestion>(questions: T[]): T[] {
  const rows = questions.map((q) => {
    const subject = q.product?.name ?? q.system?.product?.name ?? "";
    const system = q.system?.name ?? "";
    const topic = q.topic?.name ?? "";
    const systemKey = `${subject}\u0000${system}`;
    return {
      q,
      number: questionIdOf(q.tags),
      subject,
      system,
      topic,
      subtopic: q.subtopic?.name ?? "",
      systemKey,
      topicKey: `${systemKey}\u0000${topic}`,
    };
  });

  const lowest = new Map<string, string>();
  for (const { number, systemKey, topicKey } of rows) {
    if (!number) continue;
    for (const key of [systemKey, topicKey]) {
      const known = lowest.get(key);
      if (known === undefined || number < known) lowest.set(key, number);
    }
  }
  const first = (key: string) => lowest.get(key) ?? "";

  return rows
    .sort(
      (a, b) =>
        compareNames(a.subject, b.subject) ||
        Number(!a.system) - Number(!b.system) ||
        compare(first(a.systemKey), first(b.systemKey)) ||
        compareNames(a.system, b.system) ||
        Number(!a.topic) - Number(!b.topic) ||
        compare(first(a.topicKey), first(b.topicKey)) ||
        compareNames(a.topic, b.topic) ||
        compareNames(a.subtopic, b.subtopic) ||
        compare(a.number, b.number) ||
        a.q.createdAt.getTime() - b.q.createdAt.getTime() ||
        compare(a.q.id, b.q.id)
    )
    .map((row) => row.q);
}

/** Questions without a Question Id stay last in both directions. */
export function sortByQuestionId<T extends ListedQuestion>(questions: T[], order: "asc" | "desc"): T[] {
  const direction = order === "desc" ? -1 : 1;
  return questions
    .map((q) => ({ q, number: questionIdOf(q.tags) }))
    .sort((a, b) => {
      const difference = compare(a.number, b.number);
      return (a.number && b.number ? direction * difference : difference) || compare(a.q.id, b.q.id);
    })
    .map((row) => row.q);
}
