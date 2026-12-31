import { useState, useEffect, useCallback, useMemo } from "react";
import { CategoriesService } from "../app/services/categories/categories.service";

interface CategoryStats {
  total: number;
  active: number;
  inactive: number;
}

interface UseCategoryStatsResult {
  stats: CategoryStats | null;
  loading: boolean;
  error: string | null;
  /** `quiet` keeps the numbers on the page while loading, and when it fails. */
  refetch: (quiet?: boolean) => Promise<void>;
}

const useCategoryStats = (): UseCategoryStatsResult => {
  const [stats, setStats] = useState<CategoryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const categoriesService = useMemo(() => new CategoriesService(), []);

  const fetchStats = useCallback(async (quiet = false) => {
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }
      const response = await categoriesService.getCategoryStats();
      setStats(response);
    } catch (err) {
      if (quiet) return;
      setError(
        err instanceof Error ? err.message : "Failed to fetch category stats"
      );
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [categoriesService]);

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

export default useCategoryStats;
