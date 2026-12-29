import {
  SYNCED_SETTINGS,
  UIConfigService,
  type SyncedSetting,
  type UIConfig,
} from "../../app/config/ui.config";
import { COLOR_SCHEMES } from "../../app/config/theme.service";

export type ServerUiPreferences = {
  uiTheme?: string | null;
  uiColorScheme?: string | null;
  uiMenuLayout?: string | null;
  uiMenuStyle?: string | null;
  uiFontSize?: string | null;
  uiTypographyPreset?: string | null;
};

const SERVER_NAME: Record<SyncedSetting, keyof ServerUiPreferences> = {
  theme: "uiTheme",
  colorScheme: "uiColorScheme",
  menuLayout: "uiMenuLayout",
  menuStyle: "uiMenuStyle",
  fontSize: "uiFontSize",
  typographyPreset: "uiTypographyPreset",
};

const ALLOWED: Record<SyncedSetting, readonly string[]> = {
  theme: ["light", "dark"],
  colorScheme: Object.keys(COLOR_SCHEMES),
  menuLayout: ["vertical", "horizontal"],
  menuStyle: ["sidebar", "topbar"],
  fontSize: ["small", "medium", "large"],
  typographyPreset: ["system", "comfort", "compact"],
};

/**
 * Takes over what the account has saved. Kept as they are: settings changed here that
 * haven't reached the server yet, and settings changed since `asked` (when the request
 * went out). An account with nothing saved gets the current look as its first.
 */
export function applyServerPrefs(
  prefs: ServerUiPreferences | null | undefined,
  asked: UIConfig = UIConfigService.getInstance().getConfig(),
): void {
  const service = UIConfigService.getInstance();
  const local = service.getConfig();
  const unsaved = local.unsaved ?? [];
  const saved = prefs && Object.values(prefs).some(Boolean) ? prefs : null;

  if (!saved) {
    service.markUnsaved([...SYNCED_SETTINGS]);
    return;
  }

  const updates: Record<string, string> = {};
  for (const setting of SYNCED_SETTINGS) {
    const value = saved[SERVER_NAME[setting]];
    if (!value || !ALLOWED[setting].includes(value)) continue;
    if (unsaved.includes(setting) || local[setting] !== asked[setting]) continue;
    if (value !== local[setting]) updates[setting] = value;
  }
  if (Object.keys(updates).length > 0) {
    service.applySaved(updates as Partial<UIConfig>);
  }
}

/** The request body for the settings that still have to be saved. */
export function unsavedPatchBody(config: UIConfig): ServerUiPreferences {
  const body: ServerUiPreferences = {};
  for (const setting of config.unsaved ?? []) body[SERVER_NAME[setting]] = config[setting];
  return body;
}
