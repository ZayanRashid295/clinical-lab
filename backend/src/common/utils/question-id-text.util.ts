/** What Word puts between the characters when only parts of a line are bold. */
const GAP = String.raw`(?:\s|&nbsp;|\*\*|<\/?(?:strong|b|em|i|u|span)(?:\s[^>]*)?>)*`;
const NUMBER = String.raw`[A-Z]{0,4}-?\d(?:${GAP}\d)*`;
/** "(Question Id: 512021)", "Question ID: 512021", "Question (ID: 512021)". */
const QUESTION_ID = String.raw`\(?${GAP}\bQuestion${GAP}\(?${GAP}ID${GAP}:${GAP}(${NUMBER})(?:${GAP}\)){0,2}`;

const WITH_ID = new RegExp(QUESTION_ID, "i");
const ALL_IDS = new RegExp(QUESTION_ID, "gi");
const BOLD_ID = new RegExp(String.raw`\*\*\s*${QUESTION_ID}:?\s*\*\*`, "gi");
const EMPTY_TAGS = /<(strong|b|em|i|u|span)(?:\s[^>]*)?>((?:\s|&nbsp;)*)<\/\1>/gi;
const TAG = "__questionId:";

/** The Question Id written in a text, or null. */
export function questionIdInText(text: unknown): string | null {
  const id = typeof text === "string" ? text.match(WITH_ID)?.[1] : undefined;
  return id ? id.replace(/<[^>]*>|&nbsp;|[\s*]/g, "") : null;
}

/** Takes the Question Id out of a question's text. A text without one is returned as it is. */
export function removeQuestionId(text: string): string {
  if (!WITH_ID.test(text)) return text;
  let result = text
    .replace(BOLD_ID, "")
    // Formatting that opens or closes inside the id also belongs to the text around it.
    .replace(ALL_IDS, (match) => (match.match(/<[^>]*>|\*\*/g) ?? []).join(""));
  for (let before = ""; before !== result; ) {
    before = result;
    result = result.replace(EMPTY_TAGS, "$2");
  }
  return result
    .replace(/<p(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, "")
    .replace(/(?:\s|&nbsp;)+((?:<\/(?:strong|b|em|i|u|span)>)*<\/p>)/gi, "$1")
    .replace(/\s+\*\*$/, "**")
    .trim();
}

function clean(value: unknown): unknown {
  if (typeof value === "string") return removeQuestionId(value);
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clean(item)]));
  }
  return value;
}

/**
 * A question as it should be stored: without its Question Id in the text. The id is
 * kept with the question's tags, unless one is there already.
 */
export function withoutQuestionIdInText<
  T extends { question?: string; tags?: unknown; questionStemBlocks?: any },
>(question: T): T {
  const blocks: any[] = Array.isArray(question.questionStemBlocks) ? question.questionStemBlocks : [];
  const texts = [question.question, ...blocks.flatMap((b) => Object.values(b?.data ?? {}))];
  const id = texts.map(questionIdInText).find(Boolean);
  if (!id) return question;

  const tags = Array.isArray(question.tags) ? question.tags : [];
  const known = tags.some((t) => typeof t === "string" && t.startsWith(TAG) && t.length > TAG.length);
  return {
    ...question,
    ...(question.question ? { question: removeQuestionId(question.question) } : {}),
    ...(blocks.length ? { questionStemBlocks: blocks.map((b) => ({ ...b, data: clean(b?.data) })) } : {}),
    ...(known ? {} : { tags: [...tags, `${TAG}${id}`] }),
  };
}
