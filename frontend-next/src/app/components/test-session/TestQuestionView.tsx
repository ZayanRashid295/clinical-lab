"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Bookmark, CheckCircle, ChevronLeft, Flag, Lock } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { ProtectedMcqContent } from "@/app/components/question-generator/ProtectedMcqContent";
import RichContentRenderer from "@/app/components/question-generator/rich-content-renderer";
import { ReportQuestionButton } from "@/app/components/Launch/ReportQuestionButton";
import { hasExplanation } from "./explanation-content";
import type { TestQuestion } from "./test-question";

const CARD =
  "rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-md";
const PANE_HEAD =
  "flex flex-shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3 text-sm dark:border-white/10";
export const PRIMARY_BUTTON = "bg-primary-600 text-white shadow-sm hover:bg-primary-700";

const letterOf = (index: number) => String.fromCharCode(65 + index);

interface TestQuestionViewProps {
  modeLabel: string;
  title: string;
  /** Time limit or countdown. */
  clock?: ReactNode;
  /** Button at the end of the top bar. */
  headerAction?: ReactNode;
  notice?: ReactNode;
  questions: TestQuestion[];
  index: number;
  /** Chosen option of each question that has an answer. */
  answers: Array<number | undefined>;
  /** Option chosen in the current question but not submitted yet. */
  picked?: number;
  marked: Set<number>;
  /** The numbers at the top show which answers are right. */
  showResults: boolean;
  /** The explanation of the current question is open. */
  explanationOpen: boolean;
  /** Options can't be chosen any more. */
  locked: boolean;
  /** Shown in the explanation's place while it is closed. */
  lockedMessage: string;
  onPick: (option: number) => void;
  /** Missing when choosing an option already saves it. */
  onSubmitAnswer?: () => void;
  onToggleMark: () => void;
  onGoTo: (index: number) => void;
  /** Extra button under the options. */
  questionAction?: ReactNode;
  /** Button at the end of the bottom bar. */
  nextAction: ReactNode;
}

