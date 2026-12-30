"use client";

import { MedPrepAILanding } from "./MedPrepAILanding";
import Head from "next/head";
import { ProgramUiLanding } from "./ProgramUiLanding";
import { ProgramBrandLanding } from "./ProgramBrandLanding";
import { CATEGORIES, PROGRAMS, type ExamTrack } from "./landing-v2-data";
import { useLandingV2Actions } from "./use-landing-v2-actions";
import { MarketingThemeShell } from "../marketing/marketing-theme";
import { LenisScrollProvider } from "../hero-sequence";
import { HEADING_FONT_URL } from "../hero-sequence/landing-readable.css";

export function LandingPage2() {
  const { homeActions } = useLandingV2Actions();

  return (
    <MarketingThemeShell className="medprep-landing-v2">
      <Head>
        <title>UScorly — Exam preparation for FCPS-1 and MDMS-1</title>
        <link rel="stylesheet" href={HEADING_FONT_URL} />
      </Head>
      <LenisScrollProvider>
        <MedPrepAILanding actions={homeActions} />
      </LenisScrollProvider>
    </MarketingThemeShell>
  );
}

/** Category hubs opened from landing category cards — new clinical UI. */
export function LandingPage2Category({ category }: { category: ExamTrack }) {
  const { programUiActions } = useLandingV2Actions();

  return (
    <MarketingThemeShell className="medprep-landing-v2">
      <Head>
        <title>{`${CATEGORIES[category].label} Preparation | UScorly`}</title>
        <meta name="description" content={`Scenario-based ${PROGRAMS[category].badge} QBank with 3,000+ exam-level questions, full option-level explanations, and live performance analytics.`} />
        <link rel="stylesheet" href={HEADING_FONT_URL} />
      </Head>
      <LenisScrollProvider>
        <ProgramUiLanding track={category} actions={programUiActions()} />
      </LenisScrollProvider>
    </MarketingThemeShell>
  );
}

/** Medicine and Allied product pages — earlier cinematic product landing. */
export function LandingPage2Program({ track }: { track: ExamTrack }) {
  const { programActions } = useLandingV2Actions();

  return (
    <MarketingThemeShell className="medprep-landing-v2">
      <Head>
        <title>{`${track === "jcat" ? "MDMS-1" : "FCPS-1"} Medicine and Allied | UScorly`}</title>
        <link rel="stylesheet" href={HEADING_FONT_URL} />
      </Head>
      <LenisScrollProvider>
        <ProgramBrandLanding track={track} actions={programActions()} />
      </LenisScrollProvider>
    </MarketingThemeShell>
  );
}

export default LandingPage2;
