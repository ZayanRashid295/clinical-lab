"use client";

import { useId, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Star,
  Target,
  ZoomIn,
  type LucideIcon,
} from "lucide-react";
import { LandingImageLightbox } from "./landing-v2-image-lightbox";
import type { SampleQuestion, SubjectScore } from "./landing-v2-data";

const DIAGRAM = {
  src: "/images/landing-v2/shared/heart-failure-diagram.jpg",
  alt: "Labelled diagram that explains heart failure with preserved ejection fraction",
};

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

/** A card that opens an exam or product page. */
export function LinkCard({
  icon: Icon,
  title,
  body,
  points,
  cta,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  points: string[];
  cta: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="ps-card ps-link-card" onClick={onClick}>
      <span className="ps-icon">
        <Icon size={22} aria-hidden />
      </span>
      <h3>{title}</h3>
      <p>{body}</p>
      <ul className="ps-checks">
        {points.map((point) => (
          <li key={point}>
            <Check size={20} aria-hidden />
            {point}
          </li>
        ))}
      </ul>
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

/** During a timed test only the student's choice is marked, not the right answer. */
function QuestionPart({ question, answered }: { question: SampleQuestion; answered?: boolean }) {
  return (
    <div className="ps-window-body">
      <p className="ps-stem">{question.stem}</p>
      <ul className="ps-options">
        {question.options.map(({ letter, text, correct }) => (
          <li key={letter} className={`ps-option${correct ? (answered ? " ps-option--correct" : " ps-option--chosen") : ""}`}>
            <span className="ps-letter">{letter}</span>
            {text}
            {correct && answered ? <Check size={20} aria-label="Correct answer" /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A question as students see it; `explained` adds the explanation beside the options. */
export function QuestionPreview({
  question,
  explained,
}: {
  question: SampleQuestion;
  explained?: boolean;
}) {
  return (
    <div className="ps-window">
      <div className="ps-window-bar">
        <span>Sample question</span>
        <span>
          <Clock size={18} aria-hidden />
          {explained ? "Tutor mode" : "Timed mode"}
        </span>
      </div>
      {explained ? (
        <div className="ps-split">
          <QuestionPart question={question} answered />
          <div className="ps-window-body">
            <p className="ps-window-title">Explanation</p>
            <ul className="ps-reasons">
              {question.options.map(({ letter, text, correct, why }) => (
                <li key={letter} className={correct ? "is-correct" : undefined}>
                  <strong>
                    {letter}. {text} <em>({correct ? "Correct" : "Incorrect"})</em>
                  </strong>
                  {why}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <QuestionPart question={question} />
      )}
    </div>
  );
}

export function AnalyticsPreview({ scores }: { scores: SubjectScore[] }) {
  const weakest = scores.reduce((low, score) => (score.percent < low.percent ? score : low));
  return (
    <div className="ps-window">
      <div className="ps-window-bar">
        <span>Accuracy by subject</span>
        <span>Example report</span>
      </div>
      <div className="ps-window-body">
        <ul className="ps-bars">
          {scores.map((score) => (
            <li key={score.label} className={score === weakest ? "is-low" : undefined}>
              <div className="ps-bar-label">
                <span>{score.label}</span>
                <strong>{score.percent}%</strong>
              </div>
              <div className="ps-bar-track" aria-hidden>
                <span className="ps-bar-fill" style={{ width: `${score.percent}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="ps-note">
          <Target size={20} aria-hidden />
          Focus next on {weakest.label}
        </p>
      </div>
    </div>
  );
}

const BUILDER_FIELDS = [
  { label: "Mode", options: ["Timed", "Tutor"], on: ["Tutor"] },
  {
    label: "Systems",
    options: ["Cardiology", "Respiratory", "Endocrinology", "Gastroenterology"],
    on: ["Cardiology", "Respiratory"],
  },
  { label: "Questions", options: ["Unused", "Incorrect", "Flagged"], on: ["Unused"] },
];

export function BuilderPreview() {
  return (
    <div className="ps-window">
      <div className="ps-window-bar">
        <span>Create a test</span>
        <span>Example</span>
      </div>
      <div className="ps-window-body">
        {BUILDER_FIELDS.map(({ label, options, on }) => (
          <div className="ps-field" key={label}>
            <span className="ps-field-label">{label}</span>
            <div className="ps-chips">
              {options.map((option) => (
                <span
                  key={option}
                  className={`ps-chip${on.includes(option) ? " ps-chip--on" : ""}`}
                >
                  {on.includes(option) ? <Check size={18} aria-hidden /> : null}
                  {option}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DiagramPreview() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="ps-diagram"
        aria-label="Open the full diagram"
        onClick={() => setOpen(true)}
      >
        <img src={DIAGRAM.src} alt={DIAGRAM.alt} loading="lazy" />
        <span>
          <ZoomIn size={18} aria-hidden />
          View full diagram
        </span>
      </button>
      <LandingImageLightbox open={open} onOpenChange={setOpen} images={[DIAGRAM]} index={0} />
    </>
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
  title,
  lead,
  primary,
  secondary,
  children,
}: {
  id?: string;
  title: string;
  lead: string;
  primary: { label: string; onClick: () => void };
  secondary: { label: string; onClick: () => void };
  children?: ReactNode;
}) {
  return (
    <section id={id} className="ps-cta" aria-label="Get started">
      <div className="ps-inner">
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
