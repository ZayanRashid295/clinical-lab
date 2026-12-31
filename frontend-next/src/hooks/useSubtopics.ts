import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { SubtopicsService } from "../app/services/content/subtopics.service";
import { Subtopic, SubtopicQueryParams } from "../app/types/content";

interface UseSubtopicsResult {
  subtopics: Subtopic[];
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
  updateFilters: (newFilters: Partial<SubtopicQueryParams>) => void;
  filters: SubtopicQueryParams;
}

const useSubtopics = (
  initialFilters: SubtopicQueryParams = {}
): UseSubtopicsResult => {
  const [subtopics, setSubtopics] = useState<Subtopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [filters, setFilters] = useState<SubtopicQueryParams>({
    page: 1,
    limit: 10,
    sortBy: "order",
    sortOrder: "asc",
    ...initialFilters,
  });

  const service = useMemo(() => new SubtopicsService(), []);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  const fetchSubtopics = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }

      const response = await service.getSubtopics(filters);
      if (request !== latest.current) return;
      setError(null);

      if (Array.isArray(response)) {
        setSubtopics(response);
        setPagination(null);
      } else {
        setSubtopics(response.data);
        setPagination(response.pagination);
      }
    } catch (err) {
      if (quiet || request !== latest.current) return;
      setError(
        err instanceof Error ? err.message : "Failed to fetch subtopics"
      );
      setSubtopics([]);
    } finally {
      if (!quiet && request === latest.current) setLoading(false);
    }
  }, [service, filters]);

  useEffect(() => {
    fetchSubtopics();
  }, [fetchSubtopics]);

  const updateFilters = useCallback(
    (newFilters: Partial<SubtopicQueryParams>) => {
      setFilters((prev) => ({ ...prev, ...newFilters }));
    },
    []
  );

  const refetch = useCallback((quiet = false) => fetchSubtopics(quiet), [fetchSubtopics]);

  return {
    subtopics,
    loading,
    error,
    pagination,
    refetch,
    updateFilters,
    filters,
  };
};

export default useSubtopics;
