"use client";

import { LandingDemoPreviewSample } from "./LandingDemoPreviewSample";
import Head from "next/head";
import { LandingV2Chrome } from "./landing-v2-chrome";
import { useLandingV2Actions } from "./use-landing-v2-actions";
import { MarketingThemeShell } from "../marketing/marketing-theme";
import { demoPackForTrack } from "./landing-demo-lead";
import type { ExamTrack } from "./landing-v2-data";

function SampleInner({ track }: { track: ExamTrack }) {
  const { homeActions, programActions } = useLandingV2Actions();
  const actions = programActions();

  return (
    <LandingV2Chrome
      activePage={track}
      actions={actions}
      cinematicNav
      hideFooter
      footerBlurb="Postgraduate medical examination preparation for FCPS-1 and MDMS-1."
      footerBottomNote="Trusted for FCPS-1 & MDMS-1 Preparation · Pakistan"
    >
      <LandingDemoPreviewSample
        pack={demoPackForTrack(track)}
        track={track}
        onBeginPrep={actions.isAuthenticated ? actions.onBeginPrep : homeActions.onSignup}
      />
    </LandingV2Chrome>
  );
}

export function LandingPage2DemoSample({ track = "fcps" }: { track?: ExamTrack }) {
  return (
    <MarketingThemeShell className="medprep-landing-v2">
      <Head>
        <title>{`Sample questions — ${track === "jcat" ? "MDMS-1" : "FCPS-1"} | UScorly`}</title>
      </Head>
      <SampleInner track={track} />
    </MarketingThemeShell>
  );
}
