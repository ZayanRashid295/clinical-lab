import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { QuestionChoicesService } from "../app/services/questions/question-choices.service";
import {
  QuestionChoice,
  QuestionChoiceQueryParams,
} from "../app/types/question";

interface UseQuestionChoicesResult {
  questionChoices: QuestionChoice[];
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
  updateFilters: (
    newFilters: Partial<QuestionChoiceQueryParams>
  ) => void;
  filters: QuestionChoiceQueryParams;
}

const useQuestionChoices = (
  initialFilters: QuestionChoiceQueryParams = {}
): UseQuestionChoicesResult => {
  const [questionChoices, setQuestionChoices] = useState<QuestionChoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [filters, setFilters] = useState<QuestionChoiceQueryParams>({
    page: 1,
    limit: 10,
    sortBy: "order",
    sortOrder: "asc",
    ...initialFilters,
  });

  const questionChoicesService = useMemo(() => new QuestionChoicesService(), []);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  const fetchQuestionChoices = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }

      const response = await questionChoicesService.getQuestionChoices(filters);
      if (request !== latest.current) return;
      setError(null);

      if (Array.isArray(response)) {
        setQuestionChoices(response);
        setPagination(null);
      } else {
        setQuestionChoices(response.data);
        setPagination(response.pagination);
      }
    } catch (err) {
      if (quiet || request !== latest.current) return;
      setError(
        err instanceof Error
          ? err.message
          : "Failed to fetch question choices"
      );
      setQuestionChoices([]);
    } finally {
      if (!quiet && request === latest.current) setLoading(false);
    }
  }, [questionChoicesService, filters]);

  useEffect(() => {
    fetchQuestionChoices();
  }, [fetchQuestionChoices]);

  const updateFilters = useCallback(
    (newFilters: Partial<QuestionChoiceQueryParams>) => {
      setFilters((prev) => ({ ...prev, ...newFilters }));
    },
    []
  );

  const refetch = useCallback((quiet = false) => fetchQuestionChoices(quiet), [fetchQuestionChoices]);

  return {
    questionChoices,
    loading,
    error,
    pagination,
    refetch,
    updateFilters,
    filters,
  };
};

export default useQuestionChoices;

