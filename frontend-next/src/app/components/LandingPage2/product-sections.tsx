"use client";

import { useId, useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown, Star, type LucideIcon } from "lucide-react";
import type { SampleQuestion, SubjectAccuracy } from "./landing-v2-data";

/** Stops "FCPS-1" from breaking after the hyphen (word joiner). */
const keepExamName = (text: string) => text.replace(/FCPS-1/g, "FCPS-\u20601");

export function SectionHead({
  kicker,
  title,
  lead,
}: {
  kicker: string;
  title: string;
  lead?: string;
}) {
  return (
    <div className="ps-head">
      <p className="ps-kicker">{kicker}</p>
      <h2>{keepExamName(title)}</h2>
      {lead ? <p className="ps-lead">{lead}</p> : null}
    </div>
  );
}

export function ProductSection({
  id,
  label,
  tint,
  children,
}: {
  id?: string;
  label: string;
  tint?: boolean;
  children: ReactNode;
}) {
  return (
    <section id={id} className={`ps-section${tint ? " ps-section--tint" : ""}`} aria-label={label}>
      <div className="ps-inner">{children}</div>
    </section>
  );
}

/** A card that opens an exam page. */
export function LinkCard({
  icon: Icon,
  kicker,
  title,
  body,
  cta,
  onClick,
}: {
  icon: LucideIcon;
  kicker: string;
  title: string;
  body: string;
  cta: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="ps-card ps-link-card" onClick={onClick}>
      <span className="ps-icon">
        <Icon size={22} aria-hidden />
      </span>
      <span className="ps-kicker">{kicker}</span>
      <h3>{title}</h3>
      <p>{body}</p>
      <span className="ps-more">
        {cta}
        <ArrowRight size={20} aria-hidden />
      </span>
    </button>
  );
}

export interface FeatureItem {
  icon: LucideIcon;
  title: string;
  body: string;
}

export function FeatureGrid({ items, columns }: { items: FeatureItem[]; columns: 3 | 4 }) {
  return (
    <div className={`ps-grid ps-grid--${columns}`}>
      {items.map(({ icon: Icon, title, body }) => (
        <article className="ps-card" key={title}>
          <span className="ps-icon">
            <Icon size={22} aria-hidden />
          </span>
          <h3>{title}</h3>
          <p>{body}</p>
        </article>
      ))}
    </div>
  );
}

export function FeatureRow({
  title,
  body,
  flip,
  children,
}: {
  title: string;
  body: string;
  flip?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`ps-row${flip ? " ps-row--flip" : ""}`}>
      <div className="ps-row-text">
        <h3>{title}</h3>
        <p>{body}</p>
      </div>
      {children}
    </div>
  );
}

/** A question with the right answer explained. */
export function QuestionPreview({ question }: { question: SampleQuestion }) {
  return (
    <div className="ps-window ps-window-body">
      <p className="ps-stem">{question.stem}</p>
      <ul className="ps-options">
        {question.options.map(({ letter, text, state, explain }) => (
          <li key={letter} className={`ps-option${state ? ` ps-option--${state}` : ""}`}>
            <span className="ps-letter">{letter}</span>
            {text}
            {explain ? <span className="ps-explain">{explain}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AnalyticsPreview({ accuracy }: { accuracy: SubjectAccuracy }) {
  return (
    <div className="ps-window">
      <div className="ps-window-bar">
        <span>Subject Accuracy</span>
        <strong>{accuracy.score}</strong>
      </div>
      <ul className="ps-bars ps-window-body">
        {accuracy.bars.map(({ label, percent, low }) => (
          <li key={label} className={low ? "is-low" : undefined}>
            <span>{label}</span>
            <div className="ps-bar-track" aria-hidden>
              <span className="ps-bar-fill" style={{ width: `${percent}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Steps({ items }: { items: Array<{ title: string; body: string }> }) {
  return (
    <ol className="ps-steps">
      {items.map(({ title, body }, index) => (
        <li className="ps-step" key={title}>
          <span className="ps-step-num" aria-hidden>
            {index + 1}
          </span>
          <h3>{title}</h3>
          <p>{body}</p>
        </li>
      ))}
    </ol>
  );
}

export interface Review {
  text: string;
  name: string;
  detail: string;
}

export function Reviews({ items }: { items: Review[] }) {
  return (
    <div className="ps-grid ps-grid--3">
      {items.map(({ text, name, detail }) => (
        <figure className="ps-card ps-review" key={name}>
          <blockquote>{text}</blockquote>
          <figcaption>
            <span className="ps-avatar" aria-hidden>
              {name
                .split(" ")
                .map((part) => part[0])
                .join("")
                .slice(0, 2)}
            </span>
            <span>
              <strong>{name}</strong>
              {detail}
            </span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function RatingStars() {
  return (
    <div className="ps-stars" aria-hidden>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star key={star} size={22} fill="currentColor" strokeWidth={0} />
      ))}
    </div>
  );
}

export function FaqSection({
  kicker,
  lead,
  items,
  tint,
}: {
  kicker: string;
  lead?: string;
  tint?: boolean;
  items: Array<{ q: string; a: string }>;
}) {
  const [open, setOpen] = useState(0);
  const baseId = useId();
  return (
    <ProductSection id="faq" label="Frequently asked questions" tint={tint}>
      <div className="ps-faq">
        <SectionHead kicker={kicker} title="Common questions" lead={lead} />
        <div>
          {items.map((item, index) => (
            <div className="ps-faq-item" key={item.q}>
              <button
                type="button"
                aria-expanded={open === index}
                aria-controls={`${baseId}-${index}`}
                onClick={() => setOpen(open === index ? -1 : index)}
              >
                {item.q}
                <ChevronDown size={22} aria-hidden />
              </button>
              <p id={`${baseId}-${index}`} hidden={open !== index}>
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </div>
    </ProductSection>
  );
}

export function CtaBand({
  id,
  kicker,
  title,
  lead,
  primary,
  secondary,
  children,
}: {
  id?: string;
  kicker: string;
  title: string;
  lead: string;
  primary: { label: string; onClick: () => void };
  secondary: { label: string; onClick: () => void };
  children?: ReactNode;
}) {
  return (
    <section id={id} className="ps-cta" aria-label="Get started">
      <div className="ps-inner">
        <span className="ps-kicker">{kicker}</span>
        <h2>{title}</h2>
        <p>{lead}</p>
        <div className="ps-actions">
          <button type="button" className="ps-btn" onClick={primary.onClick}>
            {primary.label}
          </button>
          <button type="button" className="ps-btn ps-btn--outline" onClick={secondary.onClick}>
            {secondary.label}
          </button>
        </div>
        {children}
      </div>
    </section>
  );
}
