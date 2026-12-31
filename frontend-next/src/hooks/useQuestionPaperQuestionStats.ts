import { useState, useEffect, useCallback, useMemo } from "react";
import { QuestionPaperQuestionsService } from "../app/services/assessments/question-paper-questions.service";

interface QuestionPaperQuestionStats {
  total: number;
  answered: number;
  unanswered: number;
  correct: number;
  incorrect: number;
}

interface UseQuestionPaperQuestionStatsResult {
  stats: QuestionPaperQuestionStats | null;
  loading: boolean;
  error: string | null;
  /** `quiet` keeps the numbers on the page while loading, and when it fails. */
  refetch: (quiet?: boolean) => Promise<void>;
}

const useQuestionPaperQuestionStats = (): UseQuestionPaperQuestionStatsResult => {
  const [stats, setStats] = useState<QuestionPaperQuestionStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const questionPaperQuestionsService = useMemo(() => new QuestionPaperQuestionsService(), []);

  const fetchStats = useCallback(async (quiet = false) => {
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }
      const response =
        await questionPaperQuestionsService.getQuestionPaperQuestionStats();
      setStats(response);
    } catch (err) {
      if (quiet) return;
      setError(
        err instanceof Error
          ? err.message
          : "Failed to fetch question paper question stats"
      );
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [questionPaperQuestionsService]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return {
    stats,
    loading,
    error,
    refetch: fetchStats,
  };
};

export default useQuestionPaperQuestionStats;

