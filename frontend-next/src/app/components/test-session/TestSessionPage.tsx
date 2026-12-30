"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/router";
import { useQuestionTimer } from "@/hooks/useQuestionTimer";
import { answerToSave, savedAnswerIndex } from "@/app/utils/saved-answer";
import { needsTestPage, openTestUrl } from "@/app/utils/test-completion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Progress } from "@/shared/ui/progress";
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Flag,
  CheckCircle,
  Bookmark,
  ShieldAlert,
  Lock,
} from "lucide-react";
import Link from "next/link";
import {
  ApiHttpError,
  getApiErrorMessage,
  isSubscriptionUpgradeRequiredError,
  subscriptionGateFromApiError,
} from "@/app/services/base/api-http-error";
import { withRetry } from "@/app/services/base/with-retry";
import { Skeleton } from "@/shared/ui/skeleton";
import { ProtectedMcqContent } from "@/app/components/question-generator/ProtectedMcqContent";
import { QuestionPapersService } from "@/app/services/assessments/question-papers.service";
import { QuestionPaperQuestionsService } from "@/app/services/assessments/question-paper-questions.service";
import { QuestionsService } from "@/app/services/questions/questions.service";
import { authService } from "@/shared/services/auth.service";
import RichContentRenderer from "@/app/components/question-generator/rich-content-renderer";
import { ReportQuestionButton } from "@/app/components/Launch/ReportQuestionButton";
import {
  buildExplanationContent,
  hasExplanation,
  type ExplanationContent,
} from "./explanation-content";

interface Test {
  id: string;
  name: string;
  mode: "tutor" | "timed";
  isTimed: boolean;
  questionPool: string;
  subjects: string[];
  systems: string[];
  questionCount: number;
  duration?: number;
  questions: string[];
  answers: Record<string, string>;
  markedQuestions: string[];
  status?: string;
  createdAt: string;
}

interface Question {
  id: string;
  text: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  explanationContent?: ExplanationContent;
  subject: string;
  system: string;
  topic: string;
  mcqTitle: string;
  difficulty: "Easy" | "Medium" | "Hard";
  imageUrl?: string;
}

function parseMcqTitleFromTags(tags: unknown, fallbackTitle?: string | null): string {
  const tagList = Array.isArray(tags) ? tags : [];
  for (const tag of tagList) {
    if (typeof tag === "string" && tag.startsWith("__mcqTitle:")) {
      return tag.replace("__mcqTitle:", "").trim();
    }
  }
  return fallbackTitle?.trim() || "";
}

