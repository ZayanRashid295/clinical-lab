"use client";

import { Loader2, Trophy } from "lucide-react";
import { PageHeader, PageShell } from "@/shared/ui/page";
import {
  AchievementsCatalogSection,
  AchievementsProgressSummary,
  AchievementsRecentUnlocks,
  useDashboardAchievements,
} from "@/app/components/Dashboard/DashboardAchievements";

/** Points, badges and the full leaderboard. */
export default function AchievementsPage() {
  const { overview, leaderboard, loading, live } = useDashboardAchievements();

  return (
    <PageShell>
      <PageHeader
        icon={Trophy}
        title="Achievements"
        description="Your points, streak and badges, and how you rank among other learners."
      />
      <div className="space-y-6">
        <AchievementsProgressSummary overview={overview} loading={loading} />
        {overview ? <AchievementsRecentUnlocks overview={overview} /> : null}
        {overview ? (
          <AchievementsCatalogSection overview={overview} leaderboard={leaderboard} live={live} />
        ) : loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-[color:var(--app-muted)]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading achievements…
          </div>
        ) : null}
      </div>
    </PageShell>
  );
}
