/**
 * Product branding — single source of truth for the display name.
 * Fixed in code on purpose: a stale NEXT_PUBLIC_APP_NAME env var must not
 * bring back an old product name.
 */
export const APP_DISPLAY_NAME = "UScorly";

export function appPageTitle(page: string): string {
  return `${page} - ${APP_DISPLAY_NAME}`;
}
