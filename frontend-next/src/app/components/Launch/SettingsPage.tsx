"use client";

import React, { useState } from "react";
import {
  Check,
  KeyRound,
  Loader2,
  Moon,
  PanelLeft,
  PanelTop,
  Settings,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { COLOR_SCHEMES, getColorSchemeKeysForTheme } from "@/app/config/theme.service";
import { DEFAULT_UI_CONFIG, type UIColorScheme } from "@/app/config/ui.config";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";
import { isAdminUser } from "@/app/utils/is-admin-user";
import { useResponsiveLayout } from "@/shared/hooks/useResponsiveLayout";
import { Button } from "@/shared/ui/button";
import { MUTED, PageHeader, PageShell, Panel, Section } from "@/shared/ui/page";
import { useToast } from "@/shared/ui/use-toast";
import { cn } from "@/shared/utils/cn";
import { SITE_COLORS } from "@/shared/utils/site-look";
import { ChangePasswordDialog } from "./ChangePasswordDialog";

const FONT_SIZES = { small: "Small", medium: "Medium", large: "Large" } as const;

const FONT_STYLES = {
  system: { label: "Standard", hint: "Plain, easy to scan" },
  comfort: { label: "Comfort", hint: "Book-like letters, more space between lines" },
  compact: { label: "Compact", hint: "Less space between lines" },
} as const;

/** One option of a group. The chosen one has a tick as well as the colour. */
function Option({
  selected,
  onSelect,
  icon: Icon,
  label,
  hint,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  icon?: LucideIcon;
  label: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-primary-500)]",
        selected
          ? "border-[color:var(--color-primary-500)] bg-[rgba(var(--color-primary-500-rgb),0.12)]"
          : "border-[color:var(--app-border)] hover:bg-[color:var(--app-elevated)]"
      )}
    >
      {Icon && <Icon className={cn("h-4 w-4 shrink-0", !selected && MUTED)} aria-hidden />}
      {children}
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {hint && <span className={cn("block text-xs font-normal", MUTED)}>{hint}</span>}
      </span>
      {selected && (
        <Check
          className="h-4 w-4 shrink-0 text-[color:var(--color-primary-600)] dark:text-[color:var(--color-primary-400)]"
          aria-hidden
        />
      )}
    </button>
  );
}

function Swatch({ color }: { color: UIColorScheme }) {
  return (
    <span
      className="h-5 w-5 shrink-0 rounded-full"
      style={{ backgroundColor: COLOR_SCHEMES[color].primary[600] }}
      aria-hidden
    />
  );
}

/** The one colour of the site for everyone who isn't an admin. */
function StudentColor() {
  const { siteColor, saveSiteColor } = useTheme();
  const { toast } = useToast();
  const [saving, setSaving] = useState<UIColorScheme | null>(null);

  const choose = async (color: UIColorScheme) => {
    if (saving || color === siteColor) return;
    setSaving(color);
    try {
      await saveSiteColor(color);
      toast({
        title: `Students now see ${COLOR_SCHEMES[color].name}`,
        description: "Pages that are already open change when they are reloaded.",
      });
    } catch (error) {
      toast({
        title: "The student color wasn’t changed",
        description: getApiErrorMessage(error, "Please try again."),
        variant: "destructive",
      });
    } finally {
      setSaving(null);
    }
  };

  return (
    <Section
      title="Student color"
      description="Everyone except admins sees this color, also on the public website and the sign-in page. Students can’t change it; they only choose light or dark."
    >
      <Panel className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {SITE_COLORS.map((key) => (
          <Option
            key={key}
            label={COLOR_SCHEMES[key].name}
            hint={key === DEFAULT_UI_CONFIG.colorScheme ? "Logo color" : undefined}
            selected={(saving ?? siteColor) === key}
            onSelect={() => void choose(key)}
          >
            <Swatch color={key} />
          </Option>
        ))}
      </Panel>
    </Section>
  );
}

