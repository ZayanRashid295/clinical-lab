/**
 * Finds which option a saved answer refers to; -1 when none matches.
 *
 * The question page saves the option's letter ("C") and the test session page
 * saves its text, so a test opened on both pages holds a mix of the two. When an
 * option's own text is a letter (blood groups, for example) both readings can
 * match; the saved result then decides.
 */
export function savedAnswerIndex(
  answer: string | null | undefined,
  options: Array<{ text: string; isCorrect?: boolean }>,
  savedIsCorrect?: boolean | null
): number {
  if (!answer) return -1;
  const byText = options.findIndex((o) => o.text === answer);
  const letter = /^[A-Z]$/.test(answer) ? answer.charCodeAt(0) - 65 : -1;
  const byLetter = letter < options.length ? letter : -1;
  if (byText < 0 || byLetter < 0 || byText === byLetter) return Math.max(byText, byLetter);
  const agrees = (i: number) => Boolean(options[i].isCorrect) === Boolean(savedIsCorrect);
  return agrees(byText) && !agrees(byLetter) ? byText : byLetter;
}

/** The option's text, or its letter when the text is itself a letter and would be read as one. */
export function answerToSave(text: string, options: string[]): string {
  return /^[A-Z]$/.test(text) ? String.fromCharCode(65 + options.indexOf(text)) : text;
}
