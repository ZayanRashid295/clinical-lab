const MODERATOR_ROLES = ["SUPERADMIN", "ADMIN", "FACULTY"];

/** Staff who keep discussions and open study groups in order. */
export function isModerator(req: { user?: { roles?: string[] } }): boolean {
  return MODERATOR_ROLES.some((role) => req.user?.roles?.includes(role));
}

/** Staff who answer support tickets. */
export function isSupport(req: { user?: { roles?: string[] } }): boolean {
  return ["SUPERADMIN", "ADMIN"].some((role) => req.user?.roles?.includes(role));
}
