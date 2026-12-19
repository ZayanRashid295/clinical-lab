"use client";

import { MedPrepAILanding } from "./MedPrepAILanding";
import Head from "next/head";
import { ProgramUiLanding } from "./ProgramUiLanding";
import { ProgramBrandLanding } from "./ProgramBrandLanding";
import type { ExamTrack } from "./landing-v2-data";
import { useLandingV2Actions } from "./use-landing-v2-actions";
import { MarketingThemeShell } from "../marketing/marketing-theme";
import { LenisScrollProvider } from "../hero-sequence";

export function LandingPage2() {
  const { homeActions } = useLandingV2Actions();

  return (
    <MarketingThemeShell className="medprep-landing-v2">
      <Head>
        <title>MedPrepAI — Exam preparation for FCPS-1 and MDMS/JCAT</title>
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

  return <ProgramUiLanding track={category} actions={programUiActions()} />;
}

/** Medicine and Allied product pages — earlier cinematic product landing. */
export function LandingPage2Program({ track }: { track: ExamTrack }) {
  const { programActions } = useLandingV2Actions();

  return (
    <MarketingThemeShell className="medprep-landing-v2">
      <Head>
        <title>{`${track === "jcat" ? "MDMS/JCAT" : "FCPS-1"} Medicine and Allied | MedPrepAI`}</title>
      </Head>
      <LenisScrollProvider>
        <ProgramBrandLanding track={track} actions={programActions()} />
      </LenisScrollProvider>
    </MarketingThemeShell>
  );
}

export default LandingPage2;
