import { useEffect, useRef } from "react";
import { onDataChange } from "@/app/services/base/data-changes";

/** Coming back to a page this soon after its last refresh doesn't load it again. */
const RETURN_AFTER_MS = 5_000;
/** Several saves in another tab lead to one refresh. */
const CHANGE_GAP_MS = 3_000;

interface AutoRefreshOptions {
  /** Time between refreshes; 0 refreshes only on return to the page and after saves in another tab. */
  every?: number;
  /** Pauses the refresh, e.g. while more rows are being loaded. */
  enabled?: boolean;
}

/**
 * Keeps the data on a page up to date without a page refresh: on a timer, when the user comes
 * back to the page or online, and when something was saved in another tab. A hidden page loads
 * nothing.
 *
 * `refresh` must be quiet: no loading state, and what is on the page stays when it fails.
 */
export function useAutoRefresh(
  refresh: () => unknown,
  { every = 30_000, enabled = true }: AutoRefreshOptions = {}
): void {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  /** Outlives a pause, so that pausing doesn't lose a refresh that is due. */
  const last = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    if (!last.current) last.current = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let changed = false;
    let stopped = false;

    const plan = (wait: number) => {
      clearTimeout(timer);
      timer = setTimeout(run, Math.max(wait, 0));
    };
    const planNext = () => {
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      const age = Date.now() - last.current;
      if (changed) plan(Math.max(CHANGE_GAP_MS - age, 300));
      // Not all visitors ask at the same moment.
      else if (every) plan(every * (0.9 + Math.random() * 0.2) - age);
    };
    async function run() {
      if (stopped || running || document.hidden) return;
      if (!navigator.onLine) return;
      running = true;
      changed = false;
      try {
        await refreshRef.current();
      } catch {
        /* the next refresh tries again */
      } finally {
        running = false;
        last.current = Date.now();
        planNext();
      }
    }

    const onReturn = () => {
      if (document.hidden) clearTimeout(timer);
      else if (changed || Date.now() - last.current > RETURN_AFTER_MS) void run();
      else planNext();
    };
    const onChange = () => {
      changed = true;
      if (!running) planNext();
    };

    planNext();
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("online", onReturn);
    const stopListening = onDataChange(onChange);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("online", onReturn);
      stopListening();
    };
  }, [every, enabled]);
}

export default useAutoRefresh;
