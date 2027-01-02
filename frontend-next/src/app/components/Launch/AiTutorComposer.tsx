"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, Loader2 } from "lucide-react";

const MAX_HEIGHT = 168;
/** Below this width the long hint would wrap and be cut off. */
const LONG_HINT_WIDTH = 340;

function fitHeight(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
}

/** The box the student writes in; it grows with the text. */
export function AiTutorComposer({
  value,
  onChange,
  onSend,
  sending,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  sending: boolean;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    if (box.current) fitHeight(box.current);
  }, [value, narrow]);

  // The width changes when a phone is turned or the window is resized.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let width = 0;
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth === width) return;
      width = el.offsetWidth;
      setNarrow(width < LONG_HINT_WIDTH);
      fitHeight(el);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div>
      <div className="flex items-end gap-2 rounded-2xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-2 pl-4 shadow-sm transition-shadow focus-within:border-[rgba(var(--color-primary-500-rgb),0.6)] focus-within:ring-4 focus-within:ring-[rgba(var(--color-primary-500-rgb),0.12)]">
        <textarea
          ref={box}
          rows={1}
          value={value}
          maxLength={4000}
          placeholder={narrow ? "Ask your tutor…" : "Ask about your progress or any medical topic…"}
          aria-label="Your question for the AI Tutor"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSend();
            }
          }}
          className="min-h-10 min-w-0 flex-1 resize-none !bg-transparent py-2 text-base leading-6 text-[color:var(--app-text)] placeholder:text-[color:var(--app-muted)] focus:outline-none sm:text-sm sm:leading-6"
        />
        <button
          type="button"
          onClick={onSend}
          disabled={sending || !value.trim()}
          aria-label="Send"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--color-primary-600)] text-white transition-colors hover:bg-[color:var(--color-primary-700)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(var(--color-primary-500-rgb),0.5)] focus-visible:ring-offset-2 disabled:bg-[color:var(--app-elevated)] disabled:text-[color:var(--app-muted)]"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ArrowUp className="h-5 w-5" aria-hidden />}
        </button>
      </div>
      <p className="mt-2 flex justify-center gap-4 text-xs text-[color:var(--app-muted)] sm:justify-between">
        <span>For education only, not medical advice</span>
        <span className="hidden sm:inline">Enter to send, Shift+Enter for a new line</span>
      </p>
    </div>
  );
}
