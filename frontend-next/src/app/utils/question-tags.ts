/** The value a question keeps in its tags after `prefix`, such as "__questionId:502121". */
export function tagValue(tags: unknown, prefix: string): string {
  const tag = Array.isArray(tags)
    ? tags.find((t) => typeof t === "string" && t.startsWith(prefix))
    : undefined;
  return tag ? tag.slice(prefix.length).trim() : "";
}

/** The Question Id printed in the source file, or "". */
export const questionIdOf = (question: { tags?: unknown }): string =>
  tagValue(question.tags, "__questionId:");
