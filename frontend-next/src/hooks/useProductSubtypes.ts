import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ProductSubtypesService } from "../app/services/products/product-subtypes.service";
import {
  ProductSubtype,
  ProductSubtypeQueryParams,
} from "../app/types/product";

interface UseProductSubtypesResult {
  subtypes: ProductSubtype[];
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
  updateFilters: (newFilters: Partial<ProductSubtypeQueryParams>) => void;
  filters: ProductSubtypeQueryParams;
}

const useProductSubtypes = (
  initialFilters: ProductSubtypeQueryParams = {}
): UseProductSubtypesResult => {
  const [subtypes, setSubtypes] = useState<ProductSubtype[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [filters, setFilters] = useState<ProductSubtypeQueryParams>({
    page: 1,
    limit: 10,
    sortBy: "createdAt",
    sortOrder: "desc",
    ...initialFilters,
  });

  const subtypesService = useMemo(() => new ProductSubtypesService(), []);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  const fetchSubtypes = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }

      const response = await subtypesService.getSubtypes(filters);
      if (request !== latest.current) return;
      setError(null);

      // Handle both PaginatedResponse and ProductSubtype[] return types
      if (Array.isArray(response)) {
        setSubtypes(response);
        setPagination(null);
      } else {
        setSubtypes(response.data);
        setPagination(response.pagination);
      }
    } catch (err) {
      if (quiet || request !== latest.current) return;
      setError(
        err instanceof Error ? err.message : "Failed to fetch product subtypes"
      );
      setSubtypes([]);
    } finally {
      if (!quiet && request === latest.current) setLoading(false);
    }
  }, [subtypesService, filters]);

  useEffect(() => {
    fetchSubtypes();
  }, [fetchSubtypes]);

  const updateFilters = useCallback(
    (newFilters: Partial<ProductSubtypeQueryParams>) => {
      setFilters((prev) => ({ ...prev, ...newFilters }));
    },
    []
  );

  const refetch = useCallback((quiet = false) => fetchSubtypes(quiet), [fetchSubtypes]);

  return {
    subtypes,
    loading,
    error,
    pagination,
    refetch,
    updateFilters,
    filters,
  };
};

export default useProductSubtypes;

