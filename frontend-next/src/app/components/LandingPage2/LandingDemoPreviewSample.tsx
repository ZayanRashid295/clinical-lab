"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { DemoQuestionView, type DemoAnswer } from "./DemoQuestionView";
import { DemoResults } from "./DemoResults";
import { DemoSystemPicker } from "./DemoSystemPicker";
import type { QuestionCreatorData } from "../question-generator/question-creator/types";
import type { ContentBlock } from "../question-generator/rich-editor/types";
import {
  DEMO_PACK_FCPS,
  DEMO_PACK_KEY,
  DEMO_TOKEN_KEY,
  fetchMarketingDemoPack,
  fetchMarketingDemoSystems,
  sendMarketingDemoProgress,
  type DemoProgressAnswer,
  productPathForDemoPack,
  type DemoFetchErrorKind,
  type DemoSystem,
  type MarketingDemoPackId,
} from "./landing-demo-lead";
import type { ExamTrack } from "./landing-v2-data";

const DEMO_SAMPLE_CHROME_CSS = `
  .demo-sample-shell {
    background: var(--mkt-bg);
    color: var(--mkt-text);
  }
  .demo-sample-nav-secondary,
  .demo-sample-nav-primary {
    appearance: none;
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 650;
    border-radius: 999px;
    padding: 0.55rem 1.15rem;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
  }
  .demo-sample-nav-secondary {
    border: 1px solid var(--mkt-border);
    background: var(--mkt-bg-elevated);
    color: var(--mkt-text);
  }
  .demo-sample-nav-secondary:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--mkt-accent) 40%, var(--mkt-border));
  }
  .demo-sample-nav-secondary:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .demo-sample-nav-primary {
    border: none;
    background: var(--mkt-accent);
    color: #fff;
    padding: 0.65rem 1.35rem;
  }
  .demo-sample-nav-primary:hover {
    background: var(--mkt-accent-hover);
  }
  .demo-sample-status {
    height: 100%;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 32px 20px;
    position: relative;
    overflow: hidden;
    background:
      radial-gradient(ellipse 80% 60% at 50% 0%, color-mix(in srgb, var(--mkt-accent) 14%, transparent), transparent 70%),
      linear-gradient(180deg, var(--mkt-bg) 0%, var(--mkt-bg-muted) 100%);
  }
  .demo-sample-status-inner {
    width: min(520px, 100%);
    text-align: center;
  }
  .demo-sample-status-mark {
    width: 72px;
    height: 72px;
    margin: 0 auto 24px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--mkt-accent) 12%, var(--mkt-bg-elevated));
    border: 1px solid color-mix(in srgb, var(--mkt-accent) 28%, var(--mkt-border));
    box-shadow: 0 12px 40px -18px color-mix(in srgb, var(--mkt-accent) 45%, transparent);
    color: var(--mkt-accent);
  }
  .demo-sample-status-mark svg {
    width: 30px;
    height: 30px;
  }
  .demo-sample-status-eyebrow {
    margin: 0 0 10px;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--mkt-accent);
  }
  .demo-sample-status-title {
    margin: 0 0 12px;
    font-size: clamp(1.55rem, 3.6vw, 2.1rem);
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.02em;
    color: var(--mkt-text);
  }
  .demo-sample-status-lead {
    margin: 0 auto 28px;
    max-width: 40ch;
    font-size: 1.0625rem;
    line-height: 1.55;
    color: var(--mkt-text-muted);
  }
  .demo-sample-status-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    justify-content: center;
  }
`;

