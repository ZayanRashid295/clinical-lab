"use client";

import React, { useState, useCallback, useEffect } from "react";
import { TestModeSelector } from "./TestModeSelector";
import { QuestionPoolSelector } from "./QuestionPoolSelector";
import { MarkedToggle } from "./MarkedToggle";
import { SystemSelector } from "./SystemSelector";
import { TopicSelector } from "./TopicSelector";
import { QuickGuideModal } from "./QuickGuideModal";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { AlertCircle, CheckCircle2, Hash, HelpCircle, ChevronRight } from "lucide-react";
import { QuestionsService } from "@/app/services/questions/questions.service";
import {
  QuestionPapersService,
  type QuestionPoolStats,
} from "@/app/services/assessments/question-papers.service";
import {
  EMPTY_SELECTION,
  setSystems,
  type CurriculumSystem,
  type TestSelection,
} from "./test-selection";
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
import {
  STUDY_FEATURE_KEYS,
  useStudyFeatureGate,
} from "@/hooks/useSubscriptionUpgradeModal";

type QuestionPool = "unused" | "incorrect" | "omitted" | "correct";

const POOL_LABELS: Record<QuestionPool, string> = {
  unused: "Unused",
  incorrect: "Incorrect",
  omitted: "Omitted",
  correct: "Correct",
};

interface ValidationErrors {
  systems?: string;
  questionCount?: string;
}

