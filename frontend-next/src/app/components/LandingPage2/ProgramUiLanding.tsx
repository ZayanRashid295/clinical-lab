"use client";

import { useState } from "react";
import { useRouter } from "next/router";
import {
  BookOpen,
  Bookmark,
  FileText,
  RefreshCw,
  SlidersHorizontal,
  Stethoscope,
  Timer,
} from "lucide-react";
import {
  CATEGORIES,
  PROGRAMS,
  PROGRAM_FAQS,
  PROGRAM_STEPS,
  SAMPLE_QUESTIONS,
  SUBJECT_SCORES,
  programReviews,
  type ExamProduct,
  type ExamTrack,
} from "./landing-v2-data";
import {
  AnalyticsPreview,
  CtaBand,
  DiagramPreview,
  FaqSection,
  FeatureGrid,
  FeatureRow,
  LinkCard,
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
  },
  jcat: {
    image: "/images/landing-v2/program-ui/jcat-hero.png",
    title: (
      <>
        Master Clinical Thinking. <span>Ace the MDMS</span>
      </>
    ),
    rating: "Rated 4.8/5 by more than 900 MDMS candidates for explanation quality and realism.",
  },
};

export interface ProgramUiActions {
  isAuthenticated: boolean;
  primaryCtaLabel: string;
  onLogin: () => void;
  onBeginPrep: () => void;
  onNavigateToProgram: (program: ExamTrack, product?: ExamProduct) => void;
}

/** The FCPS-1 and MDMS pages. */
export function ProgramUiLanding({
  track,
  actions,
}: {
  track: ExamTrack;
  actions: ProgramUiActions;
}) {
  const p = PROGRAMS[track];
  const category = CATEGORIES[track];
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
      footerBlurb="Postgraduate medical examination preparation for FCPS-1 and MDMS. Every option explained. Built for clinical excellence."
      footerBottomNote="Trusted for FCPS-1 & MDMS Preparation · Pakistan"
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
        <img src={page.image} alt="" />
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
        <SectionHead kicker="Inside the question bank" title={p.qbankHeading} lead={p.qbankText} />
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
          <AnalyticsPreview scores={SUBJECT_SCORES[track]} />
        </FeatureRow>
        <FeatureRow
          title="Visual explanations, not walls of text"
          body="Labeled diagrams sit right inside the explanation, so complex concepts are easier to picture and easier to retain."
        >
          <DiagramPreview />
        </FeatureRow>
      </ProductSection>

      <ProductSection id="products" label={`${p.badge} products`} tint>
        <div className="ps-row">
          <SectionHead
            kicker="Products"
            title={`Choose your ${p.badge} product`}
            lead={category.heroSubtitle}
          />
          <div className="ps-grid">
            {category.products.map((product) => (
              <LinkCard
                key={product.slug}
                icon={Stethoscope}
                title={product.label}
                body={product.blurb}
                points={["Every option explained", "Timed and tutor modes", "Live analytics"]}
                cta={`Explore ${product.label}`}
                onClick={() => actions.onNavigateToProgram(track, product.slug)}
              />
            ))}
          </div>
        </div>
      </ProductSection>

      <ProductSection id="built-in" label="Included with every question">
        <SectionHead
          kicker="Built into every question"
          title="Everything included, every time you practice"
          lead={`No add-ons, no separate purchases — every question in the ${p.badge} QBank ships with the same depth of support.`}
        />
        <FeatureGrid items={FEATURES} columns={3} />
      </ProductSection>

      <ProductSection id="how-it-works" label="How it works" tint>
        <SectionHead
          kicker="Getting started"
          title="How it works"
          lead="From sign-up to exam day."
        />
        <Steps items={PROGRAM_STEPS} />
      </ProductSection>

      <ProductSection id="reviews" label="Candidate reviews">
        <RatingStars />
        <SectionHead
          kicker="From candidates"
          title={`What ${p.badge} candidates say`}
          lead={page.rating}
        />
        <Reviews items={programReviews(track)} />
      </ProductSection>

      <FaqSection kicker={`${p.badge} FAQ`} items={PROGRAM_FAQS[track]} tint />

      <CtaBand
        id="start"
        title={`${p.badge} question bank`}
        lead="Full explanations for every option."
        primary={begin}
        secondary={samples}
      />
    </LandingV2Chrome>
  );
}
