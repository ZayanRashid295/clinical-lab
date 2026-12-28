type Choice = { text: string; isCorrect: boolean; order: number };

/**
 * Whether a student's answer is right; null when nothing was chosen.
 *
 * One test page saves the option's letter ("C"), the other its text. A single
 * capital letter is read as the option's place, also when an option's own text
 * is a letter (blood groups, for example).
 */
export function checkAnswer(answer: string | null | undefined, choices: Choice[]): boolean | null {
  if (!answer?.trim()) return null;
  const byPlace = /^[A-Z]$/.test(answer)
    ? [...choices].sort((a, b) => a.order - b.order)[answer.charCodeAt(0) - 65]
    : undefined;
  const chosen = byPlace ?? choices.find((choice) => choice.text === answer);
  return chosen?.isCorrect ?? false;
}
