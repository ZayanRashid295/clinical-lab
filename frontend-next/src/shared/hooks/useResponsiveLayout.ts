import { useState, useEffect } from "react";
import { breakpoints } from "../utils/responsive";

interface ResponsiveLayoutState {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  screenWidth: number;
  shouldUseVerticalLayout: boolean;
}

function measure(preferredLayout: "horizontal" | "vertical"): ResponsiveLayoutState {
  const width = typeof window !== "undefined" ? window.innerWidth : breakpoints.lg;
  const isMobile = width < breakpoints.md; // < 768px
  const isTablet = width >= breakpoints.md && width < breakpoints.lg; // 768px - 1024px
  return {
    isMobile,
    isTablet,
    isDesktop: width >= breakpoints.lg,
    screenWidth: width,
    // The top menu needs a wide screen; below that the menu opens from the side.
    shouldUseVerticalLayout: isMobile || (preferredLayout === "horizontal" && isTablet),
  };
}

export const useResponsiveLayout = (
  preferredLayout: "horizontal" | "vertical" = "horizontal"
) => {
  // Measured right away: starting with a guess would draw every page twice on phones.
  const [state, setState] = useState<ResponsiveLayoutState>(() => measure(preferredLayout));

  useEffect(() => {
    const handleResize = () => setState(measure(preferredLayout));

    // Set initial state
    handleResize();

    // Add event listener
    window.addEventListener("resize", handleResize);

    // Cleanup
    return () => window.removeEventListener("resize", handleResize);
  }, [preferredLayout]);

  return state;
};

export default useResponsiveLayout;
