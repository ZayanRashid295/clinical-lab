/** Same rule as the server. Symbols, spaces and accents are all allowed. */
export const PASSWORD_HINT =
  "At least 8 characters, with a letter and a number. You can use any symbols.";

/** bcrypt, which stores the password on the server, reads no further than this. */
const MAX_LENGTH = 72;

/** What is wrong with a new password, or null. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) {
    return `Your password has ${password.length} character${password.length === 1 ? "" : "s"}. It needs at least 8.`;
  }
  if (password.length > MAX_LENGTH) return `Your password is too long. Use at most ${MAX_LENGTH} characters.`;
  if (!/[A-Za-z]/.test(password)) return "Your password needs at least one letter (A to Z).";
  if (!/\d/.test(password)) return "Your password needs at least one number.";
  return null;
}
