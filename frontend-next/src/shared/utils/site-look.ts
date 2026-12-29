import {
  COLOR_SCHEMES_EXCLUDED_IN_DARK,
  DEFAULT_UI_CONFIG,
  type UIColorScheme,
  type UIConfig,
} from "@/app/config/ui.config";
import { COLOR_SCHEMES } from "@/app/config/theme.service";
import { isAdminUser } from "@/app/utils/is-admin-user";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

/** Kept on the device so that the next page starts in the right colour straight away. */
const SITE_COLOR_KEY = "site-color";

/** Colours an admin can give the site. Greys are out: they are hard to see in dark mode. */
export const SITE_COLORS = (Object.keys(COLOR_SCHEMES) as UIColorScheme[]).filter(
  (key) => !COLOR_SCHEMES_EXCLUDED_IN_DARK.has(key)
);

const known = (value: unknown): UIColorScheme | undefined =>
  SITE_COLORS.find((key) => key === value);

export function rememberedSiteColor(): UIColorScheme {
  try {
    return known(localStorage.getItem(SITE_COLOR_KEY)) ?? DEFAULT_UI_CONFIG.colorScheme;
  } catch {
    return DEFAULT_UI_CONFIG.colorScheme;
  }
}

export function rememberSiteColor(color: UIColorScheme): void {
  try {
    localStorage.setItem(SITE_COLOR_KEY, color);
  } catch {
    /* only costs a short flash on the next page */
  }
}

/** The colour the admins chose, or null when the server can't be asked. */
export async function fetchSiteColor(): Promise<UIColorScheme | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/site-settings/appearance`);
    if (!res.ok) return null;
    return known((await res.json())?.colorScheme) ?? null;
  } catch {
    return null;
  }
}

/**
 * What is really shown. Admins choose their whole look; everyone else gets the site's
 * colour and standard layout, and chooses only between light and dark.
 */
export function shownConfig(
  own: UIConfig,
  siteColor: UIColorScheme = rememberedSiteColor()
): UIConfig {
  if (isAdminUser()) return own;
  const { menuLayout, menuStyle, fontSize, typographyPreset } = DEFAULT_UI_CONFIG;
  return { ...own, colorScheme: siteColor, menuLayout, menuStyle, fontSize, typographyPreset };
}
