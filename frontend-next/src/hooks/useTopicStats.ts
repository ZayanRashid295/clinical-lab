import { useState, useEffect, useCallback, useMemo } from "react";
import { TopicsService } from "../app/services/content/topics.service";

interface TopicStats {
  total: number;
  active: number;
  inactive: number;
}

interface UseTopicStatsResult {
  stats: TopicStats | null;
  loading: boolean;
  error: string | null;
  /** `quiet` keeps the numbers on the page while loading, and when it fails. */
  refetch: (quiet?: boolean) => Promise<void>;
}

const useTopicStats = (): UseTopicStatsResult => {
  const [stats, setStats] = useState<TopicStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const topicsService = useMemo(() => new TopicsService(), []);

  const fetchStats = useCallback(async (quiet = false) => {
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }
      const response = await topicsService.getTopicStats();
      setStats(response);
    } catch (err) {
      if (quiet) return;
      setError(
        err instanceof Error ? err.message : "Failed to fetch topic stats"
      );
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [topicsService]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return {
    stats,
    loading,
    error,
    refetch: fetchStats,
  };
};

export default useTopicStats;

