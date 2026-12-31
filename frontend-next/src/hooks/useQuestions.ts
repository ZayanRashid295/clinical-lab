import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { QuestionsService } from "../app/services/questions/questions.service";
import { Question, QuestionQueryParams } from "../app/types/question";

interface UseQuestionsResult {
  questions: Question[];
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
  updateFilters: (newFilters: Partial<QuestionQueryParams>) => void;
  filters: QuestionQueryParams;
}

const useQuestions = (
  initialFilters: QuestionQueryParams = {}
): UseQuestionsResult => {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [filters, setFilters] = useState<QuestionQueryParams>({
    page: 1,
    limit: 10,
    sortBy: "createdAt",
    sortOrder: "asc",
    ...initialFilters,
  });

  const questionsService = useMemo(() => new QuestionsService(), []);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  const fetchQuestions = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }

      const response = await questionsService.getQuestions(filters);
      if (request !== latest.current) return;
      setError(null);

      if (Array.isArray(response)) {
        setQuestions(response);
        setPagination(null);
      } else {
        setQuestions(response.data);
        setPagination(response.pagination);
      }
    } catch (err) {
      if (quiet || request !== latest.current) return;
      setError(
        err instanceof Error ? err.message : "Failed to fetch questions"
      );
      setQuestions([]);
    } finally {
      if (!quiet && request === latest.current) setLoading(false);
    }
  }, [questionsService, filters]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  const updateFilters = useCallback(
    (newFilters: Partial<QuestionQueryParams>) => {
      setFilters((prev) => ({ ...prev, ...newFilters }));
    },
    []
  );

  const refetch = useCallback((quiet = false) => fetchQuestions(quiet), [fetchQuestions]);

  return {
    questions,
    loading,
    error,
    pagination,
    refetch,
    updateFilters,
    filters,
  };
};

export default useQuestions;

