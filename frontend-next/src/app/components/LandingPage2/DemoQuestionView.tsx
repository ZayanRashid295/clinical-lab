"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeft, ArrowRight, Bookmark, Check, Lock, RotateCcw, X } from "lucide-react";
import RichContentRenderer from "../question-generator/rich-content-renderer";
import { ProtectedMcqContent } from "../question-generator/ProtectedMcqContent";
import {
  normalizeStemBlocksForDisplay,
  isOptionsAndExplanationsBlock,
  stripOptionsAndExplanationsFromBlock,
  stripOptionsAndExplanationsFromStemString,
} from "../question-generator/stem-blocks-utils";
import { blocksToHTML } from "../question-generator/unified-editor/content-utils";
import type { QuestionCreatorData } from "../question-generator/question-creator/types";

const QUESTION_ID_TAG =
  /(?:\s|\*\*|<\/?(?:strong|b)>)*\((?:\s|\*\*|<\/?(?:strong|b)>)*Question\s*Id\s*:?(?:[\s\d]|\*\*|<\/?(?:strong|b)>)*\)(?:\*\*|<\/(?:strong|b)>)*/gi;

/** Display-only: drop the "(Question Id: 123)" suffix already shown in the pane header. */
function stripQuestionIdTag<T>(value: T): T {
  if (typeof value === "string") return value.replace(QUESTION_ID_TAG, "") as T;
  if (Array.isArray(value)) return value.map(stripQuestionIdTag) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, stripQuestionIdTag(v)]),
    ) as T;
  }
  return value;
}

export type DemoAnswer = { selected: string; correct: boolean; seconds: number };

type Props = {
  trackLabel: string;
  questions: Array<{ id: string; displayQuestionId: string | null; data: QuestionCreatorData }>;
  index: number;
  answers: Record<string, DemoAnswer>;
  onAnswer: (questionId: string, answer: Omit<DemoAnswer, "seconds"> | null) => void;
  onGoTo: (index: number) => void;
  onNext: () => void;
  /** Missing until there is an answer to report on. */
  onShowResults?: () => void;
  onChangeSystems: () => void;
  onBeginPrep: () => void;
};

