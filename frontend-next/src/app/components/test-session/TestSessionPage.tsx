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
import { ChevronRight, Clock, ShieldAlert } from "lucide-react";
import Link from "next/link";
import {
  ApiHttpError,
  getApiErrorMessage,
  isSubscriptionUpgradeRequiredError,
  subscriptionGateFromApiError,
} from "@/app/services/base/api-http-error";
import { withRetry } from "@/app/services/base/with-retry";
import { Skeleton } from "@/shared/ui/skeleton";
import { QuestionPapersService } from "@/app/services/assessments/question-papers.service";
import { QuestionPaperQuestionsService } from "@/app/services/assessments/question-paper-questions.service";
import { QuestionsService } from "@/app/services/questions/questions.service";
import { authService } from "@/shared/services/auth.service";
import { PRIMARY_BUTTON, TestQuestionView } from "./TestQuestionView";
import { toTestQuestion, type TestQuestion } from "./test-question";

interface Test {
  id: string;
  name: string;
  mode: "tutor" | "timed";
  isTimed: boolean;
  systems: string[];
  questionCount: number;
  duration?: number;
  questions: string[];
  markedQuestions: string[];
  status?: string;
  createdAt: string;
}

export default function TestSessionPage() {
  const router = useRouter();
  const { id } = router.query;
  const [test, setTest] = useState<Test | null>(null);
  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [qpqIds, setQpqIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  /** Requests being repeated because the server didn't answer. */
  const [retrying, setRetrying] = useState(0);
  /** Raised by "Try again" to load the test once more. */
  const [attempt, setAttempt] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  /** Chosen option of each question, by position in the test. */
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  /** Options chosen but not submitted yet. */
  const [picks, setPicks] = useState<Record<number, number>>({});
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
        setError(null);
        
        // Fetch question paper using the service
        // Asked for together, so the page doesn't wait for one after the other.
        const listRequest = load(() => questionPaperQuestionsService.getQuestionPaperQuestions({
          questionPaperId: id,
          // Tests hold at most 40 questions; the default page is only 10.
          limit: 100,
        }));
        const questionsRequest = load(() => questionsService.getQuestionsOfPaper(id));
        // Their errors are reported where they are awaited; without this they would also be "unhandled".
        listRequest.catch(() => undefined);
        questionsRequest.catch(() => undefined);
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
          systems: [],
          questionCount: questionPaperQuestions.length,
          duration: questionPaper.timeLimit,
          questions: [],
          markedQuestions: [],
          status: "in-progress",
          createdAt: questionPaper.createdAt,
        };

        // Extract questions and restore answers/marked status
        if (questionPaperQuestions.length > 0) {
          const questionIds: string[] = [];
          const orderedQpqIds: string[] = [];
          const markedQuestions: string[] = [];

          // Sort by order to maintain question sequence
          const sortedQuestions = [...questionPaperQuestions].sort((a, b) => (a.order || 0) - (b.order || 0));

          sortedQuestions.forEach((qpq: any) => {
            questionIds.push(qpq.questionId);
            orderedQpqIds.push(qpq.id);
            questionTimer.restore(qpq.id, qpq.timeSpent);
            if (qpq.markedForReview) {
              markedQuestions.push(qpq.questionId);
            }
          });

          testData.questions = questionIds;
          testData.markedQuestions = markedQuestions;
          setQpqIds(orderedQpqIds);

          const loadedById = new Map((await questionsRequest).map((question) => [question.id, question]));
          const fetchedQuestions = questionIds.map((questionId) => {
            const question = loadedById.get(questionId);
            if (!question) throw new Error("We couldn’t load one or more questions.");
            return toTestQuestion(question);
          });
          setQuestions(fetchedQuestions);

          // Deep link from the results page: /test-session/<id>?question=<questionId>
          const wanted = typeof router.query.question === "string" ? router.query.question : null;
          if (wanted) {
            const wantedIdx = fetchedQuestions.findIndex((fq) => fq.id === wanted);
            if (wantedIdx >= 0) setCurrentQuestionIndex(wantedIdx);
          }

          // Restore answers and marked questions by index
          const restoredAnswers: Record<number, number> = {};
          const restoredMarked = new Set<number>();

          sortedQuestions.forEach((qpq: any, index: number) => {
            const chosen = savedAnswerIndex(
              qpq.userAnswer,
              fetchedQuestions[index].options.map((o) => ({ text: o.text, isCorrect: o.correct })),
              qpq.isCorrect
            );
            if (chosen >= 0) {
              restoredAnswers[index] = chosen;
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

  /** Tutor mode: an answer opens the explanation, so it is submitted with a button. */
  const submitsAnswers = !test?.isTimed;

  const saveAnswer = (option: number) => {
    if (isEnded) return;
    setSelectedAnswers((prev) => ({ ...prev, [currentQuestionIndex]: option }));
    const { options } = questions[currentQuestionIndex];
    const qpqId = qpqIds[currentQuestionIndex];
    if (!qpqId) return;
    questionPaperQuestionsService
      .updateQuestionPaperQuestion(qpqId, {
        userAnswer: answerToSave(options[option].text, options.map((o) => o.text)),
        isCorrect: options[option].correct,
        timeSpent: questionTimer.seconds(qpqId),
      })
      .catch((err) => {
        console.error("Failed to persist answer:", err);
      });
  };

  /** Choosing only selects the option; the answer counts once it is submitted. */
  const handlePick = (option: number) => {
    if (submitsAnswers) setPicks((prev) => ({ ...prev, [currentQuestionIndex]: option }));
    else saveAnswer(option);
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
          userAnswer: answerToSave(questions[idx].options[userAnswer].text, questions[idx].options.map((o) => o.text)),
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
            Loading your test…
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
            If you believe this is a mistake (for example, you recently upgraded), try refreshing after a minute or contact support with the message above.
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

  if (questions.length === 0) {
    return (
      <div className="px-4 py-12 text-center text-slate-600 dark:text-slate-400">This test has no questions.</div>
    );
  }

  const isAnswered = selectedAnswers[currentQuestionIndex] !== undefined;
  // Tutor mode: an answered question always shows its explanation (also after
  // navigating back or reloading). Timed mode keeps the manual toggle.
  const explanationVisible = isEnded || (submitsAnswers ? isAnswered : showExplanation);
  const unansweredCount = questions.filter((_, i) => selectedAnswers[i] === undefined).length;
  const isLastQuestion = currentQuestionIndex === questions.length - 1;

  const nextAction = !isLastQuestion ? (
    <Button
      onClick={() => handleGoTo(currentQuestionIndex + 1)}
      className={PRIMARY_BUTTON}
      data-testid="button-next"
    >
      {isAnswered ? "Next question" : "Next"}
      <ChevronRight className="ml-1.5 h-4 w-4" />
    </Button>
  ) : isEnded ? (
    <Button
      onClick={() => router.push(`/test-results/${id}`)}
      className={PRIMARY_BUTTON}
      data-testid="button-see-results"
    >
      See results
    </Button>
  ) : (
    <Button
      onClick={() => (unansweredCount > 0 ? setShowSubmitDialog(true) : void handleSubmitTest())}
      disabled={isSubmitting}
      className={PRIMARY_BUTTON}
      data-testid="button-submit-test"
    >
      {isSubmitting ? "Submitting…" : "Submit Test"}
    </Button>
  );

  return (
    <>
      <TestQuestionView
        modeLabel={test.isTimed ? "Timed mode" : "Tutor mode"}
        title={test.name}
        clock={
          test.isTimed && test.duration ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300">
              <Clock className="h-3.5 w-3.5" />
              {test.duration} min
            </span>
          ) : null
        }
        notice={
          error ? (
            <div
              className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
              data-testid="test-session-error"
            >
              <span>{error}</span>
              <Button variant="ghost" size="sm" onClick={() => setError(null)} data-testid="button-dismiss-error">
                Dismiss
              </Button>
            </div>
          ) : null
        }
        questions={questions}
        index={currentQuestionIndex}
        answers={questions.map((_, i) => selectedAnswers[i])}
        picked={picks[currentQuestionIndex]}
        marked={markedQuestions}
        showResults={isEnded || !test.isTimed}
        explanationOpen={explanationVisible}
        locked={isEnded || (submitsAnswers && isAnswered)}
        lockedMessage={
          submitsAnswers
            ? "Choose an answer and press Submit to see the explanation"
            : isAnswered
              ? "Use Show Explanation to review this answer"
              : "Answer to unlock the explanation"
        }
        onPick={handlePick}
        onSubmitAnswer={submitsAnswers ? () => saveAnswer(picks[currentQuestionIndex]) : undefined}
        onToggleMark={handleToggleMark}
        onGoTo={handleGoTo}
        questionAction={
          test.isTimed && isAnswered && !isEnded ? (
            <Button
              variant="outline"
              onClick={() => setShowExplanation(!showExplanation)}
              data-testid="button-toggle-explanation"
            >
              {showExplanation ? "Hide" : "Show"} Explanation
            </Button>
          ) : null
        }
        nextAction={nextAction}
      />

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
    </>
  );
}
