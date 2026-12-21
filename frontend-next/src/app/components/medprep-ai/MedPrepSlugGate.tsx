"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import useBillingFeatures from "@/hooks/useBillingFeatures";
import { isMedprepSlugAllowed } from "@/lib/fyp/medprep-entitlements";

type MedPrepSlugGateProps = {
  /** Route id from `modes.ts`, e.g. `qa`, `let-me-drive`, `ai-evaluation`, `shadow-mode`. */
  slug: string;
  /** Display name for copy, e.g. "Learning Mode". */
  modeLabel: string;
  children: React.ReactNode;
};

/**
 * Blocks AI Simulation routes when the subscription omits `medprepai.access` or the mode slug in `medprepai.modes`.
 */
export function MedPrepSlugGate({ slug, modeLabel, children }: MedPrepSlugGateProps) {
  const { entitlements, loading } = useBillingFeatures();
  const medprepAccess = entitlements["medprepai.access"];
  const hasMedprepModuleAccess =
    typeof medprepAccess === "object" && medprepAccess !== null
      ? Boolean(medprepAccess.enabled)
      : Boolean(medprepAccess);
  const modeAllowed = isMedprepSlugAllowed(
    entitlements as Record<string, unknown>,
    slug,
    hasMedprepModuleAccess
  );

  if (loading) {
    return (
      <div className="flex min-h-[40vh] flex-1 items-center justify-center bg-gray-50 p-8">
        <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!hasMedprepModuleAccess || !modeAllowed) {
    return (
      <div className="flex min-h-[40vh] flex-1 items-center justify-center bg-gray-50 p-8">
        <div className="max-w-lg space-y-4 rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-gray-900">
            {!hasMedprepModuleAccess
              ? "AI Simulation isn’t included on your current plan"
              : `${modeLabel} isn’t included on your current plan`}
          </h1>
          <p className="text-sm leading-relaxed text-gray-600">
            {!hasMedprepModuleAccess
              ? "Upgrade to unlock AI Simulation modes and case practice."
              : `Your subscription lists other AI Simulation modes, but not ${modeLabel}. Choose an included mode from AI Simulation home, or upgrade your plan.`}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Link href="/billing">
              <Button className="bg-primary-600 text-white hover:bg-primary-700">
                View plans and subscription
              </Button>
            </Link>
            <Link href="/ai-simulation">
              <Button variant="outline">AI Simulation home</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
