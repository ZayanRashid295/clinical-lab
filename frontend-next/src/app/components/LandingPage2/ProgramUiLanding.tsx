"use client";

import { useState } from "react";
import { useRouter } from "next/router";
import { BookOpen, Bookmark, FileText, RefreshCw, SlidersHorizontal, Timer } from "lucide-react";
import {
  PROGRAMS,
  PROGRAM_FAQS,
  PROGRAM_STEPS,
  SAMPLE_QUESTIONS,
  SUBJECT_ACCURACY,
  programReviews,
  type ExamProduct,
  type ExamTrack,
} from "./landing-v2-data";
import {
  AnalyticsPreview,
  CtaBand,
  FaqSection,
  FeatureGrid,
  FeatureRow,
  ProductSection,
  QuestionPreview,
  RatingStars,
  Reviews,
  SectionHead,
  Steps,
  type FeatureItem,
} from "./product-sections";
import { DemoModal } from "./landing-v2-program-ui";
import { LandingV2Chrome } from "./landing-v2-chrome";
import { demoPackForTrack } from "./landing-demo-lead";

const FEATURES: FeatureItem[] = [
  {
    icon: SlidersHorizontal,
    title: "Build Custom Tests",
    body: "Filter by subject, difficulty, or question status to build a block that targets exactly what you need.",
  },
  {
    icon: Bookmark,
    title: "Bookmark & Review",
    body: "Flag questions as you go and pull every flagged item into one review set before your next session.",
  },
  {
    icon: Timer,
    title: "Timed & Tutor Modes",
    body: "Switch between exam-timed blocks and a relaxed tutor mode that reveals explanations as you go.",
  },
  {
    icon: BookOpen,
    title: "Reference-Backed Answers",
    body: "Explanations are grounded in standard clinical references, so what you're reading holds up under scrutiny.",
  },
  {
    icon: FileText,
    title: "Full Syllabus Coverage",
    body: "Every subject and topic in the official syllabus is represented, so nothing catches you by surprise.",
  },
  {
    icon: RefreshCw,
    title: "Regularly Updated Content",
    body: "Refreshed each cycle to stay aligned with the current exam pattern and syllabus.",
  },
];

const PAGE = {
  fcps: {
    image: "/images/landing-v2/program-ui/fcps-hero.png",
    title: (
      <>
        FCPS-1, Where Clinical Reasoning <span>Meets Exam Success</span>
      </>
    ),
    rating: "Rated 4.9/5 by more than 1,200 FCPS-1 candidates for explanation quality and realism.",
    diagramText:
      "Labeled diagrams sit right inside the explanation, with each numbered callout matched to a line of reasoning — so complex clinical concepts are easier to picture and easier to retain.",
  },
  jcat: {
    image: "/images/landing-v2/program-ui/jcat-hero.png",
    title: (
      <>
        Master Clinical Thinking. <span>Ace the MDMS-1</span>
      </>
    ),
    rating: "Rated 4.8/5 by more than 900 MDMS-1 candidates for explanation quality and realism.",
    diagramText:
      "Labeled diagrams sit right inside the explanation, so complex concepts are easier to picture and easier to retain.",
  },
};

export interface ProgramUiActions {
  isAuthenticated: boolean;
  primaryCtaLabel: string;
  onLogin: () => void;
  onBeginPrep: () => void;
  onNavigateToProgram: (program: ExamTrack, product?: ExamProduct) => void;
}

