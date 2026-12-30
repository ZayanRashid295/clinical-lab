"use client";

import { BarChart3, Brain, GraduationCap, ListChecks, Stethoscope, Timer } from "lucide-react";
import {
  CtaBand,
  FaqSection,
  FeatureGrid,
  LinkCard,
  ProductSection,
  Reviews,
  SectionHead,
  Steps,
  type FeatureItem,
  type Review,
} from "./product-sections";
import { CATEGORIES, type ExamTrack } from "./landing-v2-data";

const PILLARS: FeatureItem[] = [
  {
    icon: Timer,
    title: "Built for High-Stakes Exams",
    body: "Content matches real exam difficulty and format — so every practice session feels like the real thing, not a warm-up.",
  },
  {
    icon: ListChecks,
    title: "Every Option Explained",
    body: "Each question breaks down every choice — correct and incorrect — so you build understanding, not memorisation.",
  },
  {
    icon: Brain,
    title: "Reasoning Over Rote Learning",
    body: "Scenario-based questions train you to think through problems — the skill that separates top scorers from the rest.",
  },
  {
    icon: BarChart3,
    title: "Analytics That Show the Gap",
    body: "Live dashboards reveal exactly where you're strong, where you're slipping, and what to tackle before exam day.",
  },
];

const STEPS = [
  {
    title: "Create Your Account",
    body: "Register and set up your study profile in under a minute.",
  },
  {
    title: "Practice Questions",
    body: "Work through scenario-based questions with every option explained at real exam difficulty.",
  },
  {
    title: "Review Explanations",
    body: "Study the reasoning behind every correct and incorrect answer until the logic sticks.",
  },
  {
    title: "Track Your Progress",
    body: "Use live dashboards to find weak spots, measure improvement, and focus where it matters.",
  },
];

const REVIEWS: Review[] = [
  {
    text: "The every-option-explained approach changed how I study. I finally understand why wrong answers are wrong — not just which bubble to fill.",
    name: "Ayesha K.",
    detail: "Exam Candidate",
  },
  {
    text: "The question bank feels exactly like the real test. My confidence shot up after just a few weeks of daily practice.",
    name: "Hassan R.",
    detail: "Advanced Learner",
  },
  {
    text: "Analytics showed me my weakest subjects in the first week. I focused there and saw a measurable score jump within a month.",
    name: "Fatima N.",
    detail: "Dedicated Prep Student",
  },
];

const FAQ_DATA = [
  {
    q: "What is UScorly?",
    a: "UScorly is an AI-powered exam preparation platform. We combine scenario-based question banks with full option-level explanations and performance analytics — so you understand the material, not just the answers.",
  },
  {
    q: "What does 'Every Option Explained' mean?",
    a: "For every question, we explain not only the correct answer but each incorrect option as well. You learn why something is wrong — not just what to pick.",
  },
  {
    q: "How many questions are available?",
    a: "Our question banks contain over 3,000 fully explained questions, all set at exam-level difficulty and organised by subject and topic.",
  },
  {
    q: "Is a free trial available?",
    a: "Yes. You can access a curated selection of sample questions at no cost before committing to a full subscription plan.",
  },
  {
    q: "What does the performance analytics feature include?",
    a: "Analytics include subject-wise breakdowns, time-per-question tracking, and improvement trends across sessions — giving you a clear, actionable picture of your progress.",
  },
];

const TRACK_ICONS = { fcps: Stethoscope, jcat: GraduationCap };

export interface MedPrepCinematicBodyProps {
  onStartTrial: () => void;
  onScrollToHowItWorks: () => void;
  onNavigateToCategory: (category: ExamTrack) => void;
  isAuthenticated: boolean;
}

export function MedPrepCinematicBody({
  onStartTrial,
  onScrollToHowItWorks,
  onNavigateToCategory,
  isAuthenticated,
}: MedPrepCinematicBodyProps) {
  return (
    <>
      <ProductSection id="categories" label="Exam categories">
        <SectionHead
          kicker="Choose Your Path"
          title="Prep Tracks Built for High-Stakes Exams"
          lead="Open a category to explore product suites designed for your exam."
        />
        <div className="ps-grid ps-grid--2">
          {(Object.keys(CATEGORIES) as ExamTrack[]).map((id) => {
            const category = CATEGORIES[id];
            return (
              <LinkCard
                key={id}
                icon={TRACK_ICONS[id]}
                kicker="Category"
                title={category.label}
                body={category.landingBlurb}
                cta={`Explore ${category.label}`}
                onClick={() => onNavigateToCategory(id)}
              />
            );
          })}
        </div>
      </ProductSection>

      <ProductSection id="why-us" label="What sets UScorly apart" tint>
        <SectionHead
          kicker="Our Distinction"
          title="What Sets UScorly Apart"
          lead="Four reasons learners switch — and stay."
        />
        <FeatureGrid items={PILLARS} columns={4} />
      </ProductSection>

      <ProductSection id="how-it-works" label="How UScorly works">
        <SectionHead
          kicker="Preparation Workflow"
          title="How UScorly Works"
          lead="Four steps from sign-up to exam-day confidence."
        />
        <Steps items={STEPS} />
      </ProductSection>

      <ProductSection label="Testimonials" tint>
        <SectionHead
          kicker="Testimonials"
          title="Trusted by Serious Learners"
          lead="Real results from people who stopped guessing and started comprehending."
        />
        <Reviews items={REVIEWS} />
      </ProductSection>

      <FaqSection
        kicker="Frequently Asked Questions"
        lead="Answers to the questions learners ask most before they start preparing."
        items={FAQ_DATA}
      />

      <CtaBand
        id="pricing"
        kicker="Ready when you are"
        title="Your Next Score Starts Here"
        lead="Join thousands of learners who prep with clarity — not chaos."
        primary={{
          label: isAuthenticated ? "Open question bank" : "Create your account",
          onClick: onStartTrial,
        }}
        secondary={{ label: "See how it works", onClick: onScrollToHowItWorks }}
      />
    </>
  );
}
