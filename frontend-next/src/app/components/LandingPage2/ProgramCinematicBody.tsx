"use client";

import {
  AnalyticsPreview,
  BuilderPreview,
  CtaBand,
  DiagramPreview,
  FaqSection,
  FeatureRow,
  ProductSection,
  QuestionPreview,
  Reviews,
  SectionHead,
  Steps,
} from "./product-sections";
import {
  MEDICINE_PRODUCT_COPY,
  PROGRAM_STEPS,
  SAMPLE_QUESTIONS,
  SUBJECT_SCORES,
  programReviews,
  type ExamTrack,
} from "./landing-v2-data";

export interface ProgramCinematicBodyProps {
  track: ExamTrack;
  onBeginPrep: () => void;
  onOpenDemo: () => void;
  onExploreOther: () => void;
  otherTrackLabel: string;
}

export function ProgramCinematicBody({
  track,
  onBeginPrep,
  onOpenDemo,
  onExploreOther,
  otherTrackLabel,
}: ProgramCinematicBodyProps) {
  const copy = MEDICINE_PRODUCT_COPY[track];
  const isJcat = track === "jcat";
  const [, , visuals] = copy.resources;

  return (
    <>
      <ProductSection id="qbank" label="Question bank overview">
        <SectionHead
          kicker="Inside the question bank"
          title={copy.qbankHeading}
          lead={
            isJcat
              ? "Work through realistic case-based questions that mirror the way Medicine and Allied problems are framed, then turn each attempt into a clearer revision plan."
              : copy.qbankText
          }
        />
        <QuestionPreview question={SAMPLE_QUESTIONS[track]} explained />
      </ProductSection>

      <ProductSection label="Study resources" tint>
        <SectionHead
          kicker="Study resources"
          title={copy.resourcesHeading}
          lead={
            isJcat
              ? "Use the built-in resources to close weak spots quickly, strengthen clinical judgment, and turn reading into focused practice."
              : "Fill in knowledge gaps and sharpen your clinical reasoning as you build toward exam day."
          }
        />
        <FeatureRow title={visuals.title} body={visuals.desc}>
          <DiagramPreview />
        </FeatureRow>
        <FeatureRow
          flip
          title="Build the test you need"
          body="Choose timed or tutor mode, pick your systems, and practise new, incorrect or flagged questions."
        >
          <BuilderPreview />
        </FeatureRow>
        <FeatureRow
          title="Know exactly where you stand"
          body="Live analytics break down your accuracy and timing by subject, so you always know exactly where to focus next."
        >
          <AnalyticsPreview scores={SUBJECT_SCORES[track]} />
        </FeatureRow>
      </ProductSection>

      <ProductSection id="how-it-works" label="How it works">
        <SectionHead
          kicker="Getting started"
          title="How it works"
          lead={
            isJcat
              ? "Move from setup to exam readiness without losing momentum or focus."
              : "From sign-up to exam day."
          }
        />
        <Steps items={PROGRAM_STEPS} />
      </ProductSection>

      <ProductSection label="Candidate testimonials" tint>
        <SectionHead kicker="From candidates" title="What Medicine and Allied candidates say" />
        <Reviews items={programReviews(track)} />
      </ProductSection>

      <FaqSection kicker="Medicine and Allied FAQ" items={copy.faqs} />

      <CtaBand
        title="Medicine and Allied question bank"
        lead={
          isJcat
            ? "Build confidence through detailed explanations and practice that feels close to the real exam experience."
            : "Full explanations for every option."
        }
        primary={{ label: "Begin Medicine and Allied Preparation", onClick: onBeginPrep }}
        secondary={{ label: "View sample questions", onClick: onOpenDemo }}
      >
        <button type="button" className="ps-text-btn" onClick={onExploreOther}>
          Explore {otherTrackLabel}
        </button>
      </CtaBand>
    </>
  );
}
