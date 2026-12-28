const MODERATOR_ROLES = ["SUPERADMIN", "ADMIN", "FACULTY"];

/** Staff who keep discussions and open study groups in order. */
export function isModerator(req: { user?: { roles?: string[] } }): boolean {
  return MODERATOR_ROLES.some((role) => req.user?.roles?.includes(role));
}
