/** The line some Word files have between a question's title and its text. */
const MARKER = String.raw`MUST\s*-\s*KNOW\s*\|\s*HIGH\s*-\s*YIELD`;
const NUMBER = String.raw`Q\s*\d{1,3}\s*:\s*`;
/** Title, marker and "Q 21:" at the start of a plain text. */
const PLAIN = new RegExp(String.raw`^[^?|]{0,200}?${MARKER}\s*(?:${NUMBER})?`);
const MARKER_LINE = new RegExp(String.raw`^${MARKER}$`);
/** "Q 21:" at the start of a paragraph, with the formatting around it. */
const HTML_NUMBER = new RegExp(String.raw`^(<p[^>]*>)((?:<\w+[^>]*>)*)\s*${NUMBER}((?:<\/\w+>)*)\s*`, "i");

const visible = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .trim();

/** Takes a Word file's heading off the start of a question. Other texts are returned as they are. */
export function removeQuestionHeading(text: string): string {
  if (!/^\s*<p[\s>]/i.test(text)) return text.replace(PLAIN, "");
  const paragraphs = text.match(/<p[\s>][\s\S]*?<\/p>/gi) ?? [];
  const marker = paragraphs.slice(0, 3).findIndex((p) => MARKER_LINE.test(visible(p)));
  if (marker < 0 || marker === paragraphs.length - 1) return text;
  const start = text.indexOf(paragraphs[marker]) + paragraphs[marker].length;
  return text
    .slice(start)
    .trim()
    .replace(HTML_NUMBER, (_, p: string, open: string, close: string) =>
      (open.match(/</g) ?? []).length === (close.match(/</g) ?? []).length ? p : p + open + close
    );
}
