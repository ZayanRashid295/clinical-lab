import { useCallback, useEffect, useRef, useState } from "react";
import { UIConfigService, type UIConfig } from "../../app/config/ui.config";
import { authService } from "../services/auth.service";

const PERSIST_DEBOUNCE_MS = 500;

export type SettingsSaveStatus = "idle" | "saving" | "saved" | "error";

/**
 * Saves changed settings to the account shortly after a change. Only what the user changed
 * is sent. A change that couldn't be saved stays marked, so the next page load tries again.
 */
export function usePersistUiPreferences(config: UIConfig): {
  saveStatus: SettingsSaveStatus;
  retrySave: () => void;
} {
  const [saveStatus, setSaveStatus] = useState<SettingsSaveStatus>("idle");
  const busy = useRef(false);

  const save = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      // Again while there is something left: a change may arrive during the request.
      while (
        authService.isAuthenticated() &&
        UIConfigService.getInstance().getConfig().unsaved?.length
      ) {
        setSaveStatus("saving");
        await authService.saveUiPreferences();
        setSaveStatus("saved");
      }
    } catch {
      setSaveStatus("error");
    } finally {
      busy.current = false;
    }
  }, []);

  // "Saved" is only news for a moment.
  useEffect(() => {
    if (saveStatus !== "saved") return;
    const timer = setTimeout(() => setSaveStatus("idle"), 2500);
    return () => clearTimeout(timer);
  }, [saveStatus]);

  useEffect(() => {
    if (!config.unsaved?.length || !authService.isAuthenticated()) return;
    const timer = setTimeout(() => void save(), PERSIST_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [config.unsaved, save]);

  return { saveStatus, retrySave: () => void save() };
}
