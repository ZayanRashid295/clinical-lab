"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpenCheck, ChevronRight, Info, Play } from "lucide-react";
import type { AiTutorAttachment, AiTutorScore, AiTutorTrendPoint } from "@/app/services/launch/types";
import { cn } from "@/shared/utils/cn";

const MARK = "bg-[color:var(--color-primary-600)] dark:bg-[color:var(--color-primary-400)]";
const CARD = "rounded-2xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-4";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** A long list starts with this many. */
const FEW_ROWS = 6;

/** One bar per area. An area with few answers stays pale, because its score says little yet. */
export function ScoreBars({ rows }: { rows: Omit<AiTutorScore, "id">[] }) {
  const [all, setAll] = useState(false);
  const shown = all || rows.length <= FEW_ROWS + 1 ? rows : rows.slice(0, FEW_ROWS);
  return (
    <ul className="space-y-3.5">
      {shown.map((row) => {
        const detail = `${row.correct} of ${row.answered} right`;
        return (
          <li key={`${row.parent ?? ""}/${row.name}`} title={`${row.name}: ${detail}`} className="group">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 break-words">{row.name}</span>
              <span className="shrink-0 tabular-nums text-[color:var(--app-muted)]">
                <span className={cn(row.enough && "font-semibold text-[color:var(--app-text)]")}>{row.percent}%</span>
                <span className="ml-2 text-xs">{detail}</span>
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[rgba(var(--color-primary-500-rgb),0.12)]">
              <div
                className={cn("h-1.5 rounded-full transition-opacity", MARK, row.enough ? "group-hover:opacity-80" : "opacity-35")}
                style={{ width: `${row.percent}%` }}
              />
            </div>
          </li>
        );
      })}
      {shown.length < rows.length && (
        <li>
          <button
            type="button"
            onClick={() => setAll(true)}
            className="text-sm font-medium text-[color:var(--color-primary-600)] hover:underline dark:text-[color:var(--color-primary-400)]"
          >
            Show all {rows.length}
          </button>
        </li>
      )}
      {shown.some((row) => !row.enough) && (
        <li className="flex items-center gap-1.5 text-xs text-[color:var(--app-muted)]">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Pale bars have fewer than 5 answers, too few to judge yet.
        </li>
      )}
    </ul>
  );
}

const H = 150;
const PAD = { left: 38, right: 40, top: 14, bottom: 24 };

/** The score of each finished test, oldest first. */
export function TrendChart({ points }: { points: AiTutorTrendPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const box = useRef<HTMLElement>(null);
  /** Drawn at its real width, so the labels stay readable on a phone. */
  const [W, setW] = useState(560);
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setW(Math.max(entry.contentRect.width, 200)));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  if (points.length < 2) return null;
  const x = (i: number) => PAD.left + (i * (W - PAD.left - PAD.right)) / (points.length - 1);
  const y = (percent: number) => PAD.top + ((100 - percent) * (H - PAD.top - PAD.bottom)) / 100;
  const last = points.length - 1;
  const shown = active ?? last;
  const step = (W - PAD.left - PAD.right) / last;
  return (
    <figure ref={box} className="m-0">
      <figcaption className="mb-1 text-xs tabular-nums text-[color:var(--app-muted)]" aria-live="polite">
        {day(points[shown].at)}: {points[shown].percent}% ({points[shown].correct} of {points[shown].answered} right)
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Score per test" onMouseLeave={() => setActive(null)}>
        {[0, 50, 100].map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(tick)} y2={y(tick)} stroke="var(--app-border)" />
            <text x={PAD.left - 6} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="var(--app-muted)">
              {tick}%
            </text>
          </g>
        ))}
        <path
          d={`M${x(0)},${y(0)} ${points.map((p, i) => `L${x(i)},${y(p.percent)}`).join(" ")} L${x(last)},${y(0)} Z`}
          fill="rgba(var(--color-primary-500-rgb),0.08)"
        />
        {active !== null && (
          <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--app-muted)" strokeDasharray="3 3" />
        )}
        <g className="stroke-[color:var(--color-primary-600)] dark:stroke-[color:var(--color-primary-400)]">
          <polyline points={points.map((p, i) => `${x(i)},${y(p.percent)}`).join(" ")} fill="none" strokeWidth="2" strokeLinejoin="round" />
        </g>
        <g className="fill-[color:var(--color-primary-600)] dark:fill-[color:var(--color-primary-400)]">
          {points.map((p, i) => (
            <circle key={p.at + i} cx={x(i)} cy={y(p.percent)} r={i === shown ? 5.5 : 4} stroke="var(--app-surface)" strokeWidth="2" />
          ))}
        </g>
        <text x={x(last) + 9} y={y(points[last].percent) + 4} fontSize="12" fontWeight="600" fill="var(--app-text)">
          {points[last].percent}%
        </text>
        <text x={PAD.left} y={H - 6} fontSize="11" fill="var(--app-muted)">
          {day(points[0].at)}
        </text>
        <text x={x(last)} y={H - 6} textAnchor="end" fontSize="11" fill="var(--app-muted)">
          {day(points[last].at)}
        </text>
        {points.map((p, i) => (
          <rect
            key={`hit-${i}`}
            x={x(i) - step / 2}
            y={0}
            width={step}
            height={H}
            fill="transparent"
            onMouseEnter={() => setActive(i)}
            onClick={() => setActive(i)}
          />
        ))}
      </svg>
      <ul className="sr-only">
        {points.map((p, i) => (
          <li key={i}>
            {day(p.at)}: {p.percent}%
          </li>
        ))}
      </ul>
    </figure>
  );
}