function formatQuestionContextLabel(question: {
  system?: string;
  topic?: string;
  mcqTitle?: string;
}): string | null {
  const parts = [
    question.system?.trim() || "",
    question.topic?.trim() || "",
    question.mcqTitle?.trim() || "",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
}

/** Browsers send about six requests at once; more would only wait and run into their time limit. */
const QUESTIONS_AT_ONCE = 5;

export default function TestSessionPage() {
  const router = useRouter();
  const { id } = router.query;
  const [test, setTest] = useState<Test | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [qpqIds, setQpqIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loaded, setLoaded] = useState({ done: 0, total: 0 });
  /** Requests being repeated because the server didn't answer. */
  const [retrying, setRetrying] = useState(0);
  /** Raised by "Try again" to load the test once more. */
  const [attempt, setAttempt] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [markedQuestions, setMarkedQuestions] = useState<Set<number>>(new Set());
  const [showExplanation, setShowExplanation] = useState(false);
  const [startTime] = useState(Date.now());
  const [error, setError] = useState<string | null>(null);
  /** Plan / entitlement gate — show dedicated screen instead of raw ApiHttpError */
  const [planGate, setPlanGate] = useState<{
    title: string;
    description: string;
    detail?: string;
  } | null>(null);
  const [submitResult, setSubmitResult] = useState<{
    totalQuestions: number;
    answeredQuestions: number;
    correctAnswers: number;
    incorrectAnswers: number;
    score: number;
    percentage: number;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** The test is finished: answers are fixed and every explanation is open. */
  const [isEnded, setIsEnded] = useState(false);
  const questionTimer = useQuestionTimer(
    questions.length > 0 ? qpqIds[currentQuestionIndex] : undefined,
    test !== null && !isEnded,
    (qpqId, seconds) => {
      questionPaperQuestionsService
        .saveTimeSpent(qpqId, seconds)
        .catch((err) => console.error("Failed to save time spent:", err));
      return true;
    }
  );
  const [showSubmitDialog, setShowSubmitDialog] = useState(false);
  
  const questionPapersService = new QuestionPapersService();
  const questionPaperQuestionsService = new QuestionPaperQuestionsService();
  const questionsService = new QuestionsService();

  useEffect(() => {
    if (!id || typeof id !== "string") return;

    // A request that never answers must not leave the page loading for ever.
    const load = <T,>(run: () => Promise<T>) =>
      withRetry(run, {
        timeoutMs: 20_000,
        onWaiting: () => {
          setRetrying((n) => n + 1);
          return () => setRetrying((n) => n - 1);
        },
      });

    const fetchTest = async () => {
      try {
        setIsLoading(true);
        setLoaded({ done: 0, total: 0 });
        setError(null);
        
        // Fetch question paper using the service
        // Asked for together, so the page doesn't wait for one after the other.
        const listRequest = load(() => questionPaperQuestionsService.getQuestionPaperQuestions({
          questionPaperId: id,
          // Tests hold at most 40 questions; the default page is only 10.
          limit: 100,
        }));
        // Its error is reported where it is awaited; without this it would also be "unhandled".
        listRequest.catch(() => undefined);
        const questionPaper = await load(() => questionPapersService.getQuestionPaper(id));
        if (needsTestPage(questionPaper)) {
          // Only the other page has the countdown and hides the explanations.
          await router.replace(openTestUrl(id, questionPaper.type));
          return;
        }
        
        // Fetch question paper questions
        const questionsResponse = await listRequest;
        
        // Handle paginated response
        const questionPaperQuestions = Array.isArray(questionsResponse)
          ? questionsResponse
          : (questionsResponse as any)?.data || [];

        // Transform question paper to test format
        const testData: Test = {
          id: questionPaper.id,
          name: questionPaper.name,
          mode: questionPaper.timeLimit ? "timed" : "tutor",
          isTimed: !!questionPaper.timeLimit,
          questionPool: "Custom",
          subjects: [],
          systems: [],
          questionCount: questionPaperQuestions.length,
          duration: questionPaper.timeLimit,
          questions: [],
          answers: {},
          markedQuestions: [],
          status: "in-progress",
          createdAt: questionPaper.createdAt,
        };

        // Extract questions and restore answers/marked status
        if (questionPaperQuestions.length > 0) {
          const questionIds: string[] = [];
          const orderedQpqIds: string[] = [];
          const answers: Record<string, string> = {};
          const markedQuestions: string[] = [];

          // Sort by order to maintain question sequence
          const sortedQuestions = [...questionPaperQuestions].sort((a, b) => (a.order || 0) - (b.order || 0));

          sortedQuestions.forEach((qpq: any) => {
            questionIds.push(qpq.questionId);
            orderedQpqIds.push(qpq.id);
            questionTimer.restore(qpq.id, qpq.timeSpent);
            if (qpq.userAnswer) {
              answers[qpq.questionId] = qpq.userAnswer;
            }
            if (qpq.markedForReview) {
              markedQuestions.push(qpq.questionId);
            }
          });

          testData.questions = questionIds;
          testData.answers = answers;
          testData.markedQuestions = markedQuestions;
          setQpqIds(orderedQpqIds);

          const fetchQuestion = async (questionId: string): Promise<Question> => {
            const question = await load(() => questionsService.getQuestion(questionId));
            setLoaded((prev) => ({ ...prev, done: prev.done + 1 }));
            const q = question as any;
            const systemName = q.system?.name || "General";
            const topicName = q.topic?.name || "General";
            return {
              id: question.id,
              text: q.stem || question.question,
              options: (question.choices || []).map((c: any) => c.text),
              correctAnswer:
                (question.choices || []).find((c: any) => c.isCorrect)?.text || "",
              explanation: question.explanation || "",
              explanationContent: buildExplanationContent(q),
              subject: q.category?.name || systemName,
              system: systemName,
              topic: topicName,
              mcqTitle: parseMcqTitleFromTags(q.tags, q.title),
              difficulty: "Medium" as const,
              imageUrl: q.imageUrl,
            };
          };

          setLoaded({ done: 0, total: questionIds.length });
          // The first one alone: without a plan it is refused, and so would all the others be.
          const fetchedQuestions: Question[] = [await fetchQuestion(questionIds[0])];
          let next = 1;
          const loadRest = async () => {
            while (next < questionIds.length) {
              const index = next++;
              fetchedQuestions[index] = await fetchQuestion(questionIds[index]);
            }
          };
          await Promise.all(Array.from({ length: QUESTIONS_AT_ONCE }, loadRest));
          setQuestions(fetchedQuestions);

          // Deep link from the results page: /test-session/<id>?question=<questionId>
          const wanted = typeof router.query.question === "string" ? router.query.question : null;
          if (wanted) {
            const wantedIdx = fetchedQuestions.findIndex((fq) => fq.id === wanted);
            if (wantedIdx >= 0) setCurrentQuestionIndex(wantedIdx);
          }

          // Restore answers and marked questions by index
          const restoredAnswers: Record<number, string> = {};
          const restoredMarked = new Set<number>();

          sortedQuestions.forEach((qpq: any, index: number) => {
            // Restore answers as option text, however they were saved
            const question = fetchedQuestions[index];
            const chosen = savedAnswerIndex(
              qpq.userAnswer,
              question.options.map((text) => ({ text, isCorrect: text === question.correctAnswer })),
              qpq.isCorrect
            );
            if (chosen >= 0) {
              restoredAnswers[index] = question.options[chosen];
            }
            if (qpq.markedForReview) {
              restoredMarked.add(index);
            }
          });

          setSelectedAnswers(restoredAnswers);
          setMarkedQuestions(restoredMarked);
        }

        setTest(testData);
        setIsEnded(Boolean(questionPaper.completedAt));
      } catch (err: unknown) {
        if (
          ApiHttpError.is(err) &&
          isSubscriptionUpgradeRequiredError(err)
        ) {
          setPlanGate(subscriptionGateFromApiError(err));
        } else {
          setError(getApiErrorMessage(err, "Failed to load test"));
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchTest();
  }, [id, attempt]);

  const handleAnswerSelect = (answer: string) => {
    if (isEnded) return;
    const newAnswers = {
      ...selectedAnswers,
      [currentQuestionIndex]: answer,
    };
    setSelectedAnswers(newAnswers);

    if (test && test.questions && test.questions[currentQuestionIndex]) {
      const questionId = test.questions[currentQuestionIndex];
      const updatedAnswers = {
        ...(test.answers || {}),
        [questionId]: answer,
      };
      setTest({ ...test, answers: updatedAnswers });

      const qpqId = qpqIds[currentQuestionIndex];
      const isCorrect =
        questions[currentQuestionIndex]?.correctAnswer === answer;

      if (qpqId) {
        questionPaperQuestionsService
          .updateQuestionPaperQuestion(qpqId, {
            userAnswer: answerToSave(answer, questions[currentQuestionIndex].options),
            isCorrect,
            timeSpent: questionTimer.seconds(qpqId),
          })
          .catch((err) => {
            console.error("Failed to persist answer:", err);
          });
      }
    }

    if (!test?.isTimed) {
      setShowExplanation(true);
      // On phones the explanation sits below the options: bring it into view.
      if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
        window.setTimeout(() => {
          document
            .querySelector('[data-testid="explanation-panel"]')
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
      }
    }
  };

  const handleToggleMark = () => {
    const newMarked = new Set(markedQuestions);
    const willMark = !newMarked.has(currentQuestionIndex);
    if (willMark) {
      newMarked.add(currentQuestionIndex);
    } else {
      newMarked.delete(currentQuestionIndex);
    }
    setMarkedQuestions(newMarked);

    if (test && test.questions) {
      const markedIds = Array.from(newMarked).map((idx) => test.questions[idx]);
      setTest({ ...test, markedQuestions: markedIds });

      const qpqId = qpqIds[currentQuestionIndex];
      if (qpqId) {
        questionPaperQuestionsService
          .updateQuestionPaperQuestion(qpqId, {
            markedForReview: willMark,
          })
          .catch((err) => {
            console.error("Failed to persist mark:", err);
          });
      }
    }
  };

  const handleNext = () => {
    setShowExplanation(false);
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
    }
  };

  const handlePrevious = () => {
    setShowExplanation(false);
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex((prev) => prev - 1);
    }
  };

  const handleGoTo = (index: number) => {
    if (index === currentQuestionIndex || index < 0 || index >= questions.length) return;
    setShowExplanation(false);
    setCurrentQuestionIndex(index);
  };

  const handleSubmitTest = async () => {
    if (!test || !id || typeof id !== "string") return;
    setIsSubmitting(true);
    setError(null);

    const user = authService.getCurrentUser();
    if (!user?.id) {
      setError("You must be signed in to submit a test.");
      setIsSubmitting(false);
      return;
    }

    const answersPayload = qpqIds
      .map((qpqId, idx) => {
        const userAnswer = selectedAnswers[idx];
        if (!qpqId || userAnswer === undefined) return null;
        return {
          questionPaperQuestionId: qpqId,
          userAnswer: answerToSave(userAnswer, questions[idx].options),
          timeSpent: questionTimer.seconds(qpqId),
          markedForReview: markedQuestions.has(idx),
        };
      })
      .filter(Boolean) as Array<{
      questionPaperQuestionId: string;
      userAnswer: string;
      timeSpent: number;
      markedForReview: boolean;
    }>;

    try {
      const response = await questionPapersService.submitAssessment(id, {
        userId: user.id,
        answers: answersPayload,
      });
      setSubmitResult({
        ...response.results,
        answeredQuestions: answersPayload.length,
      });
      setIsEnded(true);
    } catch (err: unknown) {
      if (
        ApiHttpError.is(err) &&
        isSubscriptionUpgradeRequiredError(err)
      ) {
        setPlanGate(subscriptionGateFromApiError(err));
      } else {
        setError(getApiErrorMessage(err, "Failed to submit test"));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full space-y-4 px-4 py-4 sm:px-6 lg:px-8">
        <div className="space-y-4 max-w-5xl mx-auto">
          <Skeleton className="h-8 w-64" />
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-full" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-32 w-full" />
            </CardContent>
          </Card>
          <p role="status" className="text-center text-sm text-slate-600 dark:text-slate-400">
            {loaded.total > 0
              ? `Loading your test: ${loaded.done} of ${loaded.total} questions`
              : "Loading your test…"}
            {retrying > 0 && (
              <span className="mt-1 block text-amber-700 dark:text-amber-400">
                The connection is slow. Trying again…
              </span>
            )}
          </p>
        </div>
      </div>
    );
  }

  if (planGate) {
    return (
      <div className="px-4 py-12">
        <div className="mx-auto flex max-w-lg flex-col items-center text-center">
          <Card className="w-full overflow-hidden border-slate-200/90 shadow-lg shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900">
            <div className="h-1 w-full bg-gradient-to-r from-amber-400 via-emerald-500 to-teal-600" />
            <CardHeader className="space-y-4 pb-2 pt-8">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/50 dark:text-amber-200 dark:ring-amber-900/50">
                <ShieldAlert className="h-7 w-7" aria-hidden />
              </div>
              <CardTitle className="text-xl font-semibold leading-snug text-slate-900 dark:text-white">
                {planGate.title}
              </CardTitle>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {planGate.description}
              </p>
              {planGate.detail && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400">
                  {planGate.detail}
                </p>
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-2 pb-8 sm:flex-row sm:justify-center sm:gap-3">
              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-700 sm:w-auto"
                asChild
              >
                <Link href="/billing">View plans and billing</Link>
              </Button>
              <Button variant="outline" className="w-full sm:w-auto" asChild>
                <Link href="/previous-tests">Back to my tests</Link>
              </Button>
              <Button
                variant="ghost"
                className="w-full text-slate-600 sm:w-auto"
                type="button"
                onClick={() => router.push("/dashboard")}
              >
                Dashboard
              </Button>
            </CardContent>
          </Card>
          <p className="mt-6 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-500">
            If you believe this is a mistake—for example you recently upgraded—try refreshing after a minute or contact support with the message above.
          </p>
        </div>
      </div>
    );
  }

  if (submitResult && test) {
    const totalSeconds = Math.max(
      0,
      Math.floor((Date.now() - startTime) / 1000)
    );
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    return (
      <div className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto space-y-6" data-testid="page-test-results">
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl text-gray-900 dark:text-white">
                Test Submitted
              </CardTitle>
              <p className="text-gray-600 dark:text-gray-400">{test.name}</p>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="rounded-lg border p-4 text-center">
                  <div className="text-3xl font-bold text-gray-900 dark:text-white">
                    {submitResult.percentage}%
                  </div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Score</div>
                </div>
                <div className="rounded-lg border p-4 text-center">
                  <div className="text-3xl font-bold text-green-600 dark:text-green-400">
                    {submitResult.correctAnswers}
                  </div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Correct</div>
                </div>
                <div className="rounded-lg border p-4 text-center">
                  <div className="text-3xl font-bold text-red-600 dark:text-red-400">
                    {submitResult.incorrectAnswers}
                  </div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Incorrect</div>
                </div>
                <div className="rounded-lg border p-4 text-center">
                  <div className="text-3xl font-bold text-gray-900 dark:text-white">
                    {minutes}m {seconds}s
                  </div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">Time</div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600 dark:text-gray-400">
                    Answered {submitResult.answeredQuestions} of {submitResult.totalQuestions}
                  </span>
                </div>
                <Progress
                  value={
                    submitResult.totalQuestions > 0
                      ? (submitResult.answeredQuestions / submitResult.totalQuestions) * 100
                      : 0
                  }
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={() => {
                    setSubmitResult(null);
                    setShowExplanation(true);
                    setCurrentQuestionIndex(0);
                  }}
                  data-testid="button-review-answers"
                >
                  Review Answers
                </Button>
                <Button
                  variant="outline"
                  onClick={() => router.push("/previous-tests")}
                  data-testid="button-back-to-tests"
                >
                  Back to My Tests
                </Button>
                <Button
                  variant="outline"
                  onClick={() => router.push("/test-creation/study-create")}
                  data-testid="button-create-another"
                >
                  Create Another Test
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!test) {
    return (
      <div className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            This test couldn’t be opened
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            {error || "The test could not be loaded."}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={() => setAttempt((n) => n + 1)} data-testid="button-retry-load">
              Try again
            </Button>
            <Button variant="outline" onClick={() => router.push("/previous-tests")}>
              Back to my tests
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];
  const questionContextLabel = currentQuestion
    ? formatQuestionContextLabel(currentQuestion)
    : null;
  const selectedAnswer = selectedAnswers[currentQuestionIndex];
  const isAnswered = selectedAnswer !== undefined;
  // Tutor mode: an answered question always shows its explanation (also after
  // navigating back or reloading). Timed mode keeps the manual toggle.
  const explanationVisible = isEnded || showExplanation || (!test.isTimed && isAnswered);
  const totalAnswered = Object.keys(selectedAnswers).length;
  const unansweredCount = Math.max(0, questions.length - totalAnswered);
  const progressPercent = questions.length > 0 ? (totalAnswered / questions.length) * 100 : 0;

  const isCorrect = isAnswered && selectedAnswer === currentQuestion?.correctAnswer;
  const isIncorrect = isAnswered && selectedAnswer !== currentQuestion?.correctAnswer;

  const totalQuestions = questions.length || test.questionCount;
  const isLastQuestion = currentQuestionIndex === questions.length - 1;
  const correctIdx = currentQuestion ? currentQuestion.options.indexOf(currentQuestion.correctAnswer) : -1;
  const correctLetter = correctIdx >= 0 ? String.fromCharCode(65 + correctIdx) : "";

  const cardCls =
    "rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md";
  const paneHeadCls =
    "flex flex-shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3 text-sm dark:border-white/10";

  return (
    <div className="w-full px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-4" data-testid="page-test-session">
        {error && (
          <div
            className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
            data-testid="test-session-error"
          >
            <span>{error}</span>
            <Button variant="ghost" size="sm" onClick={() => setError(null)} data-testid="button-dismiss-error">
              Dismiss
            </Button>
          </div>
        )}

        {/* Session bar */}
        <header className={`${cardCls} px-5 py-3.5`}>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                {test.isTimed ? "Timed mode" : "Tutor mode"}
              </p>
              <h1 className="mt-0.5 truncate text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                {test.name}
              </h1>
            </div>
            <div className="flex items-center gap-3">
              {test.isTimed && test.duration && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300">
                  <Clock className="h-3.5 w-3.5" />
                  {test.duration} min
                </span>
              )}
              <span className="text-sm text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white">{totalAnswered}</span> / {totalQuestions} answered
              </span>
            </div>
          </div>
          {questions.length > 0 && (
            <nav className="mt-3 flex flex-wrap gap-1.5" aria-label="Questions in this test">
              {questions.map((q, i) => {
                const ans = selectedAnswers[i];
                const answered = ans !== undefined;
                const right = answered && ans === q.correctAnswer;
                const showResult = answered && !test.isTimed;
                const current = i === currentQuestionIndex;
                let tone =
                  "border-slate-200 text-slate-500 hover:border-primary-300 hover:text-slate-900 dark:border-white/10 dark:text-slate-400 dark:hover:text-white";
                if (answered && !showResult)
                  tone = "border-primary-200 bg-primary-50 text-primary-700 dark:border-[rgba(var(--color-primary-500-rgb),0.3)] dark:bg-[rgba(var(--color-primary-500-rgb),0.15)] dark:text-primary-300";
                if (showResult && right)
                  tone = "border-green-300 bg-green-50 text-green-700 dark:border-green-500/30 dark:bg-green-500/15 dark:text-green-300";
                if (showResult && !right)
                  tone = "border-red-300 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300";
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleGoTo(i)}
                    aria-current={current ? "step" : undefined}
                    aria-label={`Question ${i + 1}${answered ? ", answered" : ""}${markedQuestions.has(i) ? ", marked" : ""}`}
                    className={`relative grid h-8 w-8 place-items-center rounded-lg border text-xs font-semibold tabular-nums transition ${tone} ${current ? "ring-2 ring-primary-500 ring-offset-1 ring-offset-white dark:ring-offset-transparent" : ""}`}
                  >
                    {i + 1}
                    {markedQuestions.has(i) && (
                      <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-400 dark:border-slate-900" />
                    )}
                  </button>
                );
              })}
            </nav>
          )}
          <div
            className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progressPercent)}
            aria-label="Test progress"
          >
            <div
              className="h-full rounded-full bg-primary-600 transition-all"
              style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
            />
          </div>
        </header>

        {questions.length === 0 ? (
          <div className={`${cardCls} px-6 py-12 text-center`}>
            <p className="mb-4 text-slate-600 dark:text-slate-400">
              Test created successfully! Questions will be loaded from the question bank.
            </p>
            <p className="text-sm text-slate-500">Selected Subjects: {test.subjects.join(", ")}</p>
            <p className="text-sm text-slate-500">Selected Systems: {test.systems.join(", ")}</p>
            <p className="text-sm text-slate-500">Question Count: {test.questionCount}</p>
          </div>
        ) : currentQuestion ? (
          <ProtectedMcqContent mode="strict">
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              {/* Question pane */}
              <section className={`${cardCls} overflow-hidden`} data-testid={`question-card-${currentQuestionIndex}`}>
                <div className={paneHeadCls}>
                  <span className="text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white">Question {currentQuestionIndex + 1}</span> of {totalQuestions}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">
                      {currentQuestion.difficulty}
                    </span>
                    <button
                      type="button"
                      onClick={handleToggleMark}
                      className={`grid h-8 w-8 place-items-center rounded-lg transition hover:bg-slate-100 dark:hover:bg-white/10 ${markedQuestions.has(currentQuestionIndex) ? "text-amber-500" : "text-slate-400"}`}
                      title={markedQuestions.has(currentQuestionIndex) ? "Unmark question" : "Mark question"}
                      aria-label={markedQuestions.has(currentQuestionIndex) ? "Unmark question" : "Mark question"}
                    >
                      <Bookmark className={`h-4 w-4 ${markedQuestions.has(currentQuestionIndex) ? "fill-current" : ""}`} />
                    </button>
                  </div>
                </div>
                <div className="space-y-4 p-5">
                  {questionContextLabel && (
                    <p className="text-xs font-medium leading-relaxed text-primary-700 dark:text-primary-300">
                      {questionContextLabel}
                    </p>
                  )}
                  <p className="text-[0.95rem] leading-relaxed text-slate-900 dark:text-slate-100">
                    {currentQuestion.text}
                  </p>
                  <div className="space-y-2" role="radiogroup" aria-label="Answer options">
                    {currentQuestion.options.map((option, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const isThisCorrect = option === currentQuestion.correctAnswer;
                      const isSelected = selectedAnswer === option;
                      const locked = isEnded || (explanationVisible && !test.isTimed);
                      let state =
                        "border-slate-200 hover:border-primary-300 hover:bg-[rgba(var(--color-primary-50-rgb),0.5)] dark:border-white/10 dark:hover:border-[rgba(var(--color-primary-500-rgb),0.4)] dark:hover:bg-white/5";
                      let badge = "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300";
                      if (isSelected && !explanationVisible) {
                        state = "border-primary-500 bg-[rgba(var(--color-primary-50-rgb),0.6)] dark:border-[rgba(var(--color-primary-500-rgb),0.6)] dark:bg-[rgba(var(--color-primary-500-rgb),0.1)]";
                        badge = "bg-primary-600 text-white";
                      }
                      if (explanationVisible) {
                        if (isThisCorrect) {
                          state = "border-green-500 bg-green-50 dark:border-green-500/60 dark:bg-green-500/10";
                          badge = "bg-green-600 text-white";
                        } else if (isSelected) {
                          state = "border-red-500 bg-red-50 dark:border-red-500/60 dark:bg-red-500/10";
                          badge = "bg-red-600 text-white";
                        } else {
                          state = "border-slate-200 opacity-60 dark:border-white/10";
                        }
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          disabled={locked}
                          onClick={() => handleAnswerSelect(option)}
                          className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-sm leading-relaxed text-slate-900 transition disabled:cursor-default dark:text-slate-100 ${state}`}
                          data-testid={`option-${idx}`}
                        >
                          <span className={`grid h-6 w-6 flex-none place-items-center rounded-md text-xs font-semibold ${badge}`}>
                            {letter}
                          </span>
                          <span className="min-w-0 flex-1 pt-0.5">{option}</span>
                          {explanationVisible && isThisCorrect && <CheckCircle className="mt-0.5 h-5 w-5 flex-none text-green-600" />}
                          {explanationVisible && isSelected && !isThisCorrect && <Flag className="mt-0.5 h-5 w-5 flex-none text-red-600" />}
                        </button>
                      );
                    })}
                  </div>
                  {test.isTimed && isAnswered && !isEnded && (
                    <Button
                      variant="outline"
                      onClick={() => setShowExplanation(!showExplanation)}
                      data-testid="button-toggle-explanation"
                    >
                      {showExplanation ? "Hide" : "Show"} Explanation
                    </Button>
                  )}
                </div>
              </section>

              {/* Explanation pane */}
              {explanationVisible ? (
                <section
                  className={`${cardCls} flex flex-col overflow-hidden lg:max-h-[max(22rem,calc(100vh-25rem))]`}
                  data-testid="explanation-panel"
                >
                  <div className={paneHeadCls}>
                    <span className="font-semibold text-slate-900 dark:text-white">Explanation</span>
                    <ReportQuestionButton
                      key={currentQuestion.id}
                      questionId={currentQuestion.id}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                    />
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${isCorrect ? "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300" : "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300"}`}
                    >
                      {isCorrect ? "Correct" : isAnswered ? "Review" : "Not answered"}
                    </span>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    {isAnswered && (
                      <div
                        className={`mb-4 flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold ${isCorrect ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300" : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"}`}
                      >
                        {isCorrect ? <CheckCircle className="h-4 w-4" /> : <Flag className="h-4 w-4" />}
                        {isCorrect ? "Correct" : "Incorrect"}
                        {!isCorrect && correctLetter && (
                          <span className="font-normal text-slate-700 dark:text-slate-300">
                            · correct answer is {correctLetter}. {currentQuestion.correctAnswer}
                          </span>
                        )}
                      </div>
                    )}
                    {hasExplanation(currentQuestion.explanationContent) ? (
                      <div className="text-sm text-slate-700 dark:text-slate-300">
                        <RichContentRenderer
                          content={currentQuestion.explanationContent!.blocks}
                          perAnswerExplanations={currentQuestion.explanationContent!.perAnswer}
                          options={currentQuestion.options.map((text, idx) => ({
                            label: String.fromCharCode(65 + idx),
                            text,
                            correct: text === currentQuestion.correctAnswer,
                          }))}
                          selectedAnswer={
                            selectedAnswer !== undefined && currentQuestion.options.includes(selectedAnswer)
                              ? String.fromCharCode(65 + currentQuestion.options.indexOf(selectedAnswer))
                              : null
                          }
                        />
                      </div>
                    ) : currentQuestion.explanation ? (
                      <p className="text-sm text-slate-700 dark:text-slate-300">{currentQuestion.explanation}</p>
                    ) : (
                      <p className="text-sm italic text-slate-500 dark:text-slate-400">
                        No explanation is available for this question yet.
                      </p>
                    )}
                  </div>
                </section>
              ) : (
                <section
                  className={`${cardCls} hidden min-h-[18rem] flex-col overflow-hidden lg:flex`}
                  data-testid="explanation-placeholder"
                >
                  <div className={paneHeadCls}>
                    <span className="font-semibold text-slate-900 dark:text-white">Explanation</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-400">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div aria-hidden="true" className="space-y-2.5">
                      <div className="h-3 w-2/5 rounded bg-slate-100 dark:bg-white/10" />
                      <div className="h-2.5 w-full rounded bg-slate-100 dark:bg-white/10" />
                      <div className="h-2.5 w-11/12 rounded bg-slate-100 dark:bg-white/10" />
                      <div className="h-2.5 w-4/5 rounded bg-slate-100 dark:bg-white/10" />
                    </div>
                    <div className="m-auto py-8 text-center">
                      <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-primary-50 text-primary-700 dark:bg-[rgba(var(--color-primary-500-rgb),0.15)] dark:text-primary-300">
                        <Lock className="h-5 w-5" />
                      </div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {test.isTimed
                          ? isAnswered
                            ? "Use Show Explanation to review this answer"
                            : "Answer to unlock the explanation"
                          : "Choose an answer to see the explanation"}
                      </p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Every option is explained, not just the right one.
                      </p>
                    </div>
                  </div>
                </section>
              )}
            </div>
          </ProtectedMcqContent>
        ) : null}

        {/* Action bar */}
        {questions.length > 0 && (
          <div className={`${cardCls} sticky bottom-2 z-20 flex items-center justify-between gap-3 px-3 py-2.5 max-lg:shadow-lg max-lg:dark:bg-zinc-900 lg:static`}>
            <Button
              variant="outline"
              onClick={handlePrevious}
              disabled={currentQuestionIndex === 0}
              data-testid="button-previous"
            >
              <ChevronLeft className="mr-1.5 h-4 w-4" />
              Previous
            </Button>
            <span className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
              {markedQuestions.size > 0 ? `${markedQuestions.size} marked for review` : "Use the numbers above to jump between questions"}
            </span>
            {isLastQuestion && isEnded ? (
              <Button
                onClick={() => router.push(`/test-results/${id}`)}
                className="bg-primary-600 text-white shadow-sm hover:bg-primary-700"
                data-testid="button-see-results"
              >
                See results
              </Button>
            ) : isLastQuestion ? (
              <Button
                onClick={() => (unansweredCount > 0 ? setShowSubmitDialog(true) : void handleSubmitTest())}
                disabled={isSubmitting}
                className="bg-primary-600 text-white shadow-sm hover:bg-primary-700"
                data-testid="button-submit-test"
              >
                {isSubmitting ? "Submitting…" : "Submit Test"}
              </Button>
            ) : (
              <Button
                onClick={handleNext}
                className="bg-primary-600 text-white shadow-sm hover:bg-primary-700"
                data-testid="button-next"
              >
                {isAnswered ? "Next question" : "Next"}
                <ChevronRight className="ml-1.5 h-4 w-4" />
              </Button>
            )}
          </div>
        )}

        <AlertDialog open={showSubmitDialog} onOpenChange={setShowSubmitDialog}>
          <AlertDialogContent className="border-border bg-card dark:border-gray-700 dark:bg-gray-800">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-foreground dark:text-white">Submit this test?</AlertDialogTitle>
              <AlertDialogDescription className="text-muted-foreground dark:text-gray-300">
                {unansweredCount === 1 ? "1 question has no answer" : `${unansweredCount} questions have no answer`}.
                Skipped questions count as wrong, and you can&apos;t change your answers after submitting.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600">
                Keep working
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={() => void handleSubmitTest()}
                className="bg-primary-600 text-white hover:bg-primary-700"
                data-testid="button-confirm-submit"
              >
                Submit test
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

