import { authService } from "@/shared/services/auth.service";

/** Whether the signed-in user is an admin. /admin routes are not gated elsewhere. */
export function isAdminUser(): boolean {
  const user = authService.getCurrentUser();
  const roles: unknown[] = Array.isArray(user?.roles) ? user.roles : [];
  return roles
    .map((r) => {
      if (typeof r === "string") return r;
      const o = r as { name?: string; role?: { name?: string } };
      return o?.role?.name ?? o?.name ?? "";
    })
    .some((n) => n === "ADMIN" || n === "SUPERADMIN");
}
