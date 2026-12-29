import { APP_DISPLAY_NAME } from "@/app/config/brand";
import { cn } from "@/shared/utils/cn";

/**
 * What the logo stands on: "auto" follows light/dark mode, "light" and "dark" are fixed,
 * "menu" is the coloured app menu, which is dark in every theme.
 */
type BrandTone = "auto" | "light" | "dark" | "menu";

const TONES: Record<BrandTone, { u: string; dot: string; letters: string }> = {
  auto: {
    u: "stroke-[#6d28d9] dark:stroke-[#a78bfa]",
    dot: "fill-[#f97316] dark:fill-[#ffa53d]",
    letters: "stroke-[#1b1330] dark:stroke-white",
  },
  light: { u: "stroke-[#6d28d9]", dot: "fill-[#f97316]", letters: "stroke-[#1b1330]" },
  dark: { u: "stroke-[#a78bfa]", dot: "fill-[#ffa53d]", letters: "stroke-white" },
  menu: { u: "stroke-[#c4b5fd]", dot: "fill-[#ffa53d]", letters: "stroke-white" },
};

interface BrandProps {
  /** Height in pixels. */
  size?: number;
  tone?: BrandTone;
  className?: string;
}

/** Full UScorly logo. The capitals sit in the vertical middle, so it lines up with text beside it. */
export function BrandLogo({ size = 40, tone = "auto", className }: BrandProps) {
  const colours = TONES[tone];
  return (
    <svg
      viewBox="11 0 338.5 126"
      height={size}
      width={Math.round((size * 338.5) / 126)}
      role="img"
      aria-label={APP_DISPLAY_NAME}
      className={cn("block shrink-0", className)}
    >
      <g transform="translate(12 0)">
        <g fill="none" strokeWidth="11.5">
          <path className={colours.u} d="M5.75 48.5V73.75a20.5 20.5 0 0 0 41 0V28" />
          <g className={colours.letters}>
            <path
              transform="translate(62 0)"
              d="M40.5 43.5C37.5 36.8 31.5 33 23.5 33C13.6 33 6.8 38.6 6.8 46.8C6.8 55.6 13.6 59.4 23.6 62.4C34.6 65.7 41.6 69.6 41.6 78.8C41.6 88.6 34 95 23.6 95C14.4 95 7.6 90.6 4.6 83"
            />
            <path transform="translate(115.5 0)" d="M42.6 61.4A21.2 21.2 0 1 0 42.6 86.6" />
            <path transform="translate(168 0)" d="M26.5 52.8a21.2 21.2 0 1 0 0 42.4a21.2 21.2 0 1 0 0-42.4z" />
            <path transform="translate(230.5 0)" d="M5.25 100V48M5.25 77C5.25 62 13 53.2 30 53.2" />
            <path transform="translate(269 0)" d="M5.25 26V100" />
            <path
              transform="translate(289.5 0)"
              d="M5.25 48V76a18.2 18.2 0 0 0 36.5 0M41.75 48V101C41.75 112.5 34 118.8 23.5 118.8C16.5 118.8 11 116.4 7.2 112"
            />
          </g>
        </g>
        <circle className={colours.dot} cx="5.75" cy="35.2" r="6.9" />
      </g>
    </svg>
  );
}

/** Only the U with its dot, for places too narrow for the full logo. */
export function BrandMark({ size = 32, tone = "auto", className }: BrandProps) {
  const colours = TONES[tone];
  return (
    <svg
      viewBox="7.5 7.5 49 49"
      height={size}
      width={size}
      role="img"
      aria-label={APP_DISPLAY_NAME}
      className={cn("block shrink-0", className)}
    >
      <path className={colours.u} d="M18.5 24.5V36.5a13.5 13.5 0 0 0 27 0V9" fill="none" strokeWidth="11" />
      <circle className={colours.dot} cx="18.5" cy="15" r="6" />
    </svg>
  );
}