/** One question of a test beside its explanation, with the numbers of all questions above. */
export function TestQuestionView({
  modeLabel,
  title,
  clock,
  headerAction,
  notice,
  questions,
  index,
  answers,
  picked,
  marked,
  showResults,
  explanationOpen,
  locked,
  lockedMessage,
  onPick,
  onSubmitAnswer,
  onToggleMark,
  onGoTo,
  questionAction,
  nextAction,
}: TestQuestionViewProps) {
  const explanationRef = useRef<HTMLElement>(null);
  const numbersRef = useRef<HTMLElement>(null);
  const question = questions[index];
  const answer = answers[index];
  const isAnswered = answer !== undefined;
  const chosen = answer ?? picked;
  const correctIndex = question.options.findIndex((o) => o.correct);
  const isCorrect = isAnswered && answer === correctIndex;
  const isMarked = marked.has(index);
  const answeredCount = questions.filter((_, i) => answers[i] !== undefined).length;
  const progress = Math.round((answeredCount / questions.length) * 100);
  const markLabel = isMarked ? "Unmark question" : "Mark question";
  const resultTone = isCorrect
    ? "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300"
    : "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300";

  // Keep the current number in sight when a long test has more numbers than fit.
  useEffect(() => {
    const list = numbersRef.current;
    const current = list?.children[index] as HTMLElement | undefined;
    if (!list || !current) return;
    const top = current.offsetTop - list.offsetTop;
    if (top < list.scrollTop || top + current.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - 4;
    }
  }, [index]);

  // On phones the explanation sits below the options: bring it into view once it opens.
  const wasOpen = useRef({ index, open: explanationOpen });
  useEffect(() => {
    const justOpened = explanationOpen && !wasOpen.current.open && wasOpen.current.index === index;
    wasOpen.current = { index, open: explanationOpen };
    if (justOpened && window.matchMedia("(max-width: 1023px)").matches) {
      explanationRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [index, explanationOpen]);

  return (
    <div className="w-full px-1.5 py-1.5 lg:flex lg:min-h-[36rem] lg:flex-1 lg:flex-col lg:p-0">
      <div className="space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2.5 lg:space-y-0" data-testid="page-test-session">
        {notice}

        <header className={`${CARD} flex-shrink-0 px-5 py-3`}>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                {modeLabel}
              </p>
              <h1 className="mt-0.5 truncate text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                {title}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {clock}
              <span className="text-sm text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white">{answeredCount}</span> /{" "}
                {questions.length} answered
              </span>
              {headerAction}
            </div>
          </div>
          <nav
            ref={numbersRef}
            className="-mx-1 mt-2 flex flex-wrap gap-1.5 p-1 lg:max-h-[5.25rem] lg:overflow-y-auto"
            aria-label="Questions in this test">
            {questions.map((q, i) => {
              const answered = answers[i] !== undefined;
              const right = answered && Boolean(q.options[answers[i]!]?.correct);
              let tone =
                "border-slate-200 text-slate-500 hover:border-primary-300 hover:text-slate-900 dark:border-white/10 dark:text-slate-400 dark:hover:text-white";
              if (answered && !showResults)
                tone =
                  "border-primary-200 bg-primary-50 text-primary-700 dark:border-[rgba(var(--color-primary-500-rgb),0.3)] dark:bg-[rgba(var(--color-primary-500-rgb),0.15)] dark:text-primary-300";
              if (answered && showResults)
                tone = right
                  ? "border-green-300 bg-green-50 text-green-700 dark:border-green-500/30 dark:bg-green-500/15 dark:text-green-300"
                  : "border-red-300 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300";
              const current =
                i === index
                  ? "ring-2 ring-primary-500 ring-offset-1 ring-offset-white dark:ring-offset-transparent"
                  : "";
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onGoTo(i)}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`Question ${i + 1}${answered ? ", answered" : ""}${marked.has(i) ? ", marked" : ""}`}
                  className={`relative grid h-8 w-8 place-items-center rounded-lg border text-xs font-semibold tabular-nums transition ${tone} ${current}`}
                >
                  {i + 1}
                  {marked.has(i) && (
                    <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-400 dark:border-slate-900" />
                  )}
                </button>
              );
            })}
          </nav>
          <div
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-label="Test progress"
          >
            <div className="h-full rounded-full bg-primary-600 transition-all" style={{ width: `${progress}%` }} />
          </div>
        </header>

        <ProtectedMcqContent mode="strict" className="lg:min-h-0 lg:flex-1">
          <div className="grid gap-4 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-2.5">
            <section className={`${CARD} flex flex-col overflow-hidden`} data-testid={`question-card-${index}`}>
              <div className={PANE_HEAD}>
                <span className="text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-900 dark:text-white">Question {index + 1}</span> of{" "}
                  {questions.length}
                </span>
                <div className="flex items-center gap-1.5">
                  {question.number && (
                    <span
                      className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 dark:bg-white/10 dark:text-slate-300"
                      title="Question Id"
                    >
                      #{question.number}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={onToggleMark}
                    className={`grid h-8 w-8 place-items-center rounded-lg transition hover:bg-slate-100 dark:hover:bg-white/10 ${isMarked ? "text-amber-500" : "text-slate-400"}`}
                    title={markLabel}
                    aria-label={markLabel}
                    data-testid="button-mark"
                  >
                    <Bookmark className={`h-4 w-4 ${isMarked ? "fill-current" : ""}`} />
                  </button>
                </div>
              </div>
              <div key={question.id} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                {question.context && (
                  <p className="text-xs font-medium leading-relaxed text-primary-700 dark:text-primary-300">
                    {question.context}
                  </p>
                )}
                {question.stem.length > 0 ? (
                  <div className="text-[0.95rem] leading-relaxed text-slate-900 dark:text-slate-100 [&_li]:text-[0.95rem] [&_li]:leading-relaxed [&_p]:text-[0.95rem] [&_p]:leading-relaxed">
                    <RichContentRenderer content={question.stem} stemMode />
                  </div>
                ) : (
                  <p className="text-[0.95rem] leading-relaxed text-slate-900 dark:text-slate-100">{question.text}</p>
                )}
                <div className="space-y-2" role="radiogroup" aria-label="Answer options">
                  {question.options.map((option, i) => {
                    const isChosen = chosen === i;
                    let state =
                      "border-slate-200 hover:border-primary-300 hover:bg-[rgba(var(--color-primary-50-rgb),0.5)] dark:border-white/10 dark:hover:border-[rgba(var(--color-primary-500-rgb),0.4)] dark:hover:bg-white/5";
                    let badge = "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300";
                    if (explanationOpen && option.correct) {
                      state = "border-green-500 bg-green-50 dark:border-green-500/60 dark:bg-green-500/10";
                      badge = "bg-green-600 text-white";
                    } else if (explanationOpen && isChosen) {
                      state = "border-red-500 bg-red-50 dark:border-red-500/60 dark:bg-red-500/10";
                      badge = "bg-red-600 text-white";
                    } else if (explanationOpen) {
                      state = "border-slate-200 opacity-60 dark:border-white/10";
                    } else if (isChosen) {
                      state =
                        "border-primary-500 bg-[rgba(var(--color-primary-50-rgb),0.6)] dark:border-[rgba(var(--color-primary-500-rgb),0.6)] dark:bg-[rgba(var(--color-primary-500-rgb),0.1)]";
                      badge = "bg-primary-600 text-white";
                    }
                    return (
                      <button
                        key={i}
                        type="button"
                        role="radio"
                        aria-checked={isChosen}
                        disabled={locked}
                        onClick={() => onPick(i)}
                        className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-sm leading-relaxed text-slate-900 transition disabled:cursor-default dark:text-slate-100 ${state}`}
                        data-testid={`option-${i}`}
                      >
                        <span
                          className={`grid h-6 w-6 flex-none place-items-center rounded-md text-xs font-semibold ${badge}`}
                        >
                          {letterOf(i)}
                        </span>
                        <span className="min-w-0 flex-1 pt-0.5">{option.text}</span>
                        {explanationOpen && option.correct && (
                          <CheckCircle className="mt-0.5 h-5 w-5 flex-none text-green-600" />
                        )}
                        {explanationOpen && isChosen && !option.correct && (
                          <Flag className="mt-0.5 h-5 w-5 flex-none text-red-600" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              {((onSubmitAnswer && !locked) || questionAction) && (
                <div className="flex-shrink-0 space-y-2 border-t border-slate-200/80 px-5 py-3 dark:border-white/10">
                  {onSubmitAnswer && !locked && (
                    <Button
                      onClick={onSubmitAnswer}
                      disabled={picked === undefined}
                      className={`w-full ${PRIMARY_BUTTON}`}
                      data-testid="button-submit-answer"
                    >
                      Submit
                    </Button>
                  )}
                  {questionAction}
                </div>
              )}
            </section>

            {explanationOpen ? (
              <section
                ref={explanationRef}
                className={`${CARD} flex flex-col overflow-hidden`}
                data-testid="explanation-panel"
              >
                <div className={PANE_HEAD}>
                  <span className="font-semibold text-slate-900 dark:text-white">Explanation</span>
                  <ReportQuestionButton
                    key={question.id}
                    questionId={question.id}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                  />
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${resultTone}`}>
                    {isCorrect ? "Correct" : isAnswered ? "Review" : "Not answered"}
                  </span>
                </div>
                <div key={question.id} className="min-h-0 flex-1 overflow-y-auto p-5">
                  {isAnswered && (
                    <div
                      className={`mb-4 flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold ${resultTone}`}
                    >
                      {isCorrect ? <CheckCircle className="h-4 w-4" /> : <Flag className="h-4 w-4" />}
                      {isCorrect ? "Correct" : "Incorrect"}
                      {!isCorrect && correctIndex >= 0 && (
                        <span className="font-normal text-slate-700 dark:text-slate-300">
                          · correct answer is {letterOf(correctIndex)}. {question.options[correctIndex].text}
                        </span>
                      )}
                    </div>
                  )}
                  {hasExplanation(question.explanation) ? (
                    <div className="text-sm text-slate-700 dark:text-slate-300">
                      <RichContentRenderer
                        content={question.explanation.blocks}
                        perAnswerExplanations={question.explanation.perAnswer}
                        options={question.options.map((option, i) => ({ ...option, label: letterOf(i) }))}
                        selectedAnswer={isAnswered ? letterOf(answer) : null}
                      />
                    </div>
                  ) : question.explanationText ? (
                    <p className="text-sm text-slate-700 dark:text-slate-300">{question.explanationText}</p>
                  ) : (
                    <p className="text-sm italic text-slate-500 dark:text-slate-400">
                      No explanation is available for this question yet.
                    </p>
                  )}
                </div>
              </section>
            ) : (
              <section
                className={`${CARD} hidden flex-col overflow-hidden lg:flex`}
                data-testid="explanation-placeholder"
              >
                <div className={PANE_HEAD}>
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
                    <p className="font-semibold text-slate-900 dark:text-white">{lockedMessage}</p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      Every option is explained, not just the right one.
                    </p>
                  </div>
                </div>
              </section>
            )}
          </div>
        </ProtectedMcqContent>

        <div
          className={`${CARD} sticky bottom-2 z-20 flex flex-shrink-0 items-center justify-between gap-3 px-3 py-2 max-lg:shadow-lg max-lg:dark:bg-zinc-900 lg:static`}
        >
          <Button
            variant="outline"
            onClick={() => onGoTo(index - 1)}
            disabled={index === 0}
            data-testid="button-previous"
          >
            <ChevronLeft className="mr-1.5 h-4 w-4" />
            Previous
          </Button>
          <span className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
            {marked.size > 0
              ? `${marked.size} marked for review`
              : "Use the numbers above to jump between questions"}
          </span>
          {nextAction}
        </div>
      </div>
    </div>
  );
}
