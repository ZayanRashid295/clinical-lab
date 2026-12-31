import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { SystemsService } from "../app/services/systems/systems.service";
import { System, SystemQueryParams } from "../app/types/content";

interface UseSystemsResult {
  systems: System[];
  loading: boolean;
  error: string | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null;
  /** `quiet` keeps what is on the page while loading, and when it fails. */
  refetch: (quiet?: boolean) => Promise<void>;
  updateFilters: (newFilters: Partial<SystemQueryParams>) => void;
  filters: SystemQueryParams;
}

const useSystems = (
  initialFilters: SystemQueryParams = {}
): UseSystemsResult => {
  const [systems, setSystems] = useState<System[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [filters, setFilters] = useState<SystemQueryParams>({
    page: 1,
    limit: 10,
    sortBy: "order",
    sortOrder: "asc",
    ...initialFilters,
  });

  const service = useMemo(() => new SystemsService(), []);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  const fetchSystems = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }

      const response = await service.getSystems(filters);
      if (request !== latest.current) return;
      setError(null);

      if (Array.isArray(response)) {
        setSystems(response);
        setPagination(null);
      } else {
        setSystems(response.data);
        setPagination(response.pagination);
      }
    } catch (err) {
      if (quiet || request !== latest.current) return;
      setError(
        err instanceof Error ? err.message : "Failed to fetch systems"
      );
      setSystems([]);
    } finally {
      if (!quiet && request === latest.current) setLoading(false);
    }
  }, [service, filters]);

  useEffect(() => {
    fetchSystems();
  }, [fetchSystems]);

  const updateFilters = useCallback(
    (newFilters: Partial<SystemQueryParams>) => {
      setFilters((prev) => ({ ...prev, ...newFilters }));
    },
    []
  );

  const refetch = useCallback((quiet = false) => fetchSystems(quiet), [fetchSystems]);

  return {
    systems,
    loading,
    error,
    pagination,
    refetch,
    updateFilters,
    filters,
  };
};

export default useSystems;
