import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { UsersService } from "../app/services/users/users.service";
import { User, UserQueryParams, UserFilters } from "../app/types/user";

interface UseUsersResult {
  users: User[];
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
  updateFilters: (newFilters: Partial<UserFilters>) => void;
  filters: UserQueryParams;
}

const useUsers = (initialFilters: UserQueryParams = {}): UseUsersResult => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [filters, setFilters] = useState<UserQueryParams>({
    page: 1,
    limit: 10,
    sortBy: "createdAt",
    sortOrder: "desc",
    ...initialFilters,
  });

  const usersService = useMemo(() => new UsersService(), []);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  const fetchUsers = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }

      const response = await usersService.getUsers(filters);
      if (request !== latest.current) return;
      setError(null);

      // Handle both PaginatedResponse and User[] return types
      if (Array.isArray(response)) {
        setUsers(response);
        setPagination(null);
      } else {
        setUsers(response.data);
        setPagination(response.pagination);
      }
    } catch (err) {
      if (quiet || request !== latest.current) return;
      setError(err instanceof Error ? err.message : "Failed to fetch users");
      setUsers([]);
    } finally {
      if (!quiet && request === latest.current) setLoading(false);
    }
  }, [usersService, filters]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const updateFilters: (newFilters: Partial<UserFilters>) => void = useCallback((newFilters: Partial<UserFilters>) => {
    setFilters((prev) => ({ ...prev, ...newFilters } as UserQueryParams));
  }, []);

  const refetch = useCallback((quiet = false) => fetchUsers(quiet), [fetchUsers]);

  return {
    users,
    loading,
    error,
    pagination,
    refetch,
    updateFilters,
    filters,
  };
};

export default useUsers;
