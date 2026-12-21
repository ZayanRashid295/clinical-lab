/**
 * Shared page shell + glass surfaces (My Subscription / Achievements pattern).
 * Use with `cn()` from `@/shared/utils/cn`.
 */

/** Flat app background (light and dark follow the theme variables) */
export const APP_PAGE_SHELL =
  "min-h-full w-full bg-[color:var(--app-bg)] text-[color:var(--app-text)]";

/** Standard horizontal padding for in-app pages */
export const APP_PAGE_PADDING =
  "w-full px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-8";

/** Flat card surface that follows the theme */
export const APP_GLASS_CARD =
  "border-[color:var(--app-border)] bg-[color:var(--app-surface)] shadow-none";
