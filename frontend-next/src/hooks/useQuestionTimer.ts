import { useEffect, useRef } from "react";

/** A longer stretch on one question means the student walked away. */
const MAX_STRETCH_SECONDS = 10 * 60;

/**
 * Counts the seconds spent on each question while the page is visible, and hands them to
 * `save` when the student leaves the question, hides the page or closes it.
 * `save` returns false when the question can't be saved yet.
 */
export function useQuestionTimer(
  currentId: string | undefined,
  running: boolean,
  save: (id: string, seconds: number) => boolean
) {
  const totals = useRef<Record<string, number>>({});
  const saved = useRef<Record<string, number>>({});
  const since = useRef<number | null>(null);
  const active = useRef<string | undefined>(undefined);
  const saveRef = useRef(save);
  saveRef.current = save;

  const seconds = (id: string): number => {
    const stretch =
      active.current === id && since.current !== null
        ? Math.min(MAX_STRETCH_SECONDS, (Date.now() - since.current) / 1000)
        : 0;
    return Math.floor((totals.current[id] ?? 0) + stretch);
  };

  useEffect(() => {
    if (!currentId || !running) return;
    active.current = currentId;

    const resume = () => {
      if (!document.hidden && since.current === null) since.current = Date.now();
    };
    const pause = () => {
      if (since.current !== null) {
        const stretch = (Date.now() - since.current) / 1000;
        totals.current[currentId] =
          (totals.current[currentId] ?? 0) + Math.min(MAX_STRETCH_SECONDS, stretch);
        since.current = null;
      }
      const total = seconds(currentId);
      if (total > (saved.current[currentId] ?? 0) && saveRef.current(currentId, total)) {
        saved.current[currentId] = total;
      }
    };
    const onVisibility = () => (document.hidden ? pause() : resume());

    resume();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", resume);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", resume);
      pause();
      active.current = undefined;
    };
  }, [currentId, running]);

  /** Continue from the time saved earlier. */
  const restore = (id: string, savedSeconds: number | null | undefined) => {
    if (!savedSeconds) return;
    totals.current[id] = savedSeconds;
    saved.current[id] = savedSeconds;
  };

  return { seconds, restore };
}
