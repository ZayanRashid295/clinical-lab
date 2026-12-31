import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { TopicsService } from "../app/services/content/topics.service";
import { Topic, TopicQueryParams } from "../app/types/content";

interface UseTopicsResult {
  topics: Topic[];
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
  updateFilters: (newFilters: Partial<TopicQueryParams>) => void;
  filters: TopicQueryParams;
}

const useTopics = (
  initialFilters: TopicQueryParams = {}
): UseTopicsResult => {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [filters, setFilters] = useState<TopicQueryParams>({
    page: 1,
    limit: 10,
    sortBy: "order",
    sortOrder: "asc",
    ...initialFilters,
  });

  const topicsService = useMemo(() => new TopicsService(), []);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  const fetchTopics = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }

      const response = await topicsService.getTopics(filters);
      if (request !== latest.current) return;
      setError(null);

      if (Array.isArray(response)) {
        setTopics(response);
        setPagination(null);
      } else {
        setTopics(response.data);
        setPagination(response.pagination);
      }
    } catch (err) {
      if (quiet || request !== latest.current) return;
      setError(
        err instanceof Error ? err.message : "Failed to fetch topics"
      );
      setTopics([]);
    } finally {
      if (!quiet && request === latest.current) setLoading(false);
    }
  }, [topicsService, filters]);

  useEffect(() => {
    fetchTopics();
  }, [fetchTopics]);

  const updateFilters = useCallback(
    (newFilters: Partial<TopicQueryParams>) => {
      setFilters((prev) => ({ ...prev, ...newFilters }));
    },
    []
  );

  const refetch = useCallback((quiet = false) => fetchTopics(quiet), [fetchTopics]);

  return {
    topics,
    loading,
    error,
    pagination,
    refetch,
    updateFilters,
    filters,
  };
};

export default useTopics;
