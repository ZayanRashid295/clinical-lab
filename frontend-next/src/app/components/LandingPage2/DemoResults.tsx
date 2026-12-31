"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  FileText,
  History,
  LineChart,
  Lock,
  Minus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { DemoAnswer } from "./DemoQuestionView";
import type { QuestionCreatorData } from "../question-generator/question-creator/types";

/** Same pace as timed tests in the product. */
const TARGET_SECONDS = 90;
const TOPICS_SHOWN = 6;
/** Above this many bars there is no room for the time over each one. */
const TIMES_SHOWN = 12;
/** One lucky or unlucky answer says nothing about a whole system. */
const MIN_ANSWERS_TO_COMPARE = 3;

type DemoItem = { id: string; displayQuestionId: string | null; data: QuestionCreatorData };

type Props = {
  trackLabel: string;
  questions: DemoItem[];
  answers: Record<string, DemoAnswer>;
  onReview: (index: number) => void;
  onRetryIncorrect: () => void;
  onNewSample: () => void;
  onBeginPrep: () => void;
};

type Row = {
  index: number;
  id: string;
  displayId: string | null;
  system: string;
  topic: string;
  answer: DemoAnswer | null;
  correctLabel: string;
};

type Group = { name: string; answered: number; correct: number };

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

function duration(seconds: number): string {
  const total = Math.max(1, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  if (!minutes) return `${total}s`;
  return total % 60 ? `${minutes}m ${total % 60}s` : `${minutes}m`;
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
}

/** Weakest first, so the list starts with what to study next. */
function groupBy(rows: Row[], key: "system" | "topic"): Group[] {
  const groups = new Map<string, Group>();
  for (const row of rows) {
    const name = row[key];
    if (!name || !row.answer) continue;
    const group = groups.get(name) ?? { name, answered: 0, correct: 0 };
    group.answered += 1;
    if (row.answer.correct) group.correct += 1;
    groups.set(name, group);
  }
  return [...groups.values()].sort(
    (a, b) => a.correct / a.answered - b.correct / b.answered || b.answered - a.answered,
  );
}

function headline(score: number): string {
  if (score >= 85) return "Excellent work";
  if (score >= 70) return "Strong result";
  if (score >= 50) return "A solid start";
  return "Now you know where to focus";
}

function buildInsights(rows: Row[], systems: Group[]): string[] {
  const insights: string[] = [];
  const answered = rows.filter((r) => r.answer);
  const comparable = systems.filter((s) => s.answered >= MIN_ANSWERS_TO_COMPARE);
  const weakest = comparable[0];
  const strongest = comparable[comparable.length - 1];
  if (weakest && percent(weakest.correct, weakest.answered) < percent(strongest.correct, strongest.answered)) {
    insights.push(
      `Your strongest system was ${strongest.name} (${strongest.correct} of ${strongest.answered} right). ${weakest.name} needs the most attention (${weakest.correct} of ${weakest.answered}).`,
    );
  }
  const right = average(answered.filter((r) => r.answer!.correct).map((r) => r.answer!.seconds));
  const wrong = average(answered.filter((r) => !r.answer!.correct).map((r) => r.answer!.seconds));
  if (right && wrong && Math.abs(right - wrong) >= 5) {
    insights.push(
      wrong < right
        ? `You answered faster when you got it wrong (${duration(wrong)} against ${duration(right)}). Reading the question once more may win you marks.`
        : `You spent longer on the questions you missed (${duration(wrong)} against ${duration(right)}). Those are the topics to revise first.`,
    );
  }
  const slow = answered.filter((r) => r.answer!.seconds > TARGET_SECONDS).length;
  insights.push(
    slow
      ? `${slow} of your ${answered.length} answers took longer than the ${TARGET_SECONDS}-second pace of a timed test.`
      : `Every answer was inside the ${TARGET_SECONDS}-second pace of a timed test.`,
  );
  return insights;
}

const CSS = `
  .drs { --ok: #16a34a; --bad: #dc2626; --soft: color-mix(in srgb, var(--mkt-text) 7%, transparent);
         height: 100%; min-height: 0; overflow-y: auto; padding: 20px clamp(16px, 2.6vw, 48px); color: var(--mkt-text);
         background: radial-gradient(ellipse 70% 420px at 50% 0, color-mix(in srgb, var(--mkt-accent) 12%, transparent), transparent 75%), var(--mkt-bg); }
  .drs-in { height: 100%; display: flex; flex-direction: column; gap: 16px; }
  .drs-in > * { flex: none; }
  .drs-in::after { content: ""; flex: none; height: 4px; }
  .drs-top { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .drs-card { background: var(--mkt-bg-elevated); border: 1px solid var(--mkt-border); border-radius: 16px; padding: 20px; min-width: 0; }
  .drs h2 { margin: 0; font-size: 16px; font-weight: 650; letter-spacing: -0.01em; line-height: 1.35; color: var(--mkt-text); }
  .drs-sub { margin: 3px 0 0; font-size: 13.5px; line-height: 1.5; color: var(--mkt-text-muted); }
  .drs-hero { display: grid; gap: 24px; justify-items: center; text-align: center; padding: 28px 24px; }
  .drs-eyebrow { margin: 0 0 6px; font-size: 13px; font-weight: 600; color: var(--mkt-accent); }
  .drs h1 { margin: 0; font-size: clamp(1.6rem, 3.6vw, 2.2rem); font-weight: 700; line-height: 1.15; letter-spacing: -0.02em; color: var(--mkt-text); }
  .drs-lead { margin: 10px 0 0; font-size: 15.5px; line-height: 1.55; color: var(--mkt-text-muted); }
  .drs-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; justify-content: center; }
  .drs-ring { position: relative; width: 164px; height: 164px; flex: none; }
  .drs-ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }
  .drs-ring circle { fill: none; stroke-width: 11; }
  .drs-ring .arc { stroke: var(--mkt-accent); stroke-linecap: round; animation: drs-arc 1s cubic-bezier(.22,1,.36,1) both; }
  .drs-ring div { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .drs-ring strong { font-size: 40px; font-weight: 700; line-height: 1; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
  .drs-ring span { margin-top: 5px; font-size: 13px; color: var(--mkt-text-muted); }
  @keyframes drs-arc { from { stroke-dashoffset: 100; } }
  .drs-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .drs-stat { padding: 16px; }
  .drs-stat p { margin: 0; font-size: 13px; color: var(--mkt-text-muted); display: flex; align-items: center; gap: 6px; }
  .drs-stat strong { display: block; margin-top: 6px; font-size: 24px; font-weight: 700; line-height: 1.1; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .drs-two { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .drs-bars { display: grid; gap: 14px; margin-top: 18px; }
  .drs-bar-top { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; font-weight: 550; }
  .drs-bar-top span:last-child { flex: none; font-weight: 400; color: var(--mkt-text-muted); font-variant-numeric: tabular-nums; }
  .drs-track { height: 8px; margin-top: 7px; border-radius: 99px; background: var(--soft); overflow: hidden; }
  .drs-track i { display: block; height: 100%; min-width: 4px; border-radius: 99px; background: var(--mkt-accent); }
  .drs-list { list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 10px; }
  .drs-list li { display: flex; gap: 10px; font-size: 14.5px; line-height: 1.55; }
  .drs-list li::before { content: ""; flex: none; width: 7px; height: 7px; margin-top: 8px; border-radius: 50%; background: var(--mkt-accent); }
  .drs-pace { position: relative; height: 150px; margin-top: 20px; display: flex; align-items: flex-end; justify-content: space-evenly; gap: 3px; border-bottom: 1px solid var(--mkt-border); }
  .drs-pace button { appearance: none; border: 0; padding: 0; flex: 1 1 0; min-width: 2px; max-width: 56px; border-radius: 4px 4px 0 0; cursor: pointer; background: var(--ok); }
  .drs-pace button { position: relative; }
  .drs-pace button span { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); margin-bottom: 4px; font-size: 12.5px; white-space: nowrap; color: var(--mkt-text-muted); }
  .drs-pace button.is-bad { background: var(--bad); }
  .drs-pace button:hover { opacity: .75; }
  .drs-target { position: absolute; left: 0; right: 0; border-top: 1.5px dashed var(--mkt-text-muted); pointer-events: none; }
  .drs-key { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 12px; font-size: 13px; color: var(--mkt-text-muted); }
  .drs-key span { display: inline-flex; align-items: center; gap: 6px; }
  .drs-key i { width: 10px; height: 10px; border-radius: 3px; }
  .drs-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; }
  .drs-filters { display: flex; flex-wrap: wrap; gap: 6px; }
  .drs-filters button { appearance: none; font: inherit; font-size: 13px; font-weight: 550; padding: 6px 12px; border-radius: 99px; border: 1px solid var(--mkt-border); background: transparent; color: var(--mkt-text-muted); cursor: pointer; }
  .drs-filters button[aria-pressed="true"] { border-color: var(--mkt-accent); color: var(--mkt-accent); background: color-mix(in srgb, var(--mkt-accent) 9%, transparent); }
  .drs-rows { margin-top: 14px; max-height: 430px; overflow-y: auto; border-top: 1px solid var(--mkt-border); display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr)); column-gap: 28px; }
  .drs-row { appearance: none; width: 100%; display: flex; align-items: center; gap: 12px; padding: 11px 6px; border: 0; border-bottom: 1px solid var(--mkt-border); background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .drs-row:hover { background: var(--soft); }
  .drs-mark { flex: none; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; color: var(--mkt-text-muted); background: var(--soft); }
  .drs-mark.is-ok { color: var(--ok); background: color-mix(in srgb, var(--ok) 13%, transparent); }
  .drs-mark.is-bad { color: var(--bad); background: color-mix(in srgb, var(--bad) 12%, transparent); }
  .drs-row-main { flex: 1; min-width: 0; }
  .drs-row-main b { display: block; font-size: 14.5px; font-weight: 600; line-height: 1.4; }
  .drs-row-main small { font-size: 13px; color: var(--mkt-text-muted); }
  .drs-row-side { flex: none; text-align: right; font-size: 13px; color: var(--mkt-text-muted); font-variant-numeric: tabular-nums; }
  .drs-tour { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; margin-top: 18px; }
  .drs-feature { border: 1px solid var(--mkt-border); border-radius: 14px; overflow: hidden; }
  .drs-shot { height: 142px; padding: 16px; display: flex; flex-direction: column; justify-content: center; gap: 8px; background: color-mix(in srgb, var(--mkt-accent) 6%, var(--mkt-bg)); border-bottom: 1px solid var(--mkt-border); font-size: 12.5px; }
  .drs-feature > div:last-child { padding: 14px 16px 16px; }
  .drs-feature h3 { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 650; line-height: 1.4; color: var(--mkt-text); }
  .drs-feature h3 svg { color: var(--mkt-accent); flex: none; }
  .drs-pill { padding: 4px 10px; border-radius: 99px; border: 1px solid var(--mkt-border); background: var(--mkt-bg-elevated); color: var(--mkt-text-muted); white-space: nowrap; }
  .drs-pill.is-on { border-color: var(--mkt-accent); color: var(--mkt-accent); }
  .drs-line { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid var(--mkt-border); border-radius: 9px; background: var(--mkt-bg-elevated); }
  .drs-line span:first-of-type { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .drs-line b { font-weight: 600; font-variant-numeric: tabular-nums; }
  .drs-cta { display: grid; gap: 16px; justify-items: center; text-align: center; padding: 28px 24px; border: 0; background: var(--mkt-accent); color: #fff; }
  .drs-cta h2 { font-size: 21px; color: #fff; }
  .drs-cta p { margin: 6px 0 0; font-size: 14.5px; line-height: 1.55; color: #fff; }
  .drs-btn { appearance: none; font: inherit; font-size: 14.5px; font-weight: 600; padding: 11px 18px; border-radius: 11px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 7px; border: 1px solid var(--mkt-border); background: var(--mkt-bg-elevated); color: var(--mkt-text); transition: background .15s, border-color .15s; }
  .drs-btn:hover { border-color: var(--mkt-accent); }
  .drs-btn.is-primary { border-color: var(--mkt-accent); background: var(--mkt-accent); color: #fff; }
  .drs-btn.is-primary:hover { background: var(--mkt-accent-hover); }
  .drs-btn.is-white { flex: none; border-color: #fff; background: #fff; color: #0e1b2b; }
  .drs button:focus-visible { outline: 2px solid var(--mkt-accent); outline-offset: 2px; }
  @media (min-width: 700px) {
    .drs-hero { grid-template-columns: auto minmax(0, 1fr); justify-items: start; text-align: left; gap: 32px; padding: 32px; align-items: center; }
    .drs-actions { justify-content: flex-start; }
    .drs-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .drs-tour { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .drs-cta { grid-template-columns: minmax(0, 1fr) auto; justify-items: start; text-align: left; align-items: center; padding: 28px 32px; }
  }
  @media (min-width: 900px) { .drs-two { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (min-width: 1100px) {
    /* the first screen is the whole report: score on the left, details beside it, down to the end of the window */
    .drs-top { min-height: 100%; grid-template-columns: minmax(330px, 27%) minmax(0, 1fr); grid-template-rows: auto 1fr; }
    .drs-hero { grid-row: 1 / -1; grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: center; text-align: center; gap: clamp(16px, 3vh, 40px); padding: 20px 24px; }
    .drs-ring { width: clamp(150px, 25vh, 280px); height: clamp(150px, 25vh, 280px); }
    .drs-ring strong { font-size: clamp(38px, 6vh, 66px); }
    .drs-hero .drs-actions { flex-direction: column; }
    .drs-stat { padding: 16px 20px; }
    .drs-stat strong { font-size: clamp(24px, 3.8vh, 34px); }
    .drs-pace-card, .drs-sys-card { display: flex; flex-direction: column; }
    .drs-pace { flex: 1 1 110px; height: auto; min-height: 110px; }
    /* a long list scrolls inside its card, so it never pushes the first screen past the window */
    .drs-sys { flex: 1 1 200px; min-height: 200px; contain: size; overflow-y: auto; margin-right: -10px; padding-right: 10px; }
    .drs-tour { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .drs-rows { max-height: 60vh; }
  }
  @media (max-width: 599px) {
    .drs-row { flex-wrap: wrap; row-gap: 4px; }
    .drs-row-side { order: 1; flex-basis: 100%; display: flex; gap: 10px; padding-left: 38px; text-align: left; }
  }
  @media (max-width: 480px) { .drs-actions .drs-btn, .drs-cta .drs-btn { width: 100%; } }
  @media (prefers-reduced-motion: reduce) { .drs-ring .arc { animation: none; } }
`;

function Feature({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <div className="drs-feature">
      <div className="drs-shot" aria-hidden>
        {children}
      </div>
      <div>
        <h3>
          {icon}
          {title}
        </h3>
        <p className="drs-sub">{text}</p>
      </div>
    </div>
  );
}

/** Results and analytics of the free sample. Nothing is stored: a refresh clears it. */
export function DemoResults({
  trackLabel,
  questions,
  answers,
  onReview,
  onRetryIncorrect,
  onNewSample,
  onBeginPrep,
}: Props) {
  const [filter, setFilter] = useState<"all" | "incorrect" | "skipped">("all");

  const rows: Row[] = questions.map((q, index) => ({
    index,
    id: q.id,
    displayId: q.displayQuestionId,
    system: String(q.data.metadata?.system || ""),
    topic: String(q.data.metadata?.parsedTopicName || ""),
    answer: answers[q.id] ?? null,
    correctLabel: q.data.choices?.find((c) => c.correct)?.label || "",
  }));
  const answered = rows.filter((r) => r.answer);
  const correct = answered.filter((r) => r.answer!.correct).length;
  const incorrect = answered.length - correct;
  const skipped = rows.length - answered.length;
  const score = percent(correct, answered.length);
  const totalSeconds = answered.reduce((sum, r) => sum + r.answer!.seconds, 0);
  const averageSeconds = average(answered.map((r) => r.answer!.seconds));

  const systems = groupBy(answered, "system");
  const missed = (t: Group) => t.answered - t.correct;
  const weakTopics = groupBy(answered, "topic")
    .filter((t) => missed(t) > 0)
    .sort((a, b) => missed(b) - missed(a));
  const insights = buildInsights(rows, systems);
  const paceMax = Math.max(4, ...answered.map((r) => r.answer!.seconds)) * 1.15;
  const showTarget = paceMax > TARGET_SECONDS;

  const filters = [
    { key: "all", label: "All", count: rows.length },
    { key: "incorrect", label: "Incorrect", count: incorrect },
    { key: "skipped", label: "Not answered", count: skipped },
  ] as const;
  const visible = rows.filter((r) =>
    filter === "all" ? true : filter === "skipped" ? !r.answer : r.answer && !r.answer.correct,
  );

  return (
    <div className="drs" data-testid="demo-results">
      <style>{CSS}</style>
      <div className="drs-in">
        <div className="drs-top">
          <section className="drs-card drs-hero">
            <div className="drs-ring" role="img" aria-label={`Score ${score}%`}>
              <svg viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="53" stroke="var(--soft)" />
                {score > 0 ? (
                  <circle className="arc" cx="60" cy="60" r="53" pathLength={100} strokeDasharray="100" strokeDashoffset={100 - score} />
                ) : null}
              </svg>
              <div>
                <strong>{score}%</strong>
                <span>
                  {correct} of {answered.length} right
                </span>
              </div>
            </div>
            <div>
              <p className="drs-eyebrow">{trackLabel} · Medicine and Allied · free sample</p>
              <h1>{headline(score)}</h1>
              <p className="drs-lead">
                {skipped
                  ? `You answered ${answered.length} of ${rows.length} questions. This score counts only the ones you answered.`
                  : `You answered ${rows.length === 1 ? "the question" : `all ${rows.length} questions`}.`}{" "}
                This is the kind of report you get after every test in UScorly.
              </p>
              <div className="drs-actions">
                <button type="button" className="drs-btn is-primary" onClick={onBeginPrep}>
                  Create your account <ArrowRight size={16} />
                </button>
                {incorrect > 0 ? (
                  <button type="button" className="drs-btn" onClick={onRetryIncorrect}>
                    <RotateCcw size={15} /> Retry {incorrect} incorrect
                  </button>
                ) : null}
                <button type="button" className="drs-btn" onClick={onNewSample}>
                  Try other systems
                </button>
              </div>
            </div>
          </section>

          <section className="drs-stats" aria-label="Summary">
            <div className="drs-card drs-stat">
              <p>
                <Check size={15} color="var(--ok)" /> Correct
              </p>
              <strong>{correct}</strong>
            </div>
            <div className="drs-card drs-stat">
              <p>
                <X size={15} color="var(--bad)" /> Incorrect
              </p>
              <strong>{incorrect}</strong>
            </div>
            <div className="drs-card drs-stat">
              <p>
                <Clock size={15} /> Time per question
              </p>
              <strong>{duration(averageSeconds)}</strong>
            </div>
            <div className="drs-card drs-stat">
              <p>
                <History size={15} /> Total time
              </p>
              <strong>{duration(totalSeconds)}</strong>
            </div>
          </section>

          <div className="drs-two">
            <section className="drs-card drs-sys-card">
              <h2>Score by system</h2>
              <p className="drs-sub">Weakest first, so you know what to study next.</p>
              <div className="drs-sys">
                <div className="drs-bars">
                  {systems.map((s) => (
                    <div key={s.name}>
                      <div className="drs-bar-top">
                        <span>{s.name}</span>
                        <span>
                          {s.correct} of {s.answered} · {percent(s.correct, s.answered)}%
                        </span>
                      </div>
                      <div className="drs-track">
                        <i style={{ width: `${percent(s.correct, s.answered)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
                <h2 style={{ marginTop: 24 }}>Topics to revisit</h2>
                {weakTopics.length ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 12, fontSize: 13.5 }}>
                    {weakTopics.slice(0, TOPICS_SHOWN).map((t) => (
                      <span key={t.name} className="drs-pill" style={{ whiteSpace: "normal" }}>
                        {t.name} · {missed(t)} missed
                      </span>
                    ))}
                    {weakTopics.length > TOPICS_SHOWN ? (
                      <span className="drs-pill">+{weakTopics.length - TOPICS_SHOWN} more</span>
                    ) : null}
                  </div>
                ) : (
                  <p className="drs-sub">None. You got every answer right.</p>
                )}
              </div>
            </section>

          <section className="drs-card drs-pace-card">
            <h2>Your pace</h2>
            <p className="drs-sub">Time to answer each question. Select a bar to open its question.</p>
            <div className="drs-pace">
              {showTarget ? (
                <div className="drs-target" style={{ bottom: `${(TARGET_SECONDS / paceMax) * 100}%` }} />
              ) : null}
              {answered.map((r) => {
                const label = `Question ${r.index + 1}: ${r.answer!.correct ? "correct" : "incorrect"}, ${duration(r.answer!.seconds)}`;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={r.answer!.correct ? "" : "is-bad"}
                    style={{ height: `${Math.max(4, (r.answer!.seconds / paceMax) * 100)}%` }}
                    aria-label={label}
                    title={label}
                    onClick={() => onReview(r.index)}
                  >
                    {answered.length <= TIMES_SHOWN ? <span>{duration(r.answer!.seconds)}</span> : null}
                  </button>
                );
              })}
            </div>
            <div className="drs-key">
              <span>
                <i style={{ background: "var(--ok)" }} /> Correct
              </span>
              <span>
                <i style={{ background: "var(--bad)" }} /> Incorrect
              </span>
              {showTarget ? (
                <span>
                  <Minus size={14} /> {TARGET_SECONDS}-second pace of a timed test
                </span>
              ) : null}
            </div>
            <h2 style={{ marginTop: 22 }}>What your answers show</h2>
            <ul className="drs-list">
              {insights.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
          </div>
        </div>

        <section className="drs-card">
          <div className="drs-head">
            <div>
              <h2>Review your answers</h2>
              <p className="drs-sub">Open any question to read its full explanation again.</p>
            </div>
            <div className="drs-filters" role="group" aria-label="Show questions">
              {filters
                .filter((f) => f.key === "all" || f.count > 0)
                .map((f) => (
                  <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
                    {f.label} ({f.count})
                  </button>
                ))}
            </div>
          </div>
          <div className="drs-rows">
            {visible.map((r) => (
              <button key={r.id} type="button" className="drs-row" onClick={() => onReview(r.index)}>
                <span className={`drs-mark ${r.answer ? (r.answer.correct ? "is-ok" : "is-bad") : ""}`}>
                  {!r.answer ? <Minus size={15} /> : r.answer.correct ? <Check size={15} /> : <X size={15} />}
                </span>
                <span className="drs-row-main">
                  <b>
                    {r.index + 1}. {r.topic || r.system || "Question"}
                  </b>
                  <small>
                    {r.topic ? r.system : ""}
                    {r.topic && r.system && r.displayId ? " · " : ""}
                    {r.displayId ? `#${r.displayId}` : ""}
                  </small>
                </span>
                <span className="drs-row-side">
                  {!r.answer
                    ? "Not answered"
                    : r.answer.correct
                      ? `Answer ${r.answer.selected}`
                      : `You chose ${r.answer.selected}, answer ${r.correctLabel}`}
                  {r.answer ? <div>{duration(r.answer.seconds)}</div> : null}
                </span>
                <ChevronRight size={16} color="var(--mkt-text-muted)" style={{ flex: "none" }} />
              </button>
            ))}
          </div>
        </section>

        <section className="drs-card">
          <h2>What you can do with an account</h2>
          <p className="drs-sub">The sample shows one test. This is the rest of UScorly.</p>
          <div className="drs-tour">
            <Feature
              icon={<SlidersHorizontal size={17} />}
              title="Build your own tests"
              text="Pick systems and topics, set the number of questions, and choose tutor or timed mode. Practise only what you haven't seen, got wrong or marked."
            >
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {systems.slice(0, 2).map((s) => (
                  <span key={s.name} className="drs-pill is-on">
                    {s.name}
                  </span>
                ))}
                <span className="drs-pill is-on">Incorrect</span>
                <span className="drs-pill">Unused</span>
                <span className="drs-pill">Marked</span>
                <span className="drs-pill">Tutor mode</span>
                <span className="drs-pill">Timed</span>
              </div>
            </Feature>
            <Feature
              icon={<LineChart size={17} />}
              title="Watch your score grow"
              text="Every finished test adds a point to your Performance page, with your average, your best score and a trend over time."
            >
              <svg viewBox="0 0 300 110" width="100%" height="110">
                {[10, 55, 100].map((y) => (
                  <line key={y} x1="0" x2="300" y1={y} y2={y} stroke="var(--mkt-border)" />
                ))}
                <line x1="24" x2="300" y1={100 - score * 0.9} y2={100 - score * 0.9} stroke="var(--mkt-text-muted)" strokeDasharray="4 5" />
                <circle cx="24" cy={100 - score * 0.9} r="6" fill="var(--mkt-accent)" />
                <text x="38" y={score > 80 ? 100 - score * 0.9 + 20 : 100 - score * 0.9 - 10} fontSize="13" fill="var(--mkt-text)">
                  This sample: {score}%
                </text>
              </svg>
            </Feature>
            <Feature
              icon={<FileText size={17} />}
              title="Sit mock exams"
              text="A countdown, no hints, and answers revealed only when you finish, so exam day feels familiar."
            >
              <div className="drs-line">
                <Clock size={15} />
                <span>Time remaining</span>
                <b>1:59:42</b>
              </div>
              <div className="drs-line">
                <Lock size={15} />
                <span>Explanations open when you finish</span>
              </div>
            </Feature>
            <Feature
              icon={<History size={17} />}
              title="Keep every test"
              text="Stop halfway and resume later. Go back to any finished test to read its results and explanations again."
            >
              <div className="drs-line">
                <span>This sample</span>
                <b>{score}%</b>
              </div>
              <div className="drs-line" style={{ borderStyle: "dashed", color: "var(--mkt-text-muted)" }}>
                <span>Your next test</span>
              </div>
            </Feature>
          </div>
        </section>

        <section className="drs-card drs-cta">
          <div>
            <h2>Keep going with the full {trackLabel} Qbank (Every Option Explained)</h2>
            <p>
              This report isn&apos;t saved and disappears when you refresh or leave the page. With an account, the results
              of your tests are kept.
            </p>
          </div>
          <button type="button" className="drs-btn is-white" onClick={onBeginPrep}>
            Create your account <ArrowRight size={16} />
          </button>
        </section>
      </div>
    </div>
  );
}