function DemoSampleStatus({
  eyebrow,
  title,
  lead,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <div className="demo-sample-shell demo-sample-status">
      <style>{DEMO_SAMPLE_CHROME_CSS}</style>
      <div className="demo-sample-status-inner">
        <div className="demo-sample-status-mark" aria-hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            <path d="M8 7h8M8 11h6" />
          </svg>
        </div>
        <p className="demo-sample-status-eyebrow">{eyebrow}</p>
        <h1 className="demo-sample-status-title">{title}</h1>
        <p className="demo-sample-status-lead">{lead}</p>
        <div className="demo-sample-status-actions">
          <button type="button" className="demo-sample-nav-primary" onClick={onPrimary}>
            {primaryLabel}
          </button>
          {secondaryLabel && onSecondary ? (
            <button type="button" className="demo-sample-nav-secondary" onClick={onSecondary}>
              {secondaryLabel}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function mapPackQuestionToCreatorData(
  q: any,
  pack: MarketingDemoPackId,
): QuestionCreatorData {
  const normalizeBlock = (block: any, index: number): ContentBlock => {
    const rawType = String(block?.type || "").toLowerCase();
    const isPerAnswerExplanation =
      rawType === "per_answer_explanation" ||
      rawType === "per-answer-explanation" ||
      block?.data?.placeholder === true ||
      block?.data?.isPerAnswerExplanation === true;

    return {
      ...block,
      id: String(block?.id || `demo-block-${index}`),
      type: isPerAnswerExplanation
        ? "per-answer-explanation"
        : rawType === "images"
          ? "image"
          : rawType as ContentBlock["type"],
      order: typeof block?.order === "number" ? block.order : index,
      data: block?.data && typeof block.data === "object" ? block.data : {},
    };
  };

  const mainExplanation = Array.isArray(q.explanation)
    ? q.explanation.map(normalizeBlock)
    : [];
  const perAnswerExplanations: Record<string, ContentBlock[]> =
    q.perAnswerExplanations && typeof q.perAnswerExplanations === "object"
      ? Object.fromEntries(
          Object.entries(q.perAnswerExplanations).map(([label, blocks]) => [
            label,
            Array.isArray(blocks) ? blocks.map(normalizeBlock) : [],
          ]),
        )
      : {};

  return {
    stem: Array.isArray(q.questionStemBlocks) ? q.questionStemBlocks : [],
    choices: Array.isArray(q.options)
      ? q.options.map((opt: any) => ({
          label: opt?.label || "",
          value: opt?.value || opt?.label || "",
          text: opt?.text || "",
          correct: Boolean(opt?.correct),
        }))
      : [],
    mainExplanation,
    perAnswerExplanations,
    metadata: {
      systemId: q.systemId || "",
      topicId: q.topicId || "",
      title: q.mcqTitle || q.title || "",
      subject: q.subject || "",
      system: q.system || "",
      parsedTopicName: q.topic || "",
      isDemo: true,
      demoPack: pack,
    },
  };
}

export function LandingDemoPreviewSample({
  pack = DEMO_PACK_FCPS,
  track = "fcps",
  onBeginPrep,
}: {
  pack?: MarketingDemoPackId;
  track?: ExamTrack;
  onBeginPrep: () => void;
}) {
  const router = useRouter();
  const productPath = productPathForDemoPack(pack);
  const trackLabel = track === "jcat" ? "MDMS-1" : "FCPS-1";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<DemoFetchErrorKind>("generic");
  const [items, setItems] = useState<
    Array<{ id: string; displayQuestionId: string | null; data: QuestionCreatorData }>
  >([]);
  const [systems, setSystems] = useState<DemoSystem[]>([]);
  const [selected, setSelected] = useState<{ systems: string[]; topics: string[] }>({ systems: [], topics: [] });
  const [picking, setPicking] = useState(true);
  const [starting, setStarting] = useState(false);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [answers, setAnswers] = useState<Record<string, DemoAnswer>>({});

  /** Seconds spent on each question before it was answered. */
  const seconds = useRef<Record<string, number>>({});

  /** What the server has not confirmed yet. Sent again with the next answer. */
  const unsent = useRef<{ answers: DemoProgressAnswer[]; finished: boolean }>({ answers: [], finished: false });
  const report = async (answer: DemoProgressAnswer | null, done = false) => {
    const queue = unsent.current;
    if (answer) queue.answers.push(answer);
    if (done) queue.finished = true;
    const batch = queue.answers.slice(0, 200);
    const finishing = queue.finished;
    const token = sessionStorage.getItem(DEMO_TOKEN_KEY);
    if (!token || !(await sendMarketingDemoProgress(pack, token, batch, finishing))) return;
    queue.answers = queue.answers.filter((a) => !batch.includes(a));
    if (finishing) queue.finished = false;
  };
  const showResults = () => {
    setFinished(true);
    void report(null, true);
  };

  // Time stops while the browser tab is hidden and once a question is answered.
  const currentId = items[index]?.id;
  const timing = !picking && !finished && Boolean(currentId) && !answers[currentId ?? ""];
  useEffect(() => {
    if (!timing || !currentId) return;
    let last = Date.now();
    const count = () => {
      const now = Date.now();
      if (!document.hidden) seconds.current[currentId] = (seconds.current[currentId] ?? 0) + (now - last) / 1000;
      last = now;
    };
    const timer = setInterval(count, 250);
    return () => clearInterval(timer);
  }, [timing, currentId]);

  const startFresh = () => {
    seconds.current = {};
    setAnswers({});
  };

  const showError = (e: any) => {
    setErrorKind((e?.kind as DemoFetchErrorKind) || "generic");
    setError(e?.message || "Failed to load demo");
  };

  const start = async (systemIds: string[], topicIds: string[]) => {
    setStarting(true);
    try {
      const token = sessionStorage.getItem(DEMO_TOKEN_KEY) || "";
      const data = await fetchMarketingDemoPack(pack, token, systemIds, topicIds);
      setItems(
        (data.questions || []).map((q: any) => ({
          id: q.id,
          displayQuestionId: q.displayQuestionId || null,
          data: mapPackQuestionToCreatorData(q, pack),
        })),
      );
      setSelected({ systems: systemIds, topics: topicIds });
      setIndex(0);
      setFinished(false);
      setPicking(false);
    } catch (e: any) {
      showError(e);
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      setErrorKind("generic");
      try {
        const token = sessionStorage.getItem(DEMO_TOKEN_KEY);
        const storedPack = sessionStorage.getItem(DEMO_PACK_KEY);
        if (!token) {
          setErrorKind("unauthorized");
          setError("Start from View sample questions to unlock this demo.");
          setLoading(false);
          return;
        }
        if (storedPack && storedPack !== pack) {
          setErrorKind("unauthorized");
          setError(
            "This sample belongs to a different product. Open View sample questions from this page to continue.",
          );
          setLoading(false);
          return;
        }
        const list = await fetchMarketingDemoSystems(pack, token);
        if (!cancelled) setSystems(list);
      } catch (e: any) {
        if (!cancelled) showError(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [pack]);

  if (loading) {
    return (
      <div
        className="demo-sample-shell demo-sample-status"
        style={{ color: "var(--mkt-text-muted)" }}
      >
        <style>{DEMO_SAMPLE_CHROME_CSS}</style>
        <div className="demo-sample-status-inner">
          <p className="demo-sample-status-eyebrow">{trackLabel}</p>
          <h1 className="demo-sample-status-title">Loading sample questions</h1>
          <p className="demo-sample-status-lead">
            Preparing your Medicine and Allied preview…
          </p>
        </div>
      </div>
    );
  }

  if (error || !systems.length) {
    const isEmpty =
      errorKind === "empty_pack" || (!error && !systems.length);
    const isAuth = errorKind === "unauthorized";

    if (isEmpty) {
      return (
        <DemoSampleStatus
          eyebrow={`${trackLabel} · Medicine and Allied`}
          title="Sample questions coming soon"
          lead="We're finishing this product's preview set. You can still explore the product page or create an account to access the full QBank when you're ready."
          primaryLabel="Back to product"
          onPrimary={() => void router.push(productPath)}
          secondaryLabel="Create your account"
          onSecondary={onBeginPrep}
        />
      );
    }

    if (isAuth) {
      return (
        <DemoSampleStatus
          eyebrow={`${trackLabel} · Medicine and Allied`}
          title="Unlock the sample first"
          lead={error || "Use View sample questions on the product page to start a short preview session."}
          primaryLabel="Back to product"
          onPrimary={() => void router.push(productPath)}
        />
      );
    }

    return (
      <DemoSampleStatus
        eyebrow={`${trackLabel} · Medicine and Allied`}
        title="Couldn't load the sample"
        lead={
          error && !error.trim().startsWith("{")
            ? error
            : "Something went wrong while loading this preview. Please return to the product page and try again."
        }
        primaryLabel="Back to product"
        onPrimary={() => void router.push(productPath)}
        secondaryLabel="Create your account"
        onSecondary={onBeginPrep}
      />
    );
  }

  if (picking) {
    return (
      <DemoSystemPicker
        trackLabel={trackLabel}
        systems={systems}
        initialSystems={selected.systems}
        initialTopics={selected.topics}
        starting={starting}
        onStart={(systemIds, topicIds) => void start(systemIds, topicIds)}
      />
    );
  }

  if (finished) {
    return (
      <DemoResults
        trackLabel={trackLabel}
        questions={items}
        answers={answers}
        onReview={(i) => {
          setIndex(i);
          setFinished(false);
        }}
        onRetryIncorrect={() => {
          setItems(items.filter((q) => answers[q.id] && !answers[q.id].correct));
          startFresh();
          setIndex(0);
          setFinished(false);
        }}
        onNewSample={() => {
          startFresh();
          setPicking(true);
        }}
        onBeginPrep={onBeginPrep}
      />
    );
  }

  const hasAnswers = items.some((q) => answers[q.id]);

  const goNext = () => {
    if (index + 1 < items.length) setIndex((i) => i + 1);
    else if (hasAnswers) showResults();
  };

  return (
    <div className="demo-sample-shell flex flex-col h-full min-h-0 overflow-auto">
      <DemoQuestionView
        trackLabel={trackLabel}
        questions={items}
        index={index}
        answers={answers}
        onAnswer={(id, a) => {
          if (a) void report({ questionId: id, selected: a.selected, seconds: seconds.current[id] ?? 0 });
          else delete seconds.current[id];
          setAnswers((prev) => {
            const next = { ...prev };
            if (a) next[id] = { ...a, seconds: seconds.current[id] ?? 0 };
            else delete next[id];
            return next;
          });
        }}
        onGoTo={setIndex}
        onNext={goNext}
        onShowResults={hasAnswers ? showResults : undefined}
        onChangeSystems={() => setPicking(true)}
        onBeginPrep={onBeginPrep}
      />
    </div>
  );
}
