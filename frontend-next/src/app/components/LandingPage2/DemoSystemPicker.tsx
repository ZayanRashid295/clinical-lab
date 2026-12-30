"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import type { DemoSystem, DemoTopic } from "./landing-demo-lead";

const CSS = `
  .dsp { height: 100%; min-height: 0; overflow: hidden; color: var(--mkt-text); background: var(--mkt-bg); }
  .dsp-track { display: flex; width: 200%; height: 100%; transition: transform .35s ease; }
  .dsp-track.is-topics { transform: translateX(-50%); }
  .dsp-panel { width: 50%; height: 100%; overflow-y: auto; padding: 32px 20px; transition: visibility .35s; }
  .dsp-panel.is-hidden { visibility: hidden; }
  @media (prefers-reduced-motion: reduce) { .dsp-track, .dsp-panel { transition: none; } }
  .dsp-inner { width: min(860px, 100%); margin: 0 auto; }
  .dsp-eyebrow { margin: 0 0 6px; font-size: 13px; font-weight: 600; color: var(--mkt-accent); }
  .dsp-title { margin: 0; font-size: clamp(1.5rem, 3.4vw, 2rem); font-weight: 700; line-height: 1.2; letter-spacing: -0.02em; color: var(--mkt-text); }
  .dsp-title:focus { outline: none; }
  .dsp-lead { margin: 8px 0 0; font-size: 15px; line-height: 1.55; color: var(--mkt-text-muted); }
  .dsp-tools { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 24px 0 10px; font-size: 13.5px; color: var(--mkt-text-muted); }
  .dsp-link { appearance: none; border: 0; background: none; padding: 6px 0; font: inherit; font-weight: 600; color: var(--mkt-accent); cursor: pointer; }
  .dsp-link:hover { text-decoration: underline; }
  .dsp-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
  @media (min-width: 640px) { .dsp-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .dsp-group { margin: 20px 0 10px; font-size: 15px; font-weight: 700; color: var(--mkt-text); }
  .dsp-item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 14px; text-align: left; font: inherit; color: var(--mkt-text); cursor: pointer;
              border: 1px solid var(--mkt-border); border-radius: 12px; background: var(--mkt-bg-elevated); transition: border-color .15s, background .15s; }
  .dsp-item:hover { border-color: color-mix(in srgb, var(--mkt-accent) 50%, var(--mkt-border)); }
  .dsp-item.is-on { border-color: var(--mkt-accent); background: color-mix(in srgb, var(--mkt-accent) 7%, var(--mkt-bg-elevated)); }
  .dsp-box { flex: none; width: 20px; height: 20px; border-radius: 6px; display: grid; place-items: center; color: #fff; border: 1.5px solid var(--mkt-border); }
  .dsp-item.is-on .dsp-box { border-color: var(--mkt-accent); background: var(--mkt-accent); }
  .dsp-name { flex: 1; min-width: 0; font-size: 14.5px; font-weight: 600; line-height: 1.35; }
  .dsp-count { flex: none; font-size: 13px; color: var(--mkt-text-muted); font-variant-numeric: tabular-nums; }
  .dsp-foot { display: flex; gap: 10px; position: sticky; bottom: -32px; margin-top: 12px; padding: 14px 0 32px; background: var(--mkt-bg); }
  .dsp-start { appearance: none; width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 13px 22px; font: inherit; font-size: 15px; font-weight: 600;
               border: 0; border-radius: 12px; color: #fff; background: var(--mkt-accent); cursor: pointer; transition: background .15s, opacity .15s; }
  @media (min-width: 640px) { .dsp-start { width: auto; } }
  .dsp-back { appearance: none; flex: none; display: inline-flex; align-items: center; gap: 8px; padding: 12px 18px; font: inherit; font-size: 15px; font-weight: 600;
              border: 1px solid var(--mkt-border); border-radius: 12px; color: var(--mkt-text); background: var(--mkt-bg-elevated); cursor: pointer; }
  .dsp-back:hover { border-color: color-mix(in srgb, var(--mkt-accent) 50%, var(--mkt-border)); }
  .dsp-start:hover:not(:disabled) { background: var(--mkt-accent-hover); }
  .dsp-start:disabled { opacity: .5; cursor: not-allowed; }
  .dsp button:focus-visible { outline: 2px solid var(--mkt-accent); outline-offset: 2px; }
`;

const questions = (n: number) => `${n} ${n === 1 ? "question" : "questions"}`;

