"use client";

import { useCallback, useRef } from "react";
import { useRouter } from "next/router";
import { productPath, sampleFormPath, type ExamTrack } from "./landing-v2-data";

/** The free sample form is open exactly when the address is its own link, so that link can be shared. */
export function useSampleForm(track: ExamTrack) {
  const router = useRouter();
  const openedHere = useRef(false);
  const page = productPath(track);
  const formLink = sampleFormPath(track);
  const path = router.asPath.split(/[?#]/)[0].replace(/\/$/, "");
  const isOpen = router.isReady && path === formLink;

  const open = useCallback(() => {
    openedHere.current = true;
    void router.push(page, formLink, { shallow: true, scroll: false });
  }, [router, page, formLink]);

  const close = useCallback(() => {
    // Opened with the button: step back, so the Back button doesn't show the form again.
    if (openedHere.current) {
      openedHere.current = false;
      router.back();
      return;
    }
    void router.replace(page, undefined, { shallow: true, scroll: false });
  }, [router, page]);

  return { isOpen, open, close };
}
