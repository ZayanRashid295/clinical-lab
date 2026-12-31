/** At least 8 characters with a letter and a number. Every other character is allowed. */
export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
export const PASSWORD_RULE_MESSAGE =
  "The password needs at least 8 characters, with a letter and a number";

/** bcrypt only looks at the first 72 bytes. */
export const PASSWORD_MAX = 72;
export const PASSWORD_MAX_MESSAGE = `Use at most ${PASSWORD_MAX} characters for the password`;
