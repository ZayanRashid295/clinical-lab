import {
  COLOR_SCHEMES_EXCLUDED_IN_DARK,
  type UIColorScheme,
  type UIConfig,
  type TypographyPreset,
} from "./ui.config";

/** Color scheme keys offered in settings; excludes grey neutrals in dark theme. */
export function getColorSchemeKeysForTheme(theme: "light" | "dark"): UIColorScheme[] {
  const keys = Object.keys(COLOR_SCHEMES) as UIColorScheme[];
  if (theme === "dark") {
    return keys.filter((k) => !COLOR_SCHEMES_EXCLUDED_IN_DARK.has(k));
  }
  return keys;
}

export interface ColorScheme {
  name: string;
  primary: {
    50: string;
    100: string;
    200: string;
    300: string;
    400: string;
    500: string;
    600: string;
    700: string;
    800: string;
    900: string;
  };
  secondary: {
    50: string;
    100: string;
    200: string;
    300: string;
    400: string;
    500: string;
    600: string;
    700: string;
    800: string;
    900: string;
  };
}

export const COLOR_SCHEMES: Record<string, ColorScheme> = {
  blue: {
    name: "Blue",
    primary: {
      50: "#eff6ff",
      100: "#dbeafe",
      200: "#bfdbfe",
      300: "#93c5fd",
      400: "#60a5fa",
      500: "#3b82f6",
      600: "#2563eb",
      700: "#1d4ed8",
      800: "#1e40af",
      900: "#1e3a8a",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  green: {
    name: "Green",
    primary: {
      50: "#f0fdf4",
      100: "#dcfce7",
      200: "#bbf7d0",
      300: "#86efac",
      400: "#4ade80",
      500: "#22c55e",
      600: "#16a34a",
      700: "#15803d",
      800: "#166534",
      900: "#14532d",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  purple: {
    name: "Purple",
    primary: {
      50: "#faf5ff",
      100: "#f3e8ff",
      200: "#e9d5ff",
      300: "#d8b4fe",
      400: "#c084fc",
      500: "#a855f7",
      600: "#9333ea",
      700: "#7c3aed",
      800: "#6b21a8",
      900: "#581c87",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  red: {
    name: "Red",
    primary: {
      50: "#fef2f2",
      100: "#fee2e2",
      200: "#fecaca",
      300: "#fca5a5",
      400: "#f87171",
      500: "#ef4444",
      600: "#dc2626",
      700: "#b91c1c",
      800: "#991b1b",
      900: "#7f1d1d",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  orange: {
    name: "Orange",
    primary: {
      50: "#fff7ed",
      100: "#ffedd5",
      200: "#fed7aa",
      300: "#fdba74",
      400: "#fb923c",
      500: "#f97316",
      600: "#ea580c",
      700: "#c2410c",
      800: "#9a3412",
      900: "#7c2d12",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  indigo: {
    name: "Indigo",
    primary: {
      50: "#eef2ff",
      100: "#e0e7ff",
      200: "#c7d2fe",
      300: "#a5b4fc",
      400: "#818cf8",
      500: "#6366f1",
      600: "#4f46e5",
      700: "#4338ca",
      800: "#3730a3",
      900: "#312e81",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  pink: {
    name: "Pink",
    primary: {
      50: "#fdf2f8",
      100: "#fce7f3",
      200: "#fbcfe8",
      300: "#f9a8d4",
      400: "#f472b6",
      500: "#ec4899",
      600: "#db2777",
      700: "#be185d",
      800: "#9d174d",
      900: "#831843",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  teal: {
    name: "Teal",
    primary: {
      50: "#f0fdfa",
      100: "#ccfbf1",
      200: "#99f6e4",
      300: "#5eead4",
      400: "#2dd4bf",
      500: "#14b8a6",
      600: "#0d9488",
      700: "#0f766e",
      800: "#115e59",
      900: "#134e4a",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  cyan: {
    name: "Cyan",
    primary: {
      50: "#ecfeff",
      100: "#cffafe",
      200: "#a5f3fc",
      300: "#67e8f9",
      400: "#22d3ee",
      500: "#06b6d4",
      600: "#0891b2",
      700: "#0e7490",
      800: "#155e75",
      900: "#164e63",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  emerald: {
    name: "Emerald",
    primary: {
      50: "#ecfdf5",
      100: "#d1fae5",
      200: "#a7f3d0",
      300: "#6ee7b7",
      400: "#34d399",
      500: "#10b981",
      600: "#059669",
      700: "#047857",
      800: "#065f46",
      900: "#064e3b",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  violet: {
    name: "Violet",
    primary: {
      50: "#f5f3ff",
      100: "#ede9fe",
      200: "#ddd6fe",
      300: "#c4b5fd",
      400: "#a78bfa",
      500: "#8b5cf6",
      600: "#7c3aed",
      700: "#6d28d9",
      800: "#5b21b6",
      900: "#4c1d95",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  rose: {
    name: "Rose",
    primary: {
      50: "#fff1f2",
      100: "#ffe4e6",
      200: "#fecdd3",
      300: "#fda4af",
      400: "#fb7185",
      500: "#f43f5e",
      600: "#e11d48",
      700: "#be123c",
      800: "#9f1239",
      900: "#881337",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  amber: {
    name: "Amber",
    primary: {
      50: "#fffbeb",
      100: "#fef3c7",
      200: "#fde68a",
      300: "#fcd34d",
      400: "#fbbf24",
      500: "#f59e0b",
      600: "#d97706",
      700: "#b45309",
      800: "#92400e",
      900: "#78350f",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  lime: {
    name: "Lime",
    primary: {
      50: "#f7fee7",
      100: "#ecfccb",
      200: "#d9f99d",
      300: "#bef264",
      400: "#a3e635",
      500: "#84cc16",
      600: "#65a30d",
      700: "#4d7c0f",
      800: "#3f6212",
      900: "#365314",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  slate: {
    name: "Slate",
    primary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  zinc: {
    name: "Zinc",
    primary: {
      50: "#fafafa",
      100: "#f4f4f5",
      200: "#e4e4e7",
      300: "#d4d4d8",
      400: "#a1a1aa",
      500: "#71717a",
      600: "#52525b",
      700: "#3f3f46",
      800: "#27272a",
      900: "#18181b",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  sky: {
    name: "Sky",
    primary: {
      50: "#f0f9ff",
      100: "#e0f2fe",
      200: "#bae6fd",
      300: "#7dd3fc",
      400: "#38bdf8",
      500: "#0ea5e9",
      600: "#0284c7",
      700: "#0369a1",
      800: "#075985",
      900: "#0c4a6e",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
  fuchsia: {
    name: "Fuchsia",
    primary: {
      50: "#fdf4ff",
      100: "#fae8ff",
      200: "#f5d0fe",
      300: "#f0abfc",
      400: "#e879f9",
      500: "#d946ef",
      600: "#c026d3",
      700: "#a21caf",
      800: "#86198f",
      900: "#701a75",
    },
    secondary: {
      50: "#f8fafc",
      100: "#f1f5f9",
      200: "#e2e8f0",
      300: "#cbd5e1",
      400: "#94a3b8",
      500: "#64748b",
      600: "#475569",
      700: "#334155",
      800: "#1e293b",
      900: "#0f172a",
    },
  },
};

export class ThemeService {
  private static instance: ThemeService;

  private constructor() {}

  public static getInstance(): ThemeService {
    if (!ThemeService.instance) {
      ThemeService.instance = new ThemeService();
    }
    return ThemeService.instance;
  }

  public applyTheme(config: UIConfig): void {
    if (typeof window === "undefined") {
      return;
    }

    const root = document.documentElement;

    const isDarkMode = config.theme === "dark";
    if (isDarkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }

    const colorScheme =
      COLOR_SCHEMES[config.colorScheme as keyof typeof COLOR_SCHEMES] ??
      COLOR_SCHEMES.emerald;
    if (colorScheme) {
      Object.entries(colorScheme.primary).forEach(([key, value]) => {
        root.style.setProperty(`--color-primary-${key}`, value);
        const rgb = this.hexToRgb(value);
        if (rgb) {
          root.style.setProperty(
            `--color-primary-${key}-rgb`,
            `${rgb.r}, ${rgb.g}, ${rgb.b}`
          );
        }
      });

      Object.entries(colorScheme.secondary).forEach(([key, value]) => {
        root.style.setProperty(`--color-secondary-${key}`, value);
      });

      const p = colorScheme.primary;
      root.style.setProperty("--sidebar-bg", p["900"]);
      root.style.setProperty("--sidebar-fg", p["50"]);
      root.style.setProperty("--sidebar-muted", p["200"]);
      root.style.setProperty("--sidebar-border", p["800"]);
      root.style.setProperty(
        "--sidebar-item-hover",
        isDarkMode ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.12)"
      );
      root.style.setProperty(
        "--sidebar-item-active",
        isDarkMode ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.22)"
      );
      root.style.setProperty("--sidebar-scrollbar-track", p["900"]);
      root.style.setProperty("--sidebar-scrollbar-thumb", p["600"]);
    }

    if (isDarkMode) {
      root.style.setProperty("--app-bg", "#09090b");
      root.style.setProperty("--app-surface", "#18181b");
      root.style.setProperty("--app-elevated", "#27272a");
      root.style.setProperty("--app-text", "#fafafa");
      root.style.setProperty("--app-muted", "#a1a1aa");
      root.style.setProperty("--app-border", "#27272a");
    } else {
      root.style.setProperty("--app-bg", "#f4f4f5");
      root.style.setProperty("--app-surface", "#ffffff");
      root.style.setProperty("--app-elevated", "#fafafa");
      root.style.setProperty("--app-text", "#18181b");
      root.style.setProperty("--app-muted", "#71717a");
      root.style.setProperty("--app-border", "#e4e4e7");
    }

    const fontSizeMap: Record<UIConfig["fontSize"], string> = {
      small: "14px",
      medium: "15px",
      large: "16px",
    };
    root.style.setProperty("--base-font-size", fontSizeMap[config.fontSize]);

    const preset = (config.typographyPreset || "system") as TypographyPreset;
    const fontStacks: Record<TypographyPreset, string> = {
      system:
        'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      comfort:
        'Charter, "Bitstream Charter", "Sitka Text", Cambria, "Noto Serif", Georgia, serif',
      compact: "ui-sans-serif, system-ui, sans-serif",
    };
    root.style.setProperty("--font-sans-stack", fontStacks[preset] || fontStacks.system);

    const presetLineHeight: Record<TypographyPreset, string> = {
      system: "1.5",
      comfort: "1.65",
      compact: "1.35",
    };
    root.style.setProperty(
      "--app-line-height",
      presetLineHeight[preset] || presetLineHeight.system
    );

    root.style.setProperty("--base-border-radius", "0.5rem");

    root.style.fontFamily =
      fontStacks[preset] || fontStacks.system;
    root.style.fontSize = `calc(${fontSizeMap[config.fontSize]} * var(--fit-scale, 1))`;
    root.style.lineHeight =
      presetLineHeight[preset] || presetLineHeight.system;

    this.applyMarketingTokens(isDarkMode, colorScheme);
  }

  /** Marketing / landing / auth surfaces — same palette as the app shell. */
  private applyMarketingTokens(isDarkMode: boolean, colorScheme: ColorScheme): void {
    const root = document.documentElement;
    const p = colorScheme.primary;

    root.style.setProperty("--mkt-bg", isDarkMode ? "#09090b" : "#f4f4f5");
    root.style.setProperty("--mkt-bg-elevated", isDarkMode ? "#18181b" : "#ffffff");
    root.style.setProperty("--mkt-bg-muted", isDarkMode ? "#27272a" : "#f1f5f9");
    root.style.setProperty("--mkt-text", isDarkMode ? "#fafafa" : "#18181b");
    root.style.setProperty("--mkt-text-muted", isDarkMode ? "#a1a1aa" : "#71717a");
    root.style.setProperty("--mkt-text-subtle", isDarkMode ? "#71717a" : "#a1a1aa");
    root.style.setProperty("--mkt-border", isDarkMode ? "#27272a" : "#e4e4e7");
    root.style.setProperty("--mkt-accent", p["600"]);
    root.style.setProperty("--mkt-accent-hover", p["700"]);
    root.style.setProperty("--mkt-accent-muted", p["500"]);
    root.style.setProperty(
      "--mkt-accent-soft",
      this.rgbaFromHex(p["600"], isDarkMode ? 0.14 : 0.1)
    );
    root.style.setProperty(
      "--mkt-accent-ring",
      this.rgbaFromHex(p["600"], isDarkMode ? 0.35 : 0.22)
    );
    root.style.setProperty(
      "--mkt-header-bg",
      isDarkMode ? "rgba(9, 9, 11, 0.92)" : "rgba(255, 255, 255, 0.92)"
    );
    root.style.setProperty(
      "--mkt-overlay-bg",
      isDarkMode ? "rgba(9, 9, 11, 0.98)" : "rgba(255, 255, 255, 0.98)"
    );
    root.style.setProperty(
      "--mkt-badge-bg",
      this.rgbaFromHex(p["500"], isDarkMode ? 0.12 : 0.08)
    );
    root.style.setProperty(
      "--mkt-card-hover",
      this.rgbaFromHex(p["600"], isDarkMode ? 0.12 : 0.06)
    );
    root.style.setProperty(
      "--mkt-stat-bg",
      isDarkMode ? "rgba(255, 255, 255, 0.06)" : "#f8fafc"
    );
    root.style.setProperty(
      "--mkt-stat-border",
      isDarkMode ? "rgba(255, 255, 255, 0.1)" : "#e4e4e7"
    );
    root.style.setProperty("--mkt-footer-text", isDarkMode ? "#d4d4d8" : "#334155");
    root.style.setProperty("--mkt-footer-muted", isDarkMode ? "#a1a1aa" : "#64748b");
    root.style.setProperty("--mkt-footer-dim", isDarkMode ? "#71717a" : "#94a3b8");
    root.style.setProperty(
      "--mkt-shadow",
      isDarkMode ? "rgba(0, 0, 0, 0.35)" : "rgba(15, 23, 42, 0.08)"
    );
    root.style.setProperty(
      "--mkt-input-bg",
      isDarkMode ? "rgba(24, 24, 27, 0.9)" : "#ffffff"
    );
    root.style.setProperty("--mkt-hero-gradient-from", isDarkMode ? "#09090b" : "#f4f4f5");
    root.style.setProperty("--mkt-hero-gradient-via", isDarkMode ? "#18181b" : p["50"]);
    root.style.setProperty(
      "--mkt-glow",
      this.rgbaFromHex(p["600"], isDarkMode ? 0.2 : 0.12)
    );
  }

  private rgbaFromHex(hex: string, alpha: number): string {
    const rgb = this.hexToRgb(hex);
    if (!rgb) return `rgba(0, 0, 0, ${alpha})`;
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
  }

  public getColorScheme(colorSchemeName: string): ColorScheme | undefined {
    return COLOR_SCHEMES[colorSchemeName];
  }

  public getAllColorSchemes(): ColorScheme[] {
    return Object.values(COLOR_SCHEMES);
  }

  private hexToRgb(hex: string): { r: number; g: number; b: number } | null {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result
      ? {
          r: parseInt(result[1], 16),
          g: parseInt(result[2], 16),
          b: parseInt(result[3], 16),
        }
      : null;
  }
}
