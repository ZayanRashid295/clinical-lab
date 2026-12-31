import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { QuestionPapersService } from "../app/services/assessments/question-papers.service";
import {
  QuestionPaper,
  QuestionPaperQueryParams,
} from "../app/types/assessment";

interface UseQuestionPapersResult {
  questionPapers: QuestionPaper[];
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
  updateFilters: (newFilters: Partial<QuestionPaperQueryParams>) => void;
  filters: QuestionPaperQueryParams;
}

const useQuestionPapers = (
  initialFilters: QuestionPaperQueryParams = {}
): UseQuestionPapersResult => {
  const [questionPapers, setQuestionPapers] = useState<QuestionPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [filters, setFilters] = useState<QuestionPaperQueryParams>({
    page: 1,
    limit: 10,
    sortBy: "createdAt",
    sortOrder: "desc",
    ...initialFilters,
  });

  const questionPapersService = useMemo(() => new QuestionPapersService(), []);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  const fetchQuestionPapers = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }

      const response = await questionPapersService.getQuestionPapers(filters);
      if (request !== latest.current) return;
      setError(null);

      if (Array.isArray(response)) {
        setQuestionPapers(response);
        setPagination(null);
      } else {
        setQuestionPapers(response.data);
        setPagination(response.pagination);
      }
    } catch (err) {
      if (quiet || request !== latest.current) return;
      setError(
        err instanceof Error
          ? err.message
          : "Failed to fetch question papers"
      );
      setQuestionPapers([]);
    } finally {
      if (!quiet && request === latest.current) setLoading(false);
    }
  }, [questionPapersService, filters]);

  useEffect(() => {
    fetchQuestionPapers();
  }, [fetchQuestionPapers]);

  const updateFilters = useCallback(
    (newFilters: Partial<QuestionPaperQueryParams>) => {
      setFilters((prev) => ({ ...prev, ...newFilters }));
    },
    []
  );

  const refetch = useCallback((quiet = false) => fetchQuestionPapers(quiet), [fetchQuestionPapers]);

  return {
    questionPapers,
    loading,
    error,
    pagination,
    refetch,
    updateFilters,
    filters,
  };
};

export default useQuestionPapers;

