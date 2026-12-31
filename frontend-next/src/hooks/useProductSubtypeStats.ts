import { useState, useEffect, useCallback, useMemo } from "react";
import { ProductSubtypesService } from "../app/services/products/product-subtypes.service";

interface ProductSubtypeStats {
  total: number;
  active: number;
  inactive: number;
}

interface UseProductSubtypeStatsResult {
  stats: ProductSubtypeStats | null;
  loading: boolean;
  error: string | null;
  /** `quiet` keeps the numbers on the page while loading, and when it fails. */
  refetch: (quiet?: boolean) => Promise<void>;
}

const useProductSubtypeStats = (): UseProductSubtypeStatsResult => {
  const [stats, setStats] = useState<ProductSubtypeStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const subtypesService = useMemo(() => new ProductSubtypesService(), []);

  const fetchStats = useCallback(async (quiet = false) => {
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }
      const response = await subtypesService.getSubtypeStats();
      setStats(response);
    } catch (err) {
      if (quiet) return;
      setError(
        err instanceof Error ? err.message : "Failed to fetch subtype stats"
      );
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [subtypesService]);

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

export default useProductSubtypeStats;

