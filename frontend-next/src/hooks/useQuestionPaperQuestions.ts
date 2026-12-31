import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { QuestionPaperQuestionsService } from "../app/services/assessments/question-paper-questions.service";
import {
  QuestionPaperQuestion,
  QuestionPaperQuestionQueryParams,
} from "../app/types/question-paper-question";

interface UseQuestionPaperQuestionsResult {
  questionPaperQuestions: QuestionPaperQuestion[];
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
    newFilters: Partial<QuestionPaperQuestionQueryParams>
  ) => void;
  filters: QuestionPaperQuestionQueryParams;
}

const useQuestionPaperQuestions = (
  initialFilters: QuestionPaperQuestionQueryParams = {}
): UseQuestionPaperQuestionsResult => {
  const [questionPaperQuestions, setQuestionPaperQuestions] = useState<
    QuestionPaperQuestion[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [filters, setFilters] =
    useState<QuestionPaperQuestionQueryParams>({
      page: 1,
      limit: 10,
      sortBy: "order",
      sortOrder: "asc",
      ...initialFilters,
    });

  const questionPaperQuestionsService = useMemo(() => new QuestionPaperQuestionsService(), []);

  /** Only the answer for the latest filters may be shown. */
  const latest = useRef(0);

  const fetchQuestionPaperQuestions = useCallback(async (quiet = false) => {
    const request = quiet ? latest.current : ++latest.current;
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }

      const response =
        await questionPaperQuestionsService.getQuestionPaperQuestions(filters);
      if (request !== latest.current) return;
      setError(null);

      if (Array.isArray(response)) {
        setQuestionPaperQuestions(response);
        setPagination(null);
      } else {
        setQuestionPaperQuestions(response.data);
        setPagination(response.pagination);
      }
    } catch (err) {
      if (quiet || request !== latest.current) return;
      setError(
        err instanceof Error
          ? err.message
          : "Failed to fetch question paper questions"
      );
      setQuestionPaperQuestions([]);
    } finally {
      if (!quiet && request === latest.current) setLoading(false);
    }
  }, [questionPaperQuestionsService, filters]);

  useEffect(() => {
    fetchQuestionPaperQuestions();
  }, [fetchQuestionPaperQuestions]);

  const updateFilters = useCallback(
    (newFilters: Partial<QuestionPaperQuestionQueryParams>) => {
      setFilters((prev) => ({ ...prev, ...newFilters }));
    },
    []
  );

  const refetch = useCallback((quiet = false) => fetchQuestionPaperQuestions(quiet), [fetchQuestionPaperQuestions]);

  return {
    questionPaperQuestions,
    loading,
    error,
    pagination,
    refetch,
    updateFilters,
    filters,
  };
};

export default useQuestionPaperQuestions;

