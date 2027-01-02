"use client";

import React from "react";
import type { AiTutorStanding as Standing } from "@/app/services/launch/types";
import { PracticeButton, ScoreBars, TrendChart } from "./AiTutorAttachments";

const CARD = "rounded-2xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-5 text-left";
const TITLE = "text-sm font-semibold";
const MUTED = "text-sm text-[color:var(--app-muted)]";

/** Keeps the room while the numbers load, so that nothing jumps. */
export function AiTutorStandingLoading() {
  return (
    <div className="space-y-4" aria-hidden>
      <div className="h-52 animate-pulse rounded-2xl bg-[color:var(--app-elevated)]" />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="h-44 animate-pulse rounded-2xl bg-[color:var(--app-elevated)]" />
        <div className="h-44 animate-pulse rounded-2xl bg-[color:var(--app-elevated)]" />
      </div>
    </div>
  );
}

/** Where the student stands, before they ask anything. */
export function AiTutorStanding({ standing }: { standing: Standing }) {
  const { overall, tests, trend, systems, weak, strong } = standing;
  if (overall.answered === 0) {
    return (
      <div className={`${CARD} ${MUTED}`} data-testid="tutor-standing">
        Finish your first test, and your strengths, weak areas and progress appear here. You can already ask any medical question.
      </div>
    );
  }
  return (
    <div className="space-y-4" data-testid="tutor-standing">
      <section className={`${CARD} grid gap-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-center`}>
        <div>
          <h3 className={TITLE}>Where you stand</h3>
          <p className="mt-2 text-5xl font-semibold tracking-tight">{overall.percent}%</p>
          <p className={`mt-2 ${MUTED}`}>
            {overall.correct} of {overall.answered} right in {tests} finished {tests === 1 ? "test" : "tests"}
          </p>
        </div>
        {trend.length > 1 && <TrendChart points={trend} />}
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <section className={CARD}>
          <h3 className={`${TITLE} mb-3`}>Work on next</h3>
          {weak.length > 0 ? (
            <div className="space-y-2">
              {weak.map((area) =>
                area.practice ? (
                  <PracticeButton
                    key={area.id}
                    {...area.practice}
                    detail={`${area.percent}% right so far. ${area.practice.detail}`}
                  />
                ) : (
                  <p key={area.id} className="text-sm">
                    {area.name}: {area.percent}% right so far
                  </p>
                )
              )}
            </div>
          ) : (
            <p className={MUTED}>
              {strong.length > 0
                ? "No weak areas so far. Try a topic you haven't practised yet."
                : "Answer at least 5 questions on a topic to see whether it needs work."}
            </p>
          )}
          {strong.length > 0 && (
            <>
              <h3 className={`${TITLE} mb-2 mt-5`}>Your strengths</h3>
              <ul className="space-y-1.5">
                {strong.map((area) => (
                  <li key={area.id} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words">{area.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{area.percent}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {systems.length > 0 && (
          <section className={CARD}>
            <h3 className={`${TITLE} mb-3`}>Your scores by system</h3>
            <ScoreBars rows={systems} />
          </section>
        )}
      </div>
    </div>
  );
}