function toggled(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

function Options({
  label,
  items,
  selected,
  onToggle,
}: {
  label: string;
  items: DemoTopic[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="dsp-grid" role="group" aria-label={label}>
      {items.map((item) => {
        const on = selected.has(item.id);
        return (
          <button
            key={item.id}
            type="button"
            role="checkbox"
            aria-checked={on}
            className={`dsp-item ${on ? "is-on" : ""}`}
            onClick={() => onToggle(item.id)}
          >
            <span className="dsp-box" aria-hidden>
              {on ? <Check size={14} strokeWidth={3} /> : null}
            </span>
            <span className="dsp-name">{item.name}</span>
            <span className="dsp-count">{questions(item.questionCount)}</span>
          </button>
        );
      })}
    </div>
  );
}

function Tools({ chosen, total, onAll }: { chosen: number; total: number; onAll: (all: boolean) => void }) {
  const allChosen = chosen === total;
  return (
    <div className="dsp-tools">
      <span>
        {chosen} of {total} selected
      </span>
      <button type="button" className="dsp-link" onClick={() => onAll(!allChosen)}>
        {allChosen ? "Clear all" : "Select all"}
      </button>
    </div>
  );
}

/** Start of the free sample: choose systems, then slide on to the topics inside them. */
export function DemoSystemPicker({
  trackLabel,
  systems,
  initialSystems,
  initialTopics,
  starting,
  onStart,
}: {
  trackLabel: string;
  systems: DemoSystem[];
  initialSystems: string[];
  initialTopics: string[];
  starting: boolean;
  onStart: (systemIds: string[], topicIds: string[]) => void;
}) {
  const [step, setStep] = useState<"systems" | "topics">("systems");
  const [systemIds, setSystemIds] = useState(() => new Set(initialSystems));
  const [topicIds, setTopicIds] = useState(() => new Set(initialTopics));
  const systemsTitle = useRef<HTMLHeadingElement>(null);
  const topicsTitle = useRef<HTMLHeadingElement>(null);
  const topicsPanel = useRef<HTMLElement>(null);
  const onTopics = step === "topics";

  const chosenSystems = systems.filter((s) => systemIds.has(s.id));
  const topics = chosenSystems.flatMap((s) => s.topics);
  const chosenTopics = topics.filter((t) => topicIds.has(t.id));
  const count = chosenTopics.reduce((sum, t) => sum + t.questionCount, 0);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (onTopics) topicsPanel.current?.scrollTo({ top: 0 });
    (onTopics ? topicsTitle : systemsTitle).current?.focus({ preventScroll: true });
  }, [onTopics]);

  return (
    <div className="dsp">
      <style>{CSS}</style>
      <div className={`dsp-track ${onTopics ? "is-topics" : ""}`}>
        <section className={`dsp-panel ${onTopics ? "is-hidden" : ""}`} aria-hidden={onTopics}>
          <div className="dsp-inner">
            <p className="dsp-eyebrow">{trackLabel} · Medicine and Allied</p>
            <h1 className="dsp-title" ref={systemsTitle} tabIndex={-1}>
              Which systems do you want to practise?
            </h1>
            <p className="dsp-lead">Pick one or more. Every question is free and fully explained.</p>
            <Tools
              chosen={chosenSystems.length}
              total={systems.length}
              onAll={(all) => setSystemIds(new Set(all ? systems.map((s) => s.id) : []))}
            />
            <Options
              label="Systems"
              items={systems}
              selected={systemIds}
              onToggle={(id) => setSystemIds((prev) => toggled(prev, id))}
            />
            <div className="dsp-foot">
              <button
                type="button"
                className="dsp-start"
                disabled={!chosenSystems.length}
                onClick={() => setStep("topics")}
              >
                {chosenSystems.length ? "Next" : "Select a system to continue"}
                {chosenSystems.length ? <ArrowRight size={17} /> : null}
              </button>
            </div>
          </div>
        </section>

        <section className={`dsp-panel ${onTopics ? "" : "is-hidden"}`} aria-hidden={!onTopics} ref={topicsPanel}>
          <div className="dsp-inner">
            <p className="dsp-eyebrow">{trackLabel} · Medicine and Allied</p>
            <h1 className="dsp-title" ref={topicsTitle} tabIndex={-1}>
              Which topics do you want to practise?
            </h1>
            <p className="dsp-lead">These are the topics with free questions in the systems you chose.</p>
            <Tools
              chosen={chosenTopics.length}
              total={topics.length}
              onAll={(all) => setTopicIds(new Set(all ? topics.map((t) => t.id) : []))}
            />
            {chosenSystems.map((system) => (
              <div key={system.id}>
                <h2 className="dsp-group">{system.name}</h2>
                <Options
                  label={`Topics in ${system.name}`}
                  items={system.topics}
                  selected={topicIds}
                  onToggle={(id) => setTopicIds((prev) => toggled(prev, id))}
                />
              </div>
            ))}
            <div className="dsp-foot">
              <button type="button" className="dsp-back" onClick={() => setStep("systems")}>
                <ArrowLeft size={17} /> Systems
              </button>
              <button
                type="button"
                className="dsp-start"
                disabled={!count || starting}
                onClick={() =>
                  onStart(
                    chosenSystems.filter((s) => s.topics.some((t) => topicIds.has(t.id))).map((s) => s.id),
                    chosenTopics.map((t) => t.id),
                  )
                }
              >
                {starting ? "Loading questions…" : count ? `Start ${questions(count)}` : "Select a topic to start"}
                {count && !starting ? <ArrowRight size={17} /> : null}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
