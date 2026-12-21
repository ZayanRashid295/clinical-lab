/**
 * Product feature switches (frontend only; backend and data are untouched).
 *
 * AI Simulation is hidden for now. To bring it back: set this to true and remove
 * the matching "AI Simulation hidden" redirects in next.config.js.
 */
export const AI_SIMULATION_ENABLED = false;

/** Plan features that belong to a hidden module are not shown to users. */
export function isVisiblePlanFeature(feature: { key?: string | null }): boolean {
  if (AI_SIMULATION_ENABLED) return true;
  return !String(feature?.key ?? "").toLowerCase().startsWith("medprepai");
}