/** The FCPS-1 and MDMS-1 pages. */
export function ProgramUiLanding({
  track,
  actions,
}: {
  track: ExamTrack;
  actions: ProgramUiActions;
}) {
  const p = PROGRAMS[track];
  const page = PAGE[track];
  const router = useRouter();
  const [demoOpen, setDemoOpen] = useState(false);

  const begin = { label: `Begin ${p.badge} Preparation`, onClick: actions.onBeginPrep };
  const samples = { label: "View sample questions", onClick: () => setDemoOpen(true) };

  return (
    <LandingV2Chrome
      activePage={track}
      actions={actions}
      cinematicNav
      footerBlurb="Postgraduate medical examination preparation for FCPS-1 and MDMS-1. Every option explained. Built for clinical excellence."
      footerBottomNote="Trusted for FCPS-1 & MDMS-1 Preparation · Pakistan"
    >
      {demoOpen ? (
        <div className="lp-program">
          <DemoModal
            badge={p.badge}
            pack={demoPackForTrack(track)}
            onClose={() => setDemoOpen(false)}
            onUnlocked={(result) => {
              void router.push(result.samplePath);
            }}
          />
        </div>
      ) : null}

      <section className="ps-banner" aria-label={`${p.badge} exam preparation`}>
        <img src={page.image} alt={`Doctors preparing for the ${p.badge} examination`} />
        <div className="ps-inner">
          <p className="ps-kicker">{p.badge}</p>
          <h1>{page.title}</h1>
          <p className="ps-lead">{p.heroSubtitle}</p>
          <div className="ps-actions">
            <button type="button" className="ps-btn" onClick={begin.onClick}>
              {begin.label}
            </button>
            <button type="button" className="ps-btn ps-btn--outline" onClick={samples.onClick}>
              {samples.label}
            </button>
          </div>
        </div>
      </section>

      <div className="ps-stats">
        <dl className="ps-inner">
          {p.stats.map((stat) => (
            <div key={stat.label}>
              <dt>{stat.label}</dt>
              <dd>{stat.num}</dd>
            </div>
          ))}
        </dl>
      </div>

      <ProductSection id="inside" label="Question bank overview">
        <SectionHead kicker="Inside The Question Bank" title={p.qbankHeading} lead={p.qbankText} />
        <FeatureRow
          title="Practice like it's exam day"
          body={`Timed blocks that mirror the real ${p.badge} screen, paired with a full walkthrough of every option — not just an answer key — so the reasoning behind each choice actually sticks.`}
        >
          <QuestionPreview question={SAMPLE_QUESTIONS[track]} />
        </FeatureRow>
        <FeatureRow
          flip
          title="Know exactly where you stand"
          body="Live analytics break your accuracy and timing down by subject, so your final weeks of prep go to the topics that will actually move your score."
        >
          <AnalyticsPreview accuracy={SUBJECT_ACCURACY[track]} />
        </FeatureRow>
        <FeatureRow title="Visual explanations, not walls of text" body={page.diagramText}>
          <figure className="ps-window ps-figure">
            <img
              src="/images/landing-v2/program-ui/labeled-diagram.jpeg"
              alt="Sample labeled clinical diagram"
              loading="lazy"
            />
          </figure>
        </FeatureRow>
      </ProductSection>

      <ProductSection id="built-in" label="Included with every question" tint>
        <SectionHead
          kicker="Built Into Every Question"
          title="Everything included, every time you practice"
          lead={`No add-ons, no separate purchases — every question in the ${p.badge} QBank ships with the same depth of support.`}
        />
        <div className="ps-included">
          <span>Included With Every Question</span>
          <strong>3,000+ Questions</strong>
        </div>
        <FeatureGrid items={FEATURES} columns={3} />
      </ProductSection>

      <ProductSection id="how-it-works" label="How it works">
        <SectionHead
          kicker="Getting Started"
          title="How it works"
          lead="From sign-up to exam day."
        />
        <Steps items={PROGRAM_STEPS} />
      </ProductSection>

      <ProductSection id="reviews" label="Candidate reviews" tint>
        <RatingStars />
        <SectionHead
          kicker="From Candidates"
          title={`What ${p.badge} candidates say`}
          lead={page.rating}
        />
        <Reviews items={programReviews(track)} />
      </ProductSection>

      <FaqSection kicker={`${p.badge} FAQ`} items={PROGRAM_FAQS[track]} />

      <CtaBand
        id="start"
        kicker="Start Preparing"
        title={`${p.badge} question bank`}
        lead="Full explanations for every option."
        primary={begin}
        secondary={samples}
      >
        <ul className="ps-pills">
          <li>3,000+ Questions</li>
          <li>100% Options Explained</li>
          <li>Live Analytics</li>
        </ul>
      </CtaBand>
    </LandingV2Chrome>
  );
}