const DEMO_QV_CSS = `
  .dqv { --dqv-ok: #16a34a; --dqv-ok-bg: color-mix(in srgb, #16a34a 10%, var(--mkt-bg-elevated)); --dqv-ok-bd: color-mix(in srgb, #16a34a 45%, transparent);
         --dqv-bad: #dc2626; --dqv-bad-bg: color-mix(in srgb, #dc2626 9%, var(--mkt-bg-elevated)); --dqv-bad-bd: color-mix(in srgb, #dc2626 45%, transparent);
         --dqv-soft: color-mix(in srgb, var(--mkt-text) 6%, transparent);
         display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; padding: 12px; color: var(--mkt-text); background: var(--mkt-bg); }
  .dqv-card { background: var(--mkt-bg-elevated); border: 1px solid var(--mkt-border); border-radius: 14px; }
  .dqv-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px; flex-wrap: wrap; }
  .dqv-title { margin: 0; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; }
  .dqv-sub { margin: 2px 0 0; font-size: 12.5px; color: var(--mkt-text-muted); }
  .dqv-bar-main { display: flex; align-items: center; gap: 16px; flex: none; }
  .dqv-bar-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  .dqv-chips { display: flex; gap: 6px; min-width: 0; overflow-x: auto; padding: 2px 2px 4px; scrollbar-width: thin; scrollbar-color: var(--mkt-border) transparent; }
  @media (min-width: 768px) { .dqv-bar { flex-wrap: nowrap; } }
  @media (max-width: 767px) { .dqv-bar-main { width: 100%; justify-content: space-between; } .dqv-chips { width: 100%; } }
  .dqv-chip { flex: none; width: 30px; height: 30px; border-radius: 8px; font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums;
              display: grid; place-items: center; border: 1px solid var(--mkt-border); background: transparent; color: var(--mkt-text-muted); cursor: pointer; transition: border-color .15s, background .15s; }
  .dqv-chip:hover { border-color: color-mix(in srgb, var(--mkt-accent) 50%, var(--mkt-border)); }
  .dqv-chip.is-current { border: 2px solid var(--mkt-accent); color: var(--mkt-text); }
  .dqv-chip.is-ok { background: var(--dqv-ok-bg); border-color: var(--dqv-ok-bd); color: var(--dqv-ok); }
  .dqv-chip.is-bad { background: var(--dqv-bad-bg); border-color: var(--dqv-bad-bd); color: var(--dqv-bad); }
  .dqv-chip.is-current.is-ok { border: 2px solid var(--dqv-ok); }
  .dqv-chip.is-current.is-bad { border: 2px solid var(--dqv-bad); }
  .dqv-grid { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  @media (min-width: 1024px) { .dqv-grid { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); } }
  .dqv-pane { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
  .dqv-ph { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 16px; border-bottom: 1px solid var(--mkt-border); font-size: 13px; color: var(--mkt-text-muted); }
  .dqv-ph strong { color: var(--mkt-text); font-weight: 600; }
  .dqv-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; padding: 2px 8px; border-radius: 6px; background: var(--dqv-soft); color: var(--mkt-text-muted); }
  .dqv-icon-btn { display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 7px; border: none; background: transparent; color: var(--mkt-text-muted); cursor: pointer; }
  .dqv-icon-btn:hover { background: var(--dqv-soft); color: var(--mkt-text); }
  .dqv-body { flex: 1; min-height: 0; overflow-y: auto; padding: 16px; }
  .dqv-stem { font-size: 15.5px; line-height: 1.7; font-weight: 400; margin-bottom: 16px; }
  .dqv-stem p, .dqv-stem li, .dqv-stem div { font-size: 15.5px; line-height: 1.7; }
  .dqv-stem strong, .dqv-stem b { font-weight: 600; }
  .dqv-opts { display: flex; flex-direction: column; gap: 8px; }
  .dqv-opt { display: flex; align-items: flex-start; gap: 12px; width: 100%; text-align: left; padding: 11px 12px; border-radius: 11px;
             border: 1px solid var(--mkt-border); background: transparent; color: var(--mkt-text); font: inherit; font-size: 14.5px; line-height: 1.5; cursor: pointer;
             transition: border-color .15s, background .15s, opacity .2s; }
  .dqv-opt:hover:not(:disabled) { border-color: color-mix(in srgb, var(--mkt-accent) 55%, var(--mkt-border)); background: color-mix(in srgb, var(--mkt-accent) 5%, transparent); }
  .dqv-opt:disabled { cursor: default; }
  .dqv-letter { flex: none; width: 26px; height: 26px; border-radius: 7px; display: grid; place-items: center; font-size: 13px; font-weight: 600; background: var(--dqv-soft); color: var(--mkt-text-muted); margin-top: -1px; }
  .dqv-opt-text { flex: 1; min-width: 0; padding-top: 1px; }
  .dqv-opt-mark { flex: none; margin-top: 3px; }
  .dqv-opt.is-picked { border-color: var(--mkt-accent); background: color-mix(in srgb, var(--mkt-accent) 9%, transparent); }
  .dqv-opt.is-picked .dqv-letter { background: var(--mkt-accent); color: #fff; }
  .dqv-submit { width: 100%; justify-content: center; margin-top: 12px; }
  .dqv-opt.is-ok { border: 1.5px solid var(--dqv-ok); background: var(--dqv-ok-bg); }
  .dqv-opt.is-ok .dqv-letter { background: var(--dqv-ok); color: #fff; }
  .dqv-opt.is-bad { border: 1.5px solid var(--dqv-bad); background: var(--dqv-bad-bg); }
  .dqv-opt.is-bad .dqv-letter { background: var(--dqv-bad); color: #fff; }
  .dqv-opt.is-dim { opacity: .5; }
  .dqv-tag { font-size: 11.5px; font-weight: 600; padding: 2px 10px; border-radius: 999px; background: var(--dqv-soft); color: var(--mkt-text-muted); display: inline-flex; align-items: center; gap: 4px; }
  .dqv-tag.is-ok { background: var(--dqv-ok-bg); color: var(--dqv-ok); }
  .dqv-tag.is-bad { background: var(--dqv-bad-bg); color: var(--dqv-bad); }
  .dqv-locked { flex: 1; display: flex; flex-direction: column; padding: 20px; }
  .dqv-sk { height: 9px; border-radius: 5px; background: var(--dqv-soft); margin-bottom: 10px; }
  .dqv-lock { margin: auto; text-align: center; padding: 24px 0; }
  .dqv-lock-icon { width: 44px; height: 44px; margin: 0 auto 12px; border-radius: 12px; display: grid; place-items: center; background: color-mix(in srgb, var(--mkt-accent) 12%, transparent); color: var(--mkt-accent); }
  .dqv-lock h3 { margin: 0; font-size: 15px; font-weight: 600; }
  .dqv-lock p { margin: 4px 0 0; font-size: 13px; color: var(--mkt-text-muted); }
  .dqv-verdict { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 10px; font-size: 14px; font-weight: 600; margin-bottom: 14px; }
  .dqv-verdict.is-ok { background: var(--dqv-ok-bg); color: var(--dqv-ok); }
  .dqv-verdict.is-bad { background: var(--dqv-bad-bg); color: var(--dqv-bad); }
  .dqv-verdict span { font-weight: 400; color: var(--mkt-text); }
  .dqv-meta { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--mkt-border); }
  .dqv-cta { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 16px; padding: 14px 16px; border-radius: 12px;
             background: color-mix(in srgb, var(--mkt-accent) 8%, var(--mkt-bg-elevated)); border: 1px solid color-mix(in srgb, var(--mkt-accent) 25%, var(--mkt-border)); }
  .dqv-cta h4 { margin: 0; font-size: 14px; font-weight: 600; }
  .dqv-cta p { margin: 2px 0 0; font-size: 12.5px; color: var(--mkt-text-muted); }
  .dqv-btn { appearance: none; flex: none; white-space: nowrap; font: inherit; font-size: 14px; font-weight: 600; border-radius: 10px; padding: 8px 14px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
             border: 1px solid var(--mkt-border); background: var(--mkt-bg-elevated); color: var(--mkt-text); transition: background .15s, border-color .15s, opacity .15s; }
  .dqv-btn:hover:not(:disabled) { border-color: color-mix(in srgb, var(--mkt-accent) 45%, var(--mkt-border)); }
  .dqv-btn:disabled { opacity: .4; cursor: not-allowed; }
  .dqv-btn.is-primary { background: var(--mkt-accent); border-color: var(--mkt-accent); color: #fff; }
  .dqv-btn.is-primary:hover { background: var(--mkt-accent-hover); }
  .dqv-btn.is-ghost { border-color: transparent; background: transparent; color: var(--mkt-text-muted); font-weight: 500; }
  .dqv-btn.is-ghost:hover { color: var(--mkt-text); background: var(--dqv-soft); }
  .dqv-actions { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; }
  .dqv-hint { font-size: 12px; color: var(--mkt-text-muted); display: none; }
  .dqv-hint kbd { font-family: ui-monospace, monospace; font-size: 11px; padding: 1px 5px; border-radius: 4px; border: 1px solid var(--mkt-border); }
  @media (min-width: 768px) { .dqv-hint { display: block; } }
  .dqv-exp :is(h1, h2, h3, h4) { line-height: 1.35; }
  @media (min-width: 1024px) and (max-height: 900px) {
    .dqv { gap: 8px; padding: 8px 12px; }
    .dqv-bar { padding: 7px 14px; }
    .dqv-title { font-size: 14px; }
    .dqv-sub { font-size: 12px; margin-top: 1px; }
    .dqv-chip { width: 27px; height: 27px; font-size: 12px; border-radius: 7px; }
    .dqv-grid { gap: 8px; }
    .dqv-ph { padding: 8px 14px; font-size: 12.5px; }
    .dqv-body { padding: 12px 14px; }
    .dqv-stem { margin-bottom: 12px; }
    .dqv-stem p, .dqv-stem li, .dqv-stem div { font-size: 14px; line-height: 1.6; }
    .dqv-opts { gap: 6px; }
    .dqv-opt { padding: 7px 10px; font-size: 13.5px; gap: 10px; border-radius: 9px; }
    .dqv-letter { width: 22px; height: 22px; font-size: 12px; border-radius: 6px; }
    .dqv-opt-mark { width: 16px; height: 16px; margin-top: 2px; }
    .dqv-verdict { padding: 7px 10px; font-size: 13px; margin-bottom: 10px; }
    .dqv-exp :is(p, li, td, th, span, strong, b, em, a, div):not([class*="dqv-"]) { font-size: 13px; }
    .dqv-exp :is(h1, h2, h3, h4) { font-size: 14.5px; }
    .dqv-cta { padding: 10px 14px; margin-top: 12px; }
    .dqv-actions { padding: 6px 10px; }
    .dqv-btn { font-size: 13px; padding: 6px 12px; }
  }
  @media (min-width: 1024px) and (max-height: 720px) {
    .dqv-stem p, .dqv-stem li, .dqv-stem div { font-size: 13px; line-height: 1.55; }
    .dqv-opt { padding: 5px 10px; font-size: 13px; }
    .dqv-exp :is(p, li, td, th, span, strong, b, em, a, div):not([class*="dqv-"]) { font-size: 12.5px; }
    .dqv-exp :is(h1, h2, h3, h4) { font-size: 14px; }
    .dqv-hint { display: none; }
  }
  @media (max-width: 1023px) { .dqv { height: auto; min-height: auto; flex-shrink: 0; } .dqv-grid { flex: none; } .dqv-pane { overflow: visible; } .dqv-body { overflow: visible; } .dqv-locked { min-height: 320px; } }
`;

