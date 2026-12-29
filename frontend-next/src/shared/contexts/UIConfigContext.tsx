import React, { createContext, useContext, ReactNode } from "react";
import {
  UIConfig,
  UIConfigService,
  type UIColorScheme,
  type TypographyPreset,
} from "../../app/config/ui.config";
import { ThemeService } from "../../app/config/theme.service";
import { authService } from "../services/auth.service";
import { applyServerPrefs } from "../utils/ui-preferences-sync";
import {
  fetchSiteColor,
  rememberedSiteColor,
  rememberSiteColor,
  shownConfig,
} from "../utils/site-look";
import {
  usePersistUiPreferences,
  type SettingsSaveStatus,
} from "../hooks/usePersistUiPreferences";

interface UIConfigContextType {
  /** What is shown: for everyone except admins, the colour is the site's. */
  config: UIConfig;
  /** The colour everyone except admins sees. */
  siteColor: UIColorScheme;
  /** Changes it for the whole site; the server only accepts this from admins. */
  saveSiteColor: (color: UIColorScheme) => Promise<void>;
  updateConfig: (updates: Partial<UIConfig>) => void;
  setMenuLayout: (layout: "vertical" | "horizontal") => void;
  setMenuStyle: (style: "sidebar" | "topbar") => void;
  setNavbarPosition: (position: "left" | "top") => void;
  setTheme: (theme: "light" | "dark") => void;
  setColorScheme: (colorScheme: UIColorScheme) => void;
  setFontSize: (fontSize: "small" | "medium" | "large") => void;
  setTypographyPreset: (preset: TypographyPreset) => void;
  resetConfig: () => void;
  /** Whether the last change reached the account. */
  saveStatus: SettingsSaveStatus;
  retrySave: () => void;
}

export const UIConfigContext = createContext<UIConfigContextType | undefined>(
  undefined
);

interface UIConfigProviderProps {
  children: ReactNode;
}

export const UIConfigProvider: React.FC<UIConfigProviderProps> = ({
  children,
}) => {
  const [ownConfig, setOwnConfig] = React.useState<UIConfig>(() =>
    UIConfigService.getInstance().getConfig()
  );
  const [siteColor, setSiteColor] = React.useState<UIColorScheme>(rememberedSiteColor);
  // Worked out on every render: who is signed in may have changed with the page.
  const config = shownConfig(ownConfig, siteColor);
  const themeService = React.useRef(ThemeService.getInstance());

  React.useLayoutEffect(() => {
    if (typeof window !== "undefined") {
      themeService.current.applyTheme(shownConfig(UIConfigService.getInstance().getConfig()));
    }
  }, []);

  React.useEffect(() => {
    const unsubscribe = UIConfigService.getInstance().subscribe(setOwnConfig);
    return unsubscribe;
  }, []);

  React.useEffect(() => {
    void fetchSiteColor().then((color) => {
      if (!color) return;
      rememberSiteColor(color);
      setSiteColor(color);
    });
  }, []);

  const saveSiteColor = React.useCallback(async (color: UIColorScheme) => {
    await authService.saveSiteColor(color);
    rememberSiteColor(color);
    setSiteColor(color);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      if (typeof window === "undefined" || !authService.isAuthenticated()) {
        return;
      }
      const userId = authService.getCurrentUser()?.id;
      if (!userId) return;
      const service = UIConfigService.getInstance();
      service.setAccount(userId);
      const asked = service.getConfig();
      try {
        const prefs = await authService.getUiPreferences();
        // Signed out or changed account in the meantime: this answer is for someone else.
        if (!cancelled && service.getConfig().accountId === userId) {
          applyServerPrefs(prefs, asked);
        }
      } catch {
        /* offline or older backend */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const { saveStatus, retrySave } = usePersistUiPreferences(ownConfig);

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      themeService.current.applyTheme(config);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `config` is a new object on every render
  }, [config.theme, config.colorScheme, config.fontSize, config.typographyPreset]);

  const updateConfig = React.useCallback((updates: Partial<UIConfig>) => {
    UIConfigService.getInstance().updateConfig(updates);
  }, []);

  const setMenuLayout = React.useCallback(
    (layout: "vertical" | "horizontal") => {
      UIConfigService.getInstance().setMenuLayout(layout);
    },
    []
  );

  const setMenuStyle = React.useCallback((style: "sidebar" | "topbar") => {
    UIConfigService.getInstance().setMenuStyle(style);
  }, []);

  const setNavbarPosition = React.useCallback((position: "left" | "top") => {
    UIConfigService.getInstance().setNavbarPosition(position);
  }, []);

  const setTheme = React.useCallback((theme: "light" | "dark") => {
    UIConfigService.getInstance().setTheme(theme);
  }, []);

  const setColorScheme = React.useCallback((colorScheme: UIColorScheme) => {
    UIConfigService.getInstance().setColorScheme(colorScheme);
  }, []);

  const setFontSize = React.useCallback(
    (fontSize: "small" | "medium" | "large") => {
      UIConfigService.getInstance().setFontSize(fontSize);
    },
    []
  );

  const setTypographyPreset = React.useCallback(
    (preset: TypographyPreset) => {
      UIConfigService.getInstance().setTypographyPreset(preset);
    },
    []
  );

  const resetConfig = React.useCallback(() => {
    UIConfigService.getInstance().resetConfig();
  }, []);

  const value: UIConfigContextType = {
    config,
    siteColor,
    saveSiteColor,
    updateConfig,
    setMenuLayout,
    setMenuStyle,
    setNavbarPosition,
    setTheme,
    setColorScheme,
    setFontSize,
    setTypographyPreset,
    resetConfig,
    saveStatus,
    retrySave,
  };

  return (
    <UIConfigContext.Provider value={value}>
      {children}
    </UIConfigContext.Provider>
  );
};

export const useUIConfigContext = (): UIConfigContextType => {
  const context = useContext(UIConfigContext);
  if (context === undefined) {
    throw new Error(
      "useUIConfigContext must be used within a UIConfigProvider"
    );
  }
  return context;
};
