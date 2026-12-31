import { useState, useEffect, useCallback, useMemo } from "react";
import { QuestionChoicesService } from "../app/services/questions/question-choices.service";

interface QuestionChoiceStats {
  total: number;
  correct: number;
  incorrect: number;
}

interface UseQuestionChoiceStatsResult {
  stats: QuestionChoiceStats | null;
  loading: boolean;
  error: string | null;
  /** `quiet` keeps the numbers on the page while loading, and when it fails. */
  refetch: (quiet?: boolean) => Promise<void>;
}

const useQuestionChoiceStats = (): UseQuestionChoiceStatsResult => {
  const [stats, setStats] = useState<QuestionChoiceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const questionChoicesService = useMemo(() => new QuestionChoicesService(), []);

  const fetchStats = useCallback(async (quiet = false) => {
    try {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }
      const response = await questionChoicesService.getQuestionChoiceStats();
      setStats(response);
    } catch (err) {
      if (quiet) return;
      setError(
        err instanceof Error
          ? err.message
          : "Failed to fetch question choice stats"
      );
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [questionChoicesService]);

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

export default useQuestionChoiceStats;

