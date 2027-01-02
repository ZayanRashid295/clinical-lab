import { createHash } from "crypto";

interface Block {
  data: unknown;
}

export interface PassageSource {
  explanation: string | null;
  system: string | null;
  topic: string | null;
  choices: { text: string; order: number }[];
  blocks: Block[];
  perAnswer: { choiceLabel: string; blocks: Block[] }[];
}

export interface Passage {
  position: number;
  /** Explains one of the answer choices, so it gives the answer away. */
  aboutAnswer: boolean;
  text: string;
  hash: string;
}

const MAX_LENGTH = 1400;

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function htmlToText(html: string): string {
  return html
    .replace(/<\/(td|th)>\s*<(td|th)[^>]*>/gi, " | ")
    .replace(/<(br|\/p|\/li|\/h\d|\/tr|\/div)[^>]*>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (all, name) => ENTITIES[name.toLowerCase()] ?? all)
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\s*\n\s*(\| ?)?/g, (gap) => (gap.includes("|") ? " | " : "\n"))
    .trim();
}

function blockText({ data }: Block): string {
  const d = data as { html?: unknown; markdown?: unknown } | null;
  if (typeof d?.html === "string" && d.html.trim()) return htmlToText(d.html);
  if (typeof d?.markdown === "string") return d.markdown.replace(/\\n/g, "\n").trim();
  return "";
}

const textOf = (blocks: Block[]) => blocks.map(blockText).filter(Boolean).join("\n");

/** Cuts a text at line ends into pieces that are short enough to search. */
function split(text: string): string[] {
  const pieces: string[] = [];
  let piece = "";
  for (const line of text.split("\n").flatMap((l) => l.match(/.{1,1400}(\s|$)|.{1,1400}/g) ?? [])) {
    if (piece && piece.length + line.length + 1 > MAX_LENGTH) {
      pieces.push(piece);
      piece = "";
    }
    piece += (piece ? "\n" : "") + line.trim();
  }
  return piece.trim() ? [...pieces, piece] : pieces;
}

/** A passage with the words that say what it is about. */
export const searchText = (about: { system: string | null; topic: string | null }, text: string) =>
  [[about.system, about.topic].filter(Boolean).join(", "), text].filter(Boolean).join("\n");

/** What the tutor can search of one question: its explanations, never the question itself. */
export function passagesOf(question: PassageSource): Passage[] {
  const general = [htmlToText(question.explanation ?? ""), textOf(question.blocks)].filter(Boolean).join("\n");
  const answers = question.perAnswer.flatMap(({ choiceLabel, blocks }) => {
    const text = textOf(blocks);
    const choice = question.choices.find((c) => String.fromCharCode(65 + c.order) === choiceLabel);
    return text ? split(`${choice?.text ?? `Option ${choiceLabel}`}: ${text}`) : [];
  });
  return [
    ...split(general).map((text) => ({ text, aboutAnswer: false })),
    ...answers.map((text) => ({ text, aboutAnswer: true })),
  ].map((passage, position) => ({
    ...passage,
    position,
    hash: createHash("sha256")
      .update(`${passage.aboutAnswer}\n${searchText(question, passage.text)}`)
      .digest("hex"),
  }));
}

const GIVES_AWAY =
  /\b(options?|choices?|answers?|stem|vignette|questions?|distractors?|keywords?)\b|\b(this|the) (patient|case|scenario)\b|\b(he|she|his|her)\b|\b\d+[- ]year[- ]old\b/i;

/**
 * The medical knowledge in a passage of a question the student hasn't done yet:
 * without the lines that talk about the question or its answers.
 */
export const knowledgeOnly = (text: string) =>
  text
    .split("\n")
    .filter((line) => !GIVES_AWAY.test(line))
    .join("\n")
    .trim();

const STOP = new Set(
  "a an and are as at be by can do does explain for from how in is it its me my of on or some tell than that the their them then there these this to was what when where which who why will with you your about between difference".split(" ")
);

/** Words as they are compared: lower case, and without the ending that only marks a plural. */
export const searchWords = (text: string) =>
  (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 4 && /[^sui]s$/.test(w) ? w.slice(0, -1) : w));

/**
 * Whether a message is (mostly) one of these questions, pasted or retyped.
 * Used for the questions of an exam that is still open.
 */
export function containsQuestion(message: string, stems: string[]): boolean {
  const said = new Set(searchWords(message));
  return stems.some((stem) => {
    const own = new Set(searchWords(htmlToText(stem)));
    const shared = [...own].filter((w) => said.has(w)).length;
    return (
      shared > 0 &&
      shared >= Math.min(8, own.size) &&
      (shared / own.size >= 0.5 || shared / said.size >= 0.7)
    );
  });
}