/** Stays in view wherever the page is scrolled to. */
function SaveNote() {
  const { saveStatus, retrySave } = useTheme();
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"
    >
      {saveStatus !== "idle" && (
        <div className="pointer-events-auto flex min-h-10 items-center gap-2 rounded-full border border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-4 text-sm shadow-lg">
          {saveStatus === "saving" && (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Saving…
            </>
          )}
          {saveStatus === "saved" && (
            <>
              <Check className="h-4 w-4" aria-hidden /> Saved to your account
            </>
          )}
          {saveStatus === "error" && (
            <>
              <span className="text-red-600 dark:text-red-400">Not saved to your account</span>
              <Button size="sm" variant="ghost" onClick={retrySave}>
                Try again
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const SettingsPage: React.FC = () => {
  const { config, setTheme, setColorScheme, setNavbarPosition, setFontSize, setTypographyPreset } =
    useTheme();
  const { isDesktop } = useResponsiveLayout(config.menuLayout);
  const [changingPassword, setChangingPassword] = useState(false);

  const menuOnTop = config.menuLayout === "horizontal";
  const isAdmin = isAdminUser();

  return (
    <PageShell width="narrow">
      <PageHeader
        icon={Settings}
        title="Settings"
        description={
          isAdmin
            ? "The color students see, and how UScorly looks for you."
            : "How UScorly looks for you, on every device you sign in on."
        }
      />

      {isAdmin && <StudentColor />}

      <Section
        title={isAdmin ? "Your theme" : "Theme"}
        description={isAdmin ? "From here on, only your own account changes." : undefined}
      >
        <Panel className="grid grid-cols-2 gap-3">
          <Option
            icon={Sun}
            label="Light"
            selected={config.theme === "light"}
            onSelect={() => setTheme("light")}
          />
          <Option
            icon={Moon}
            label="Dark"
            selected={config.theme === "dark"}
            onSelect={() => setTheme("dark")}
          />
        </Panel>
      </Section>

      {isAdmin && (
        <>
          <Section
            title="Your color"
            description={
              config.theme === "dark"
                ? "Slate and Zinc are only available in the light theme; they are hard to see on dark."
                : undefined
            }
          >
            <Panel className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {getColorSchemeKeysForTheme(config.theme).map((key) => (
                <Option
                  key={key}
                  label={COLOR_SCHEMES[key].name}
                  selected={config.colorScheme === key}
                  onSelect={() => setColorScheme(key)}
                >
                  <Swatch color={key} />
                </Option>
              ))}
            </Panel>
          </Section>

          <Section
            title="Your menu"
            description={
              isDesktop
                ? undefined
                : "This applies to larger screens. On this screen the menu is always on the left."
            }
          >
            <Panel className="grid gap-3 sm:grid-cols-2">
              <Option
                icon={PanelLeft}
                label="On the left"
                selected={!menuOnTop}
                onSelect={() => setNavbarPosition("left")}
              />
              <Option
                icon={PanelTop}
                label="Across the top"
                selected={menuOnTop}
                onSelect={() => setNavbarPosition("top")}
              />
            </Panel>
          </Section>

          <Section title="Your text">
            <Panel className="space-y-5">
              <div role="group" aria-labelledby="text-size">
                <p id="text-size" className="mb-2 text-sm font-medium">
                  Size
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(Object.keys(FONT_SIZES) as (keyof typeof FONT_SIZES)[]).map((size) => (
                    <Option
                      key={size}
                      label={FONT_SIZES[size]}
                      selected={config.fontSize === size}
                      onSelect={() => setFontSize(size)}
                    />
                  ))}
                </div>
              </div>
              <div role="group" aria-labelledby="text-style">
                <p id="text-style" className="mb-2 text-sm font-medium">
                  Style
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(Object.keys(FONT_STYLES) as (keyof typeof FONT_STYLES)[]).map((style) => (
                    <Option
                      key={style}
                      {...FONT_STYLES[style]}
                      selected={config.typographyPreset === style}
                      onSelect={() => setTypographyPreset(style)}
                    />
                  ))}
                </div>
              </div>
            </Panel>
          </Section>
        </>
      )}

      <Section title="Security">
        <Panel className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Password</p>
            <p className={cn("text-sm", MUTED)}>You need your current password to change it.</p>
          </div>
          <Button variant="outline" onClick={() => setChangingPassword(true)}>
            <KeyRound className="mr-2 h-4 w-4" aria-hidden />
            Change password
          </Button>
        </Panel>
      </Section>

      <SaveNote />
      {changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}
    </PageShell>
  );
};

export default SettingsPage;