export function PracticeButton({ name, detail, href }: { name: string; detail: string; href: string }) {
  return (
    <a
      href={href}
      className="flex items-center gap-3 rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-3 text-left no-underline transition-colors hover:border-[rgba(var(--color-primary-500-rgb),0.45)] hover:bg-[color:var(--app-elevated)]"
    >
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white dark:text-slate-900", MARK)}>
        <Play className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-semibold text-[color:var(--app-text)]">Practise {name}</span>
        <span className="block text-xs text-[color:var(--app-muted)]">{detail}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[color:var(--app-muted)]" aria-hidden />
    </a>
  );
}

/** What a reply shows below its text. */
export function AiTutorAttachments({ items }: { items: AiTutorAttachment[] }) {
  return (
    <div className="mt-4 space-y-3">
      {items.map((item, i) => {
        switch (item.type) {
          case "scores":
          case "trend":
            return (
              <section key={i} className={CARD} data-testid={`tutor-${item.type}`}>
                <h3 className="mb-3 text-sm font-semibold text-[color:var(--app-text)]">{item.title}</h3>
                {item.type === "scores" ? <ScoreBars rows={item.rows} /> : <TrendChart points={item.points} />}
              </section>
            );
          case "practice":
            return <PracticeButton key={i} {...item} />;
          case "sources":
            return (
              <section key={i} className="text-sm" data-testid="tutor-sources">
                <h3 className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--app-muted)]">
                  <BookOpenCheck className="h-3.5 w-3.5" aria-hidden />
                  From UScorly&apos;s explanations
                </h3>
                <ul className="mt-1.5 divide-y divide-[color:var(--app-border)] overflow-hidden rounded-xl border border-[color:var(--app-border)]">
                  {item.items.map((source, n) => {
                    const row = "flex items-center justify-between gap-3 px-3 py-2 text-[color:var(--app-text)]";
                    return (
                      <li key={n}>
                        {source.href ? (
                          <Link href={source.href} className={cn(row, "no-underline transition-colors hover:bg-[color:var(--app-elevated)]")}>
                            <span className="min-w-0 break-words">{source.label}</span>
                            <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]">
                              See question
                              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                            </span>
                          </Link>
                        ) : (
                          <span className={row}>{source.label}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          case "general":
            return (
              <p key={i} className="flex items-center gap-1.5 text-xs text-[color:var(--app-muted)]" data-testid="tutor-general">
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden />
                General medical knowledge, not from UScorly&apos;s explanations. Check it before you rely on it.
              </p>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
