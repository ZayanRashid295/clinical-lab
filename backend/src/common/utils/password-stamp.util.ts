import { createHash } from "crypto";

/**
 * Short fingerprint of the stored password hash, carried in the sign-in token as `pv`.
 * When the password changes the fingerprint changes, so older tokens stop working.
 */
export function passwordStamp(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

/** Tokens issued before the fingerprint existed have none; they stay valid until they expire. */
export function tokenMatchesPassword(
  payload: { pv?: unknown } | null | undefined,
  passwordHash: string,
): boolean {
  return payload?.pv === undefined || payload.pv === passwordStamp(passwordHash);
}
