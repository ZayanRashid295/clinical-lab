"use client";

import { CinematicQBankCarousel } from "./CinematicQBankCarousel";
import { CinematicResourceGrid } from "./CinematicResourceGrid";
import {
  CtaBand,
  FaqSection,
  ProductSection,
  Reviews,
  SectionHead,
  Steps,
} from "./product-sections";
import {
  MEDICINE_PRODUCT_COPY,
  PROGRAM_STEPS,
  PROGRAM_QBANK_CAROUSEL,
  PROGRAM_RESOURCE_IMAGES,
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

  return (
    <>
      <ProductSection id="qbank" label="Question bank overview">
        <SectionHead
          kicker="Inside The Question Bank"
          title={copy.qbankHeading}
          lead={
            isJcat
              ? "Work through realistic case-based questions that mirror the way Medicine and Allied problems are framed, then turn each attempt into a clearer revision plan."
              : copy.qbankText
          }
        />
        <CinematicQBankCarousel images={PROGRAM_QBANK_CAROUSEL} />
      </ProductSection>

      <ProductSection label="Study resources" tint>
        <SectionHead
          kicker="Study Resources"
          title={copy.resourcesHeading}
          lead={
            isJcat
              ? "Use the built-in resources to close weak spots quickly, strengthen clinical judgment, and turn reading into focused practice."
              : "Fill in knowledge gaps and sharpen your clinical reasoning as you build toward exam day."
          }
        />
        <CinematicResourceGrid
          items={copy.resources.map((item, index) => ({
            title: item.title,
            desc: item.desc,
            img: PROGRAM_RESOURCE_IMAGES[index],
            alt: item.title,
          }))}
        />
      </ProductSection>

      <ProductSection id="how-it-works" label="How it works">
        <SectionHead
          kicker="Getting Started"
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
        <SectionHead kicker="From Candidates" title="What Medicine and Allied candidates say" />
        <Reviews items={programReviews(track)} />
      </ProductSection>

      <FaqSection kicker="Medicine and Allied FAQ" items={copy.faqs} />

      <CtaBand
        kicker="Start Preparing"
        title="Medicine and Allied question bank"
        lead={
          isJcat
            ? "Build confidence through detailed explanations and practice that feels close to the real exam experience."
            : "Full explanations for every option."
        }
        primary={{ label: "Begin Medicine and Allied Preparation", onClick: onBeginPrep }}
        secondary={{ label: "View sample questions", onClick: onOpenDemo }}
      >
        <p className="ps-also">Also preparing for {otherTrackLabel}?</p>
        <button type="button" className="ps-text-btn" onClick={onExploreOther}>
          Explore {otherTrackLabel}
        </button>
      </CtaBand>
    </>
  );
}