export default function StudyCreateTestPage() {
  const [isTutor, setIsTutor] = useState(true);
  const [isTimed, setIsTimed] = useState(false);
  const [selectedPool, setSelectedPool] = useState<QuestionPool>("unused");
  const [isMarked, setIsMarked] = useState(false);
  /** Curriculum: System → Topic → Subtopic */
  const [selection, setSelection] = useState<TestSelection>(EMPTY_SELECTION);
  const {
    systemIds: selectedSystemIds,
    topicIds: selectedTopicIds,
    subtopicIds: selectedSubtopicIds,
  } = selection;
  const [systems, setSystemList] = useState<CurriculumSystem[]>([]);
  const [systemsError, setSystemsError] = useState<string | null>(null);
  const [questionCount, setQuestionCount] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<ValidationErrors>({});
  const [touchedFields, setTouchedFields] = useState<Set<string>>(new Set());
  /** Counts per pool for the current selection; null until they are known. */
  const [poolStats, setPoolStats] = useState<QuestionPoolStats | null>(null);
  const availableQuestionsCount =
    selectedSystemIds.length > 0 && poolStats ? poolStats[selectedPool] : null;
  const [loadingCount, setLoadingCount] = useState(false);
  const [showInsufficientQuestionsDialog, setShowInsufficientQuestionsDialog] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [showQuickGuide, setShowQuickGuide] = useState(false);
  const {
    ensureAccess,
    UpgradeModal: SubscriptionUpgradeModal,
  } = useStudyFeatureGate(STUDY_FEATURE_KEYS.createTest, "Create Test");

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        setRefreshTrigger((prev) => prev + 1);
      }
    };
    const handleFocus = () => setRefreshTrigger((prev) => prev + 1);

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  const handleSystemsChange = (changed: CurriculumSystem[], selected: boolean) => {
    const next = setSystems(selection, changed, selected);
    setSelection(next);
    if (next.systemIds.length > 0) {
      setValidationErrors((e) => {
        const copy = { ...e };
        delete copy.systems;
        return copy;
      });
    }
  };

  useEffect(() => {
    let cancelled = false;
    new QuestionsService()
      .getTestCreationData({ pool: selectedPool, marked: isMarked ? true : undefined })
      .then((data) => {
        if (cancelled) return;
        setSystemList(data.systems);
        setSystemsError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Failed to fetch test creation data:", err);
        setSystemsError("Failed to load systems and topics. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPool, isMarked, refreshTrigger]);

  const fetchPoolStats = useCallback(
    () =>
      new QuestionPapersService().getUserQuestionPoolStats({
        ...selection,
        marked: isMarked ? true : undefined,
      }),
    [selection, isMarked]
  );

  useEffect(() => {
    // Only the answer for the latest selection may be shown.
    let cancelled = false;
    setLoadingCount(true);
    const timeoutId = setTimeout(async () => {
      try {
        const stats = await fetchPoolStats();
        if (!cancelled) setPoolStats(stats);
      } catch (err) {
        console.error("Failed to fetch question counts:", err);
        if (!cancelled) setPoolStats(null);
      } finally {
        if (!cancelled) setLoadingCount(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [fetchPoolStats, refreshTrigger]);

  const validateQuestionCount = useCallback((value: string): string | undefined => {
    if (!value || value.trim() === "") {
      return "Number of questions is required.";
    }
    const num = parseInt(value, 10);
    if (isNaN(num)) return "Please enter a valid number.";
    if (num <= 0) return "Number of questions must be greater than 0.";
    if (num > 40) return "Maximum 40 questions allowed per test.";
    return undefined;
  }, []);

  const handleQuestionCountBlur = () => {
    setTouchedFields((prev) => new Set(prev).add("questionCount"));
    const countError = validateQuestionCount(questionCount);
    setValidationErrors((prev) => {
      const next = { ...prev };
      if (countError) next.questionCount = countError;
      else delete next.questionCount;
      return next;
    });
  };

  const validateForm = (): boolean => {
    const errors: ValidationErrors = {};
    let isValid = true;

    if (selectedSystemIds.length === 0) {
      errors.systems = "Select at least one system (e.g. Cardiovascular, Hematology).";
      isValid = false;
    }

    const questionCountError = validateQuestionCount(questionCount);
    if (questionCountError) {
      errors.questionCount = questionCountError;
      isValid = false;
    }

    setValidationErrors(errors);
    return isValid;
  };

  const handleGenerateTest = async () => {
    if (!ensureAccess({ requireSubscription: true })) return;

    setError(null);
    setSuccess(null);
    setTouchedFields(new Set(["systems", "questionCount"]));

    if (!validateForm()) {
      const firstErrorField = document.querySelector('[data-validation-error="true"]');
      firstErrorField?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const questionCountNum = parseInt(questionCount, 10);

    // Check against a fresh count: the one on screen may still be for an earlier selection.
    try {
      setIsLoading(true);
      const stats = await fetchPoolStats();
      setPoolStats(stats);
      if (questionCountNum > stats[selectedPool]) {
        setShowInsufficientQuestionsDialog(true);
        setIsLoading(false);
        return;
      }
    } catch (err) {
      console.error("Failed to check question counts:", err);
    }
    setIsLoading(false);

    const params = new URLSearchParams();
    params.set("systemIds", selectedSystemIds.join(","));
    if (selectedTopicIds.length > 0) {
      params.set("topicIds", selectedTopicIds.join(","));
    }
    if (selectedSubtopicIds.length > 0) {
      params.set("subtopicIds", selectedSubtopicIds.join(","));
    }
    params.set("pool", selectedPool);
    if (isMarked) params.set("marked", "true");
    params.set("limit", questionCountNum.toString());
    const mode = isTutor ? "tutor" : isTimed ? "timed" : "tutor";
    params.set("mode", mode);
    if (isTimed) params.set("timed", "true");
    if (isTutor) params.set("tutor", "true");
    params.set("from", "create-test");

    window.location.href = `/question-generator/student?${params.toString()}`;
  };

  const isFormValid =
    selectedSystemIds.length > 0 &&
    questionCount &&
    parseInt(questionCount, 10) > 0 &&
    parseInt(questionCount, 10) <= 40;

  const otherPools = (Object.keys(POOL_LABELS) as QuestionPool[]).filter(
    (pool) => pool !== selectedPool && (poolStats?.[pool] ?? 0) > 0
  );

  const filterSummaryParts: string[] = [];
  if (selectedSystemIds.length > 0) {
    filterSummaryParts.push(
      `${selectedSystemIds.length} system${selectedSystemIds.length === 1 ? "" : "s"}`
    );
  }
  if (selectedTopicIds.length > 0) {
    filterSummaryParts.push(
      `${selectedTopicIds.length} topic${selectedTopicIds.length === 1 ? "" : "s"}`
    );
  }
  if (selectedSubtopicIds.length > 0) {
    filterSummaryParts.push(
      `${selectedSubtopicIds.length} subtopic${selectedSubtopicIds.length === 1 ? "" : "s"}`
    );
  }

  return (
    <div
      className="flex h-screen min-h-0 w-full overflow-hidden bg-[color:var(--app-bg)] text-[color:var(--app-text)]"
      data-testid="page-create-test"
    >
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 flex-wrap items-start justify-between gap-3 px-4 pb-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Create Test</h1>
            <p className="mt-1 text-sm text-[color:var(--app-muted)]">
              Choose a mode and question pool, pick systems and topics, then set how many questions.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-[color:var(--app-muted)] hover:text-[color:var(--app-text)]"
            onClick={() => setShowQuickGuide(true)}
          >
            <HelpCircle className="h-3.5 w-3.5 mr-1.5" />
            Quick guide
          </Button>
        </header>

        <main className="flex-1 overflow-auto scrollbar-thin">
          <div className="px-4 pb-6 sm:px-6 lg:px-8">
            {error && (
              <div className="bg-destructive/5 dark:bg-destructive/10 border border-destructive/20 dark:border-destructive/30 text-destructive px-4 py-3 rounded-lg flex items-start gap-3 mb-4">
                <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                <div className="text-sm">
                  <strong className="font-medium">Error:</strong> {error}
                </div>
              </div>
            )}
            {success && (
              <div className="bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-4 py-3 rounded-lg flex items-start gap-3 mb-4">
                <CheckCircle2 className="h-5 w-5 flex-shrink-0 mt-0.5" />
                <div className="text-sm">
                  <strong className="font-medium">Success:</strong> {success}
                </div>
              </div>
            )}

            <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <TestModeSelector
                isTutor={isTutor}
                isTimed={isTimed}
                onTutorChange={setIsTutor}
                onTimedChange={setIsTimed}
              />
              <QuestionPoolSelector
                selectedPool={selectedPool}
                onPoolChange={(pool) => setSelectedPool(pool as QuestionPool)}
                stats={poolStats}
              />
              <MarkedToggle
                isMarked={isMarked}
                onMarkedChange={setIsMarked}
                selectedPool={selectedPool}
                refreshTrigger={refreshTrigger}
              />
            </div>

            <div className="mb-4 overflow-hidden rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)]">
              <div className="grid min-h-[500px] grid-cols-[280px_1fr] divide-x divide-[color:var(--app-border)]">
                <div
                  data-validation-error={!!validationErrors.systems}
                  className="flex flex-col"
                >
                  <SystemSelector
                    systems={systems}
                    error={systemsError}
                    selectedSystems={selectedSystemIds}
                    onSystemsChange={handleSystemsChange}
                  />
                  {validationErrors.systems && (
                    <div className="px-4 py-2 bg-destructive/5 border-t border-destructive/20">
                      <p className="text-sm text-destructive flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4" />
                        {validationErrors.systems}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-col">
                  <TopicSelector
                    systems={systems}
                    error={systemsError}
                    selection={selection}
                    onSelectionChange={setSelection}
                  />
                </div>
              </div>
            </div>

            <div className="mb-4 overflow-hidden rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)]">
              <div className="border-b border-[color:var(--app-border)] px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[rgba(var(--color-primary-500-rgb),0.14)] text-[11px] font-semibold text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]">4</span>
                  <h3 className="text-sm font-semibold text-[color:var(--app-text)]">Number of questions</h3>
                  <span className="ml-auto text-xs text-muted-foreground">max 40</span>
                </div>
              </div>
              <div className="p-4">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Hash className="h-4 w-4 text-muted-foreground" />
                    <Input
                      id="question-count"
                      type="number"
                      min={1}
                      max={40}
                      value={questionCount}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "" || /^\d+$/.test(val)) {
                          const num = parseInt(val, 10) || 0;
                          setQuestionCount(
                            Math.min(40, Math.max(0, num)).toString() || ""
                          );
                        }
                      }}
                      onBlur={handleQuestionCountBlur}
                      className={`h-9 w-20 border-[color:var(--app-border)] bg-[color:var(--app-bg)] text-center ${
                        validationErrors.questionCount
                          ? "border-destructive focus-visible:ring-destructive"
                          : ""
                      }`}
                      data-testid="input-question-count"
                      data-validation-error={!!validationErrors.questionCount}
                      disabled={isLoading}
                    />
                  </div>
                  <div className="flex-1">
                    <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--app-elevated)] dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-primary-600 transition-all duration-300 dark:bg-primary-500"
                        style={{
                          width: `${((parseInt(questionCount) || 0) / 40) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {parseInt(questionCount) || 0} in test
                  </span>
                </div>
                {validationErrors.questionCount && (
                  <p className="text-sm text-destructive mt-2 flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4" />
                    {validationErrors.questionCount}
                  </p>
                )}
              </div>
            </div>
          </div>
        </main>

        <footer className="flex h-16 shrink-0 items-center justify-between gap-3 border-t border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {filterSummaryParts.length > 0 ? (
              <span className="text-sm text-muted-foreground dark:text-slate-400">
                Filter:{" "}
                <span className="font-medium text-[color:var(--app-text)] dark:text-slate-100">
                  {filterSummaryParts.join(" · ")}
                </span>
              </span>
            ) : (
              <span className="text-sm text-muted-foreground">No systems selected</span>
            )}
            {selectedSystemIds.length > 0 && (
              <>
                <div className="hidden sm:block h-5 w-px bg-border dark:bg-white/10" />
                <span className="text-sm text-muted-foreground dark:text-slate-400">
                  Matching pool:{" "}
                  <span className="font-medium text-[color:var(--app-text)] dark:text-slate-100">
                    {loadingCount
                      ? "…"
                      : availableQuestionsCount === null
                        ? "—"
                        : availableQuestionsCount.toLocaleString()}
                  </span>{" "}
                  questions
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              className="h-9 bg-transparent"
              onClick={() => {
                setSelection(EMPTY_SELECTION);
                setQuestionCount("");
                setSelectedPool("unused");
                setIsMarked(false);
              }}
            >
              Reset
            </Button>
            <Button
              size="sm"
              className="h-9 px-6"
              onClick={handleGenerateTest}
              data-testid="button-generate-test"
              disabled={isLoading || !isFormValid}
            >
              {isLoading ? "Generating…" : (
                <>
                  Generate test
                  <ChevronRight className="h-4 w-4 ml-1" />
                </>
              )}
            </Button>
          </div>
        </footer>
      </div>

      <AlertDialog
        open={showInsufficientQuestionsDialog}
        onOpenChange={setShowInsufficientQuestionsDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-destructive" />
              Not Enough Questions Available
            </AlertDialogTitle>
            <AlertDialogDescription className="pt-2">
              <span className="mb-2 block">
                You requested <strong>{questionCount}</strong> questions, but only{" "}
                <strong>{availableQuestionsCount}</strong>{" "}
                {availableQuestionsCount === 1 ? "matches" : "match"} your current filters.
              </span>
              {otherPools.length > 0 && (
                <span className="mb-2 block">
                  Your selection also has{" "}
                  {otherPools.map((pool) => `${poolStats![pool]} ${POOL_LABELS[pool]}`).join(", ")}.
                  Switch the question pool to use {selectedPool === "unused" ? "questions you have already been given" : "them"}.
                </span>
              )}
              <span className="block text-sm text-muted-foreground">
                You can also add more systems or topics, or lower the question count.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
            <AlertDialogAction onClick={() => setShowInsufficientQuestionsDialog(false)}>
              Understood
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <QuickGuideModal open={showQuickGuide} onOpenChange={setShowQuickGuide} />
      {SubscriptionUpgradeModal}
    </div>
  );
}
