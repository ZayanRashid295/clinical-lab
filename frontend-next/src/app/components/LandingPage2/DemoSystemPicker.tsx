"use client";

import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import type { DemoSystem } from "./landing-demo-lead";

const CSS = `
  .dsp { height: 100%; min-height: 0; overflow-y: auto; padding: 32px 20px; color: var(--mkt-text); background: var(--mkt-bg); }
  .dsp-inner { width: min(860px, 100%); margin: 0 auto; }
  .dsp-eyebrow { margin: 0 0 6px; font-size: 13px; font-weight: 600; color: var(--mkt-accent); }
  .dsp-title { margin: 0; font-size: clamp(1.5rem, 3.4vw, 2rem); font-weight: 700; line-height: 1.2; letter-spacing: -0.02em; color: var(--mkt-text); }
  .dsp-lead { margin: 8px 0 0; font-size: 15px; line-height: 1.55; color: var(--mkt-text-muted); }
  .dsp-tools { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 24px 0 10px; font-size: 13.5px; color: var(--mkt-text-muted); }
  .dsp-link { appearance: none; border: 0; background: none; padding: 6px 0; font: inherit; font-weight: 600; color: var(--mkt-accent); cursor: pointer; }
  .dsp-link:hover { text-decoration: underline; }
  .dsp-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
  @media (min-width: 640px) { .dsp-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .dsp-item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 14px; text-align: left; font: inherit; color: var(--mkt-text); cursor: pointer;
              border: 1px solid var(--mkt-border); border-radius: 12px; background: var(--mkt-bg-elevated); transition: border-color .15s, background .15s; }
  .dsp-item:hover { border-color: color-mix(in srgb, var(--mkt-accent) 50%, var(--mkt-border)); }
  .dsp-item.is-on { border-color: var(--mkt-accent); background: color-mix(in srgb, var(--mkt-accent) 7%, var(--mkt-bg-elevated)); }
  .dsp-box { flex: none; width: 20px; height: 20px; border-radius: 6px; display: grid; place-items: center; color: #fff; border: 1.5px solid var(--mkt-border); }
  .dsp-item.is-on .dsp-box { border-color: var(--mkt-accent); background: var(--mkt-accent); }
  .dsp-name { flex: 1; min-width: 0; font-size: 14.5px; font-weight: 600; line-height: 1.35; }
  .dsp-count { flex: none; font-size: 13px; color: var(--mkt-text-muted); font-variant-numeric: tabular-nums; }
  .dsp-foot { position: sticky; bottom: -32px; margin-top: 12px; padding: 14px 0 32px; background: var(--mkt-bg); }
  .dsp-start { appearance: none; width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 13px 22px; font: inherit; font-size: 15px; font-weight: 600;
               border: 0; border-radius: 12px; color: #fff; background: var(--mkt-accent); cursor: pointer; transition: background .15s, opacity .15s; }
  @media (min-width: 640px) { .dsp-start { width: auto; } }
  .dsp-start:hover:not(:disabled) { background: var(--mkt-accent-hover); }
  .dsp-start:disabled { opacity: .5; cursor: not-allowed; }
  .dsp button:focus-visible { outline: 2px solid var(--mkt-accent); outline-offset: 2px; }
`;

const questions = (n: number) => `${n} ${n === 1 ? "question" : "questions"}`;

/** First step of the free sample: choose which systems to practise. */
export function DemoSystemPicker({
  trackLabel,
  systems,
  initialSelected,
  starting,
  onStart,
}: {
  trackLabel: string;
  systems: DemoSystem[];
  initialSelected: string[];
  starting: boolean;
  onStart: (systemIds: string[]) => void;
}) {
  const [selected, setSelected] = useState(() => new Set(initialSelected));
  const chosen = systems.filter((s) => selected.has(s.id));
  const count = chosen.reduce((sum, s) => sum + s.questionCount, 0);
  const allChosen = chosen.length === systems.length;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className="dsp">
      <style>{CSS}</style>
      <div className="dsp-inner">
        <p className="dsp-eyebrow">{trackLabel} · Medicine and Allied</p>
        <h1 className="dsp-title">Which systems do you want to practise?</h1>
        <p className="dsp-lead">Pick one or more. Every question is free and fully explained.</p>

        <div className="dsp-tools">
          <span>
            {chosen.length} of {systems.length} selected
          </span>
          <button
            type="button"
            className="dsp-link"
            onClick={() => setSelected(new Set(allChosen ? [] : systems.map((s) => s.id)))}
          >
            {allChosen ? "Clear all" : "Select all"}
          </button>
        </div>

        <div className="dsp-grid" role="group" aria-label="Systems">
          {systems.map((s) => {
            const on = selected.has(s.id);
            return (
              <button
                key={s.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                className={`dsp-item ${on ? "is-on" : ""}`}
                onClick={() => toggle(s.id)}
              >
                <span className="dsp-box" aria-hidden>
                  {on ? <Check size={14} strokeWidth={3} /> : null}
                </span>
                <span className="dsp-name">{s.name}</span>
                <span className="dsp-count">{questions(s.questionCount)}</span>
              </button>
            );
          })}
        </div>

        <div className="dsp-foot">
          <button
            type="button"
            className="dsp-start"
            disabled={!count || starting}
            onClick={() => onStart(chosen.map((s) => s.id))}
          >
            {starting
              ? "Loading questions…"
              : count
                ? `Start ${questions(count)}`
                : "Select a system to start"}
            {count && !starting ? <ArrowRight size={17} /> : null}
          </button>
        </div>
      </div>
    </div>
  );
}
