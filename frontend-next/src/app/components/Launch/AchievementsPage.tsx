"use client";

import { Loader2, Trophy } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { PageHeader, PageShell } from "@/shared/ui/page";
import {
  AchievementsCatalogSection,
  AchievementsProgressSummary,
  AchievementsRecentUnlocks,
  useDashboardAchievements,
} from "@/app/components/Dashboard/DashboardAchievements";

/** Points, badges and the full leaderboard. */
export default function AchievementsPage() {
  const { overview, leaderboard, loading, live, reload } = useDashboardAchievements();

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
        ) : (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-4 py-12 text-center"
          >
            <p className="text-sm">Your achievements could not be loaded.</p>
            <Button variant="outline" size="sm" onClick={() => void reload()}>
              Try again
            </Button>
          </div>
        )}
      </div>
    </PageShell>
  );
}
