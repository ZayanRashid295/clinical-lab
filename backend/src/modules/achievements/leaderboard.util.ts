import { Prisma } from "@prisma/client";

export const POINTS_PER_LEVEL = 200;

export function levelFor(points: number): number {
  return Math.max(1, Math.floor(points / POINTS_PER_LEVEL) + 1);
}

/** Roles that run the platform or teach on it; they don't compete with students. */
const STAFF_ROLES = ["SUPERADMIN", "ADMIN", "FACULTY", "INSTITUTION_MANAGER"];

/** Who the leaderboard ranks: active students who have earned points. */
export const onLeaderboard = {
  total: { gt: 0 },
  user: {
    isActive: true,
    roles: { none: { role: { name: { in: STAFF_ROLES } } } },
  },
} satisfies Prisma.UserPointsWhereInput;
