import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ActivityLogsService } from "../app/services/admin/activity-logs.service";
import {
  ActivityLog,
  ActivityLogFilterOptions,
  ActivityLogQueryParams,
} from "../app/types/activity-log";

interface UseActivityLogsResult {
  logs: ActivityLog[];
  loading: boolean;
  error: string | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null;
  filterOptions: ActivityLogFilterOptions | null;
  /** `quiet` keeps what is on the page while loading, and when it fails. */
  refetch: (quiet?: boolean) => Promise<void>;
  updateFilters: (newFilters: Partial<ActivityLogQueryParams>) => void;
  filters: ActivityLogQueryParams;
  exportCsv: () => Promise<void>;
  exporting: boolean;
}

const useActivityLogs = (
  initialFilters: ActivityLogQueryParams = {},
): UseActivityLogsResult => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterOptions, setFilterOptions] =
    useState<ActivityLogFilterOptions | null>(null);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [filters, setFilters] = useState<ActivityLogQueryParams>({
    page: 1,
    limit: 25,
    sortBy: "createdAt",
    sortOrder: "desc",
    ...initialFilters,
  });

  const service = useMemo(() => new ActivityLogsService(), []);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  const fetchLogs = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }
      const response = await service.getLogs(filters);
      if (request !== latest.current) return;
      setError(null);
      setLogs(response.data);
      setPagination(response.pagination);
    } catch (err) {
      if (quiet || request !== latest.current) return;
      setError(err instanceof Error ? err.message : "Failed to fetch activity logs");
      setLogs([]);
    } finally {
      if (!quiet && request === latest.current) setLoading(false);
    }
  }, [service, filters]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    service
      .getFilterOptions()
      .then(setFilterOptions)
      .catch(() => undefined);
  }, [service]);

  const updateFilters = useCallback(
    (newFilters: Partial<ActivityLogQueryParams>) => {
      setFilters((prev) => ({ ...prev, ...newFilters }));
    },
    [],
  );

  const refetch = useCallback((quiet = false) => fetchLogs(quiet), [fetchLogs]);

  const exportCsv = useCallback(async () => {
    try {
      setExporting(true);
      const blob = await service.exportCsv(filters);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `activity-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export logs");
    } finally {
      setExporting(false);
    }
  }, [service, filters]);

  return {
    logs,
    loading,
    error,
    pagination,
    filterOptions,
    refetch,
    updateFilters,
    filters,
    exportCsv,
    exporting,
  };
};

export default useActivityLogs;