export function DemoQuestionView({
  trackLabel,
  questions,
  index,
  answers,
  onAnswer,
  onGoTo,
  onNext,
  onShowResults,
  onChangeSystems,
  onBeginPrep,
}: Props) {
  const current = questions[index];
  const data = current.data;
  const answer = answers[current.id] || null;
  const answered = Boolean(answer);
  /** Options chosen but not submitted yet, by question. */
  const [picks, setPicks] = useState<Record<string, string>>({});
  const picked = answered ? undefined : picks[current.id];
  const isLast = index + 1 >= questions.length;
  const explanationRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLElement>(null);

  // Keep the current number in sight when there are more than fit on one line.
  useEffect(() => {
    const row = chipsRef.current;
    const chip = row?.children[index] as HTMLElement | undefined;
    if (!row || !chip) return;
    const offset = chip.getBoundingClientRect().left - row.getBoundingClientRect().left;
    row.scrollLeft += offset - (row.clientWidth - chip.clientWidth) / 2;
  }, [index]);

  const choices = data.choices || [];
  const correctChoice = choices.find((c) => c.correct);
  const options = choices.map((c) => ({ label: c.label, text: c.text, value: c.value, correct: c.correct }));

  const rawStem = Array.isArray(data.stem) ? data.stem : [];
  const stemBlocks = stripQuestionIdTag(
    normalizeStemBlocksForDisplay(rawStem.filter((b: any) => !isOptionsAndExplanationsBlock(b))),
  );
  const fallbackStem = stripQuestionIdTag(
    stripOptionsAndExplanationsFromStemString(blocksToHTML(rawStem)),
  );
  const explanation = data.mainExplanation || [];
  const meta = [data.metadata?.system, data.metadata?.parsedTopicName].filter(
    (v): v is string => typeof v === "string" && v.trim().length > 0,
  );

  const select = (value: string) => {
    if (!answered) setPicks((prev) => ({ ...prev, [current.id]: value }));
  };

  const submit = () => {
    if (!picked) return;
    const choice = choices.find((c) => (c.value || c.label) === picked);
    onAnswer(current.id, { selected: picked, correct: Boolean(choice?.correct) });
    setPicks(({ [current.id]: _submitted, ...rest }) => rest);
  };

  useEffect(() => {
    if (!answered) return;
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      explanationRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [answered]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === "Enter" && (answered || picked)) {
        // Enter on any other button does what that button says.
        if (target?.closest("button, a") && !target.closest(".dqv-opt")) return;
        e.preventDefault();
        if (answered) onNext();
        else submit();
        return;
      }
      const key = e.key.toUpperCase();
      if (key.length !== 1) return;
      const choice = choices.find((c) => String(c.label).toUpperCase() === key);
      if (choice) select(choice.value || choice.label);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="dqv">
      <style>{DEMO_QV_CSS}</style>

      <header className="dqv-card dqv-bar">
        <div className="dqv-bar-main">
          <div>
            <p className="dqv-title">Medicine and allied · free sample</p>
            <p className="dqv-sub">
              {trackLabel} · {questions.length} {questions.length === 1 ? "question" : "questions"}
            </p>
          </div>
          <div className="dqv-bar-actions">
            <button type="button" className="dqv-btn" onClick={onChangeSystems}>
              Change systems
            </button>
            {onShowResults ? (
              <button type="button" className="dqv-btn is-primary" onClick={onShowResults}>
                See results
              </button>
            ) : null}
          </div>
        </div>
        <nav className="dqv-chips" ref={chipsRef} aria-label="Sample questions">
          {questions.map((q, i) => {
            const a = answers[q.id];
            const cls = [
              "dqv-chip",
              i === index ? "is-current" : "",
              a ? (a.correct ? "is-ok" : "is-bad") : "",
            ].join(" ");
            return (
              <button
                key={q.id}
                type="button"
                className={cls}
                aria-current={i === index ? "step" : undefined}
                aria-label={`Question ${i + 1}${a ? (a.correct ? ", correct" : ", incorrect") : ""}`}
                onClick={() => onGoTo(i)}
              >
                {i + 1}
              </button>
            );
          })}
        </nav>
      </header>

      <ProtectedMcqContent enabled mode="strict" className="dqv-grid">
        <section className="dqv-card dqv-pane" aria-label="Question">
          <div className="dqv-ph">
            <span>
              <strong>Question {index + 1}</strong> of {questions.length}
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {current.displayQuestionId ? (
                <span className="dqv-id">#{current.displayQuestionId}</span>
              ) : null}
              {answered ? (
                <button
                  type="button"
                  className="dqv-icon-btn"
                  aria-label="Try this question again"
                  title="Try again"
                  onClick={() => onAnswer(current.id, null)}
                >
                  <RotateCcw size={15} />
                </button>
              ) : null}
              <button
                type="button"
                className="dqv-icon-btn"
                aria-label="Bookmark (sign up to save questions)"
                title="Sign up to bookmark questions"
                onClick={onBeginPrep}
              >
                <Bookmark size={15} />
              </button>
            </span>
          </div>
          <div className="dqv-body" key={current.id}>
            <div className="dqv-stem">
              {stemBlocks.length > 0 ? (
                <RichContentRenderer
                  content={stemBlocks.map((b: any) => stripOptionsAndExplanationsFromBlock(b))}
                  stemMode
                />
              ) : (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{fallbackStem}</ReactMarkdown>
              )}
            </div>
            <div className="dqv-opts" role="radiogroup" aria-label="Answer options">
              {choices.map((c) => {
                const isPicked = (answer?.selected ?? picked) === (c.value || c.label);
                const state = !answered
                  ? isPicked
                    ? "is-picked"
                    : ""
                  : c.correct
                    ? "is-ok"
                    : isPicked
                      ? "is-bad"
                      : "is-dim";
                return (
                  <button
                    key={c.value || c.label}
                    type="button"
                    role="radio"
                    aria-checked={isPicked}
                    className={`dqv-opt ${state}`}
                    disabled={answered}
                    onClick={() => select(c.value || c.label)}
                  >
                    <span className="dqv-letter">{c.label}</span>
                    <span className="dqv-opt-text">{c.text}</span>
                    {answered && c.correct ? (
                      <Check className="dqv-opt-mark" size={18} color="var(--dqv-ok)" strokeWidth={2.5} />
                    ) : answered && isPicked ? (
                      <X className="dqv-opt-mark" size={18} color="var(--dqv-bad)" strokeWidth={2.5} />
                    ) : null}
                  </button>
                );
              })}
            </div>
            {!answered ? (
              <button type="button" className="dqv-btn is-primary dqv-submit" disabled={!picked} onClick={submit}>
                Submit
              </button>
            ) : null}
          </div>
        </section>

        <section
          key={current.id}
          className="dqv-card dqv-pane"
          aria-label="Explanation"
          ref={explanationRef}
        >
          <div className="dqv-ph">
            <strong>Explanation</strong>
            {answered ? (
              <span className={`dqv-tag ${answer!.correct ? "is-ok" : "is-bad"}`}>
                {answer!.correct ? "Correct" : "Review"}
              </span>
            ) : (
              <span className="dqv-tag">
                <Lock size={11} /> Locked
              </span>
            )}
          </div>

          {!answered ? (
            <div className="dqv-locked" aria-hidden="false">
              <div aria-hidden="true">
                <div className="dqv-sk" style={{ width: "45%", height: 12, marginBottom: 14 }} />
                <div className="dqv-sk" style={{ width: "96%" }} />
                <div className="dqv-sk" style={{ width: "90%" }} />
                <div className="dqv-sk" style={{ width: "93%" }} />
                <div className="dqv-sk" style={{ width: "70%", marginBottom: 22 }} />
                <div className="dqv-sk" style={{ width: "35%", height: 12, marginBottom: 14 }} />
                <div className="dqv-sk" style={{ width: "88%" }} />
                <div className="dqv-sk" style={{ width: "82%" }} />
              </div>
              <div className="dqv-lock">
                <div className="dqv-lock-icon">
                  <Lock size={20} />
                </div>
                <h3>Choose an answer and press Submit to see why</h3>
                <p>Every option is explained, not just the right one.</p>
              </div>
            </div>
          ) : (
            <div className="dqv-body dqv-exp">
              <div className={`dqv-verdict ${answer!.correct ? "is-ok" : "is-bad"}`}>
                {answer!.correct ? <Check size={17} strokeWidth={2.5} /> : <X size={17} strokeWidth={2.5} />}
                {answer!.correct ? "Correct" : "Incorrect"}
                {!answer!.correct && correctChoice ? (
                  <span>
                    · correct answer is {correctChoice.label}. {correctChoice.text}
                  </span>
                ) : null}
              </div>

              {explanation.length > 0 ? (
                <RichContentRenderer
                  content={explanation}
                  perAnswerExplanations={data.perAnswerExplanations || {}}
                  options={options}
                  selectedAnswer={answer!.selected}
                />
              ) : (
                <p style={{ color: "var(--mkt-text-muted)", fontSize: 14 }}>
                  No detailed explanation is available for this question.
                </p>
              )}

              {meta.length > 0 ? (
                <div className="dqv-meta">
                  {meta.map((m) => (
                    <span key={m} className="dqv-tag">
                      {m}
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="dqv-cta">
                <div>
                  <h4>Get the full question bank</h4>
                  <p>Every question comes with explanations like this one.</p>
                </div>
                <button type="button" className="dqv-btn is-primary" onClick={onBeginPrep}>
                  Create your account
                </button>
              </div>
            </div>
          )}
        </section>
      </ProtectedMcqContent>

      <footer className="dqv-card dqv-actions">
        <button
          type="button"
          className="dqv-btn"
          disabled={index === 0}
          onClick={() => onGoTo(Math.max(0, index - 1))}
        >
          <ArrowLeft size={16} /> Previous
        </button>
        <span className="dqv-hint">
          <kbd>A</kbd>–<kbd>E</kbd> to choose · <kbd>Enter</kbd> to {answered ? "continue" : "submit"}
        </span>
        <button
          type="button"
          className={`dqv-btn ${answered ? "is-primary" : "is-ghost"}`}
          disabled={isLast && !onShowResults}
          onClick={onNext}
        >
          {isLast ? "See results" : answered ? "Next question" : "Skip"} <ArrowRight size={16} />
        </button>
      </footer>
    </div>
  );
}
