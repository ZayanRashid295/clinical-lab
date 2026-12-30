/** Sections below the first screen, shared by the home, FCPS-1, MDMS and product pages. */

export const PRODUCT_SECTIONS_CSS = `
  .public-text {
    --ps-dark: color-mix(in srgb, var(--color-primary-900) 40%, #0a0810);
    --ps-surface: var(--cine-bg-elevated);
    --ps-tint: color-mix(in srgb, var(--cine-accent) 5%, var(--cine-bg-elevated));
    --ps-line: color-mix(in srgb, var(--cine-accent) 12%, var(--mkt-border));
    --ps-accent-text: var(--cine-accent);
    --ps-good: #15803d;
    --ps-bad: #b91c1c;
    --ps-warn: #d97706;
    --ps-shadow: 0 1px 2px rgba(15, 10, 30, 0.05), 0 12px 32px -16px rgba(15, 10, 30, 0.18);
    --ps-width: 80rem;
    --ps-pad: clamp(1.25rem, 5vw, 4.5rem);
  }

  html.dark .public-text {
    --ps-accent-text: color-mix(in srgb, var(--cine-accent) 55%, #fff);
    --ps-good: #4ade80;
    --ps-bad: #f87171;
    --ps-warn: #fbbf24;
    --ps-shadow: none;
  }

  /* The menu, sections and footer share the same left and right edges. */
  .public-text .landing-cinematic-header .lp-container,
  .public-text .lp-footer .lp-container,
  .public-text .ps-inner {
    width: 100%;
    max-width: calc(var(--ps-width) + 2 * var(--ps-pad)) !important;
    margin-inline: auto !important;
    padding-inline: var(--ps-pad) !important;
  }

  .ps-section {
    padding-block: clamp(3.5rem, 9vh, 6rem);
    background: var(--ps-surface);
    color: var(--cine-text);
    scroll-margin-top: 83px;
  }

  .ps-section--tint {
    background: var(--ps-tint);
  }

  .ps-head {
    max-width: 50rem;
    margin-bottom: clamp(2rem, 5vh, 3rem);
  }

  .ps-kicker {
    margin: 0 0 0.75rem;
    font-size: 1rem;
    font-weight: 600;
    color: var(--ps-accent-text);
  }

  .public-text .ps-head h2 {
    margin: 0;
    font-size: var(--lp-h2-size);
    line-height: 1.2;
    letter-spacing: -0.02em;
    text-wrap: balance;
  }

  .ps-lead {
    margin: 1rem 0 0;
    font-size: 1.25rem;
    line-height: 1.6;
    color: var(--cine-body);
    text-wrap: pretty;
  }

  .public-text .ps-section h3 {
    margin: 0;
    font-size: 1.1875rem;
    line-height: 1.35;
    letter-spacing: -0.01em;
    color: var(--cine-text);
  }

  .ps-section p {
    text-wrap: pretty;
  }

  .ps-card p,
  .ps-step p,
  .ps-row-text p {
    margin: 0.625rem 0 0;
    font-size: 1.125rem;
    line-height: 1.6;
    color: var(--cine-body);
  }

  .ps-grid {
    display: grid;
    gap: 1.5rem;
  }

  .ps-grid + .ps-row,
  .ps-window + .ps-grid {
    margin-top: 2.5rem;
  }

  .ps-grid--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ps-grid--3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .ps-grid--4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }

  .ps-card {
    display: flex;
    flex-direction: column;
    padding: 1.75rem;
    border: 1px solid var(--ps-line);
    border-radius: 1rem;
    background: var(--ps-surface);
    text-align: left;
  }

  .ps-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    margin-bottom: 1.125rem;
    border-radius: 0.75rem;
    background: color-mix(in srgb, var(--cine-accent) 12%, transparent);
    color: var(--ps-accent-text);
  }

  /* Exam and product links */
  .ps-link-card {
    width: 100%;
    padding: 2rem;
    font-family: inherit;
    color: inherit;
    cursor: pointer;
    box-shadow: var(--ps-shadow);
    transition: border-color 0.2s ease, transform 0.2s ease;
  }

  .ps-link-card:hover {
    border-color: var(--cine-accent);
    transform: translateY(-2px);
  }

  .public-text .ps-section .ps-link-card h3 {
    font-size: 1.625rem;
  }

  .ps-checks {
    display: grid;
    gap: 0.625rem;
    margin: 1.25rem 0 1.5rem;
    padding: 0;
    list-style: none;
    font-size: 1.125rem;
  }

  .ps-checks li {
    display: flex;
    align-items: center;
    gap: 0.625rem;
  }

  .ps-checks svg {
    flex: none;
    color: var(--ps-good);
  }

  .ps-more {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    margin-top: auto;
    font-size: 1.125rem;
    font-weight: 600;
    color: var(--ps-accent-text);
  }

  /* Text beside a product view */
  .ps-row {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    gap: clamp(2rem, 5vw, 5rem);
    align-items: center;
  }

  .ps-row + .ps-row {
    margin-top: clamp(3rem, 8vh, 5rem);
  }

  .ps-row--flip {
    grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
  }

  .ps-row--flip .ps-row-text {
    order: 2;
  }

  .ps-row > .ps-head {
    margin: 0;
  }

  .public-text .ps-section .ps-row-text h3 {
    font-size: clamp(1.375rem, 1.8vw, 1.625rem);
  }

  .ps-row-text p {
    font-size: 1.1875rem;
  }

  /* ── Product views ── */
  .ps-window {
    overflow: hidden;
    border: 1px solid var(--ps-line);
    border-radius: 1rem;
    background: var(--ps-surface);
    box-shadow: var(--ps-shadow);
    font-size: 1.0625rem;
    line-height: 1.5;
    text-align: left;
  }

  .ps-window-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem 1.25rem;
    background: var(--ps-dark);
    color: #fff;
    font-size: 1rem;
    font-weight: 600;
  }

  .ps-window-bar span:last-child {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 400;
    color: #dcd8e8;
  }

  .ps-window-body {
    padding: 1.5rem;
  }

  .ps-split {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ps-split > :last-child {
    border-left: 1px solid var(--ps-line);
    background: var(--ps-tint);
  }

  .ps-stem {
    margin: 0 0 1.125rem;
    font-size: 1.1875rem;
    font-weight: 600;
    color: var(--cine-text);
  }

  .ps-options,
  .ps-reasons {
    display: grid;
    gap: 0.625rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ps-option {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 0.875rem;
    border: 1px solid var(--ps-line);
    border-radius: 0.625rem;
  }

  .ps-letter {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    border: 1px solid var(--ps-line);
    font-size: 1rem;
    font-weight: 600;
  }

  .ps-option svg {
    flex: none;
    margin-left: auto;
    color: var(--ps-good);
  }

  .ps-option--correct {
    border-color: var(--ps-good);
    background: color-mix(in srgb, var(--ps-good) 9%, transparent);
    font-weight: 600;
  }

  .ps-option--correct .ps-letter {
    border-color: #15803d;
    background: #15803d;
    color: #fff;
  }

  .ps-option--chosen {
    border-color: var(--cine-accent);
    background: color-mix(in srgb, var(--cine-accent) 9%, transparent);
    font-weight: 600;
  }

  .ps-option--chosen .ps-letter {
    border-color: var(--cine-accent);
    background: var(--cine-accent);
    color: #fff;
  }

  .ps-window-title {
    margin: 0 0 1.125rem;
    font-size: 1.1875rem;
    font-weight: 700;
    color: var(--cine-text);
  }

  .ps-reasons {
    gap: 1rem;
  }

  .ps-reasons strong {
    display: block;
    color: var(--cine-text);
  }

  .ps-reasons em {
    font-style: normal;
    color: var(--ps-bad);
  }

  .ps-reasons .is-correct em {
    color: var(--ps-good);
  }

  .ps-bars {
    display: grid;
    gap: 1.125rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ps-bar-label {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 0.375rem;
  }

  .ps-bar-label strong {
    font-variant-numeric: tabular-nums;
  }

  .ps-bar-track {
    height: 0.625rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--cine-accent) 12%, transparent);
    overflow: hidden;
  }

  .ps-bar-fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--cine-accent);
  }

  .is-low .ps-bar-fill {
    background: var(--ps-warn);
  }

  .ps-note {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    margin: 1.375rem 0 0;
    padding-top: 1.125rem;
    border-top: 1px solid var(--ps-line);
    color: var(--cine-body);
  }

  .ps-note svg {
    flex: none;
    color: var(--ps-warn);
  }

  .ps-field + .ps-field {
    margin-top: 1.25rem;
  }

  .ps-field-label {
    display: block;
    margin-bottom: 0.625rem;
    font-weight: 600;
  }

  .ps-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .ps-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.375rem 0.875rem;
    border: 1px solid var(--ps-line);
    border-radius: 999px;
  }

  .ps-chip--on {
    border-color: var(--cine-accent);
    background: color-mix(in srgb, var(--cine-accent) 12%, transparent);
    color: var(--ps-accent-text);
    font-weight: 600;
  }

  .ps-diagram {
    display: block;
    width: 100%;
    padding: 0;
    overflow: hidden;
    border: 1px solid var(--ps-line);
    border-radius: 1rem;
    background: #fff;
    box-shadow: var(--ps-shadow);
    cursor: zoom-in;
  }

  .ps-diagram img {
    display: block;
    width: 100%;
    aspect-ratio: 130 / 59;
    object-fit: cover;
    object-position: center 20%;
  }

  .ps-diagram span {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 0.75rem 1.25rem;
    background: var(--ps-dark);
    color: #fff;
    font-size: 1rem;
    font-weight: 600;
  }

  /* ── Steps ── */
  .ps-steps {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 2rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ps-step {
    position: relative;
  }

  .ps-step-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    margin-bottom: 1.125rem;
    border-radius: 50%;
    background: var(--cine-accent);
    color: #fff;
    font-size: 1.1875rem;
    font-weight: 700;
  }

  .ps-step:not(:last-child)::after {
    content: "";
    position: absolute;
    top: 1.375rem;
    left: 3.5rem;
    right: -1.25rem;
    height: 2px;
    background: var(--ps-line);
  }

  /* ── Reviews ── */
  .ps-review {
    margin: 0;
    justify-content: space-between;
    gap: 1.5rem;
  }

  .ps-review blockquote {
    margin: 0;
    font-size: 1.1875rem;
    line-height: 1.6;
    color: var(--cine-text);
  }

  .ps-review figcaption {
    display: flex;
    align-items: center;
    gap: 0.875rem;
    font-size: 1.0625rem;
    line-height: 1.4;
    color: var(--cine-body);
  }

  .ps-review figcaption strong {
    display: block;
    color: var(--cine-text);
  }

  .ps-avatar {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 50%;
    background: color-mix(in srgb, var(--cine-accent) 14%, transparent);
    color: var(--ps-accent-text);
    font-weight: 700;
  }

  .ps-stars {
    display: flex;
    gap: 0.25rem;
    margin-bottom: 0.875rem;
    color: #e5a13a;
  }

  /* ── Questions and answers ── */
  .ps-faq {
    display: grid;
    grid-template-columns: minmax(0, 4fr) minmax(0, 7fr);
    gap: clamp(2rem, 5vw, 5rem);
    align-items: start;
  }

  .ps-faq .ps-head {
    margin: 0;
  }

  .ps-faq-item {
    border-bottom: 1px solid var(--ps-line);
  }

  .ps-faq-item:first-child {
    border-top: 1px solid var(--ps-line);
  }

  .ps-faq-item button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.5rem;
    width: 100%;
    padding: 1.25rem 0;
    border: 0;
    background: none;
    font-family: inherit;
    font-size: 1.1875rem;
    font-weight: 600;
    line-height: 1.4;
    text-align: left;
    color: var(--cine-text);
    cursor: pointer;
  }

  .ps-faq-item button svg {
    flex: none;
    color: var(--ps-accent-text);
    transition: transform 0.2s ease;
  }

  .ps-faq-item button[aria-expanded="true"] svg {
    transform: rotate(180deg);
  }

  .ps-faq-item p {
    margin: 0;
    padding: 0 2.5rem 1.375rem 0;
    font-size: 1.125rem;
    line-height: 1.65;
    color: var(--cine-body);
  }

  /* ── Closing band and footer ── */
  .ps-cta {
    padding-block: clamp(3.5rem, 10vh, 6rem);
    background: linear-gradient(120deg, var(--ps-dark), color-mix(in srgb, var(--color-primary-900) 80%, #0a0810));
    text-align: center;
  }

  .public-text .ps-cta h2 {
    margin: 0;
    font-size: var(--lp-h2-size);
    line-height: 1.2;
    letter-spacing: -0.02em;
    color: #fff;
  }

  .ps-cta p {
    max-width: 44rem;
    margin: 1rem auto 0;
    font-size: 1.25rem;
    line-height: 1.6;
    color: #e4e0ee;
  }

  .ps-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.875rem;
    margin-top: 2rem;
  }

  .ps-btn {
    padding: 0.875rem 1.75rem;
    border: 1px solid #fff;
    border-radius: 999px;
    background: #fff;
    color: var(--ps-dark);
    font-family: inherit;
    font-size: 1.125rem;
    font-weight: 600;
    line-height: 1.3;
    cursor: pointer;
    transition: background 0.2s ease;
  }

  .ps-btn:hover {
    background: #ece8f6;
  }

  .ps-btn--outline {
    border-color: rgba(255, 255, 255, 0.5);
    background: transparent;
    color: #fff;
  }

  .ps-btn--outline:hover {
    background: rgba(255, 255, 255, 0.12);
  }

  .ps-text-btn {
    margin-top: 1.5rem;
    padding: 0.25rem;
    border: 0;
    background: none;
    font-family: inherit;
    font-size: 1.125rem;
    text-decoration: underline;
    text-underline-offset: 0.25em;
    color: #e4e0ee;
    cursor: pointer;
  }

  .public-text .lp-footer {
    --cine-bg: var(--ps-dark);
    --cine-text: #fff;
    --cine-border: rgba(255, 255, 255, 0.14);
    --mkt-border: rgba(255, 255, 255, 0.14);
    --mkt-text: #fff;
    --mkt-footer-text: #d6d2e2;
    --mkt-footer-muted: #d6d2e2;
  }

  .public-text .lp-footer p,
  .public-text .lp-footer li,
  .public-text .lp-footer li button,
  .public-text .lp-footer li a {
    font-size: 1.0625rem !important;
  }

  .public-text .lp-footer li button:hover,
  .public-text .lp-footer li a:hover {
    color: #fff !important;
  }

  .public-text .ps-section :focus-visible,
  .public-text .ps-cta :focus-visible {
    outline: 3px solid var(--cine-accent);
    outline-offset: 3px;
  }

  .public-text .ps-cta :focus-visible {
    outline-color: #fff;
  }

  /* ── FCPS-1 and MDMS: photo at the top ── */
  .ps-banner {
    position: relative;
    display: flex;
    align-items: center;
    min-height: min(40rem, calc(100vh - 83px - 8.5rem));
    overflow: hidden;
    background: var(--ps-dark);
  }

  .ps-banner > img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 20%;
  }

  .ps-banner::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 1;
    background: linear-gradient(
      100deg,
      color-mix(in srgb, var(--ps-dark) 95%, transparent) 0%,
      color-mix(in srgb, var(--ps-dark) 84%, transparent) 38%,
      color-mix(in srgb, var(--ps-dark) 30%, transparent) 68%,
      color-mix(in srgb, var(--ps-dark) 10%, transparent) 100%
    );
  }

  .ps-banner .ps-inner {
    position: relative;
    z-index: 2;
    padding-block: 3rem;
  }

  .ps-banner .ps-inner > * {
    max-width: 38rem;
  }

  .ps-banner .ps-kicker {
    color: var(--color-primary-200);
  }

  .public-text .ps-banner h1 {
    margin: 0;
    font-size: clamp(1.75rem, 3vw, 2.75rem);
    line-height: 1.18;
    letter-spacing: -0.02em;
    text-wrap: balance;
    color: #fff;
  }

  .ps-banner h1 span {
    color: var(--color-primary-300);
  }

  .ps-banner .ps-lead {
    color: #ece9f4;
  }

  .ps-banner .ps-actions {
    justify-content: flex-start;
  }

  .ps-stats {
    background: var(--ps-dark);
    border-top: 1px solid rgba(255, 255, 255, 0.14);
    color: #fff;
  }

  .ps-stats dl {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1.5rem;
    margin: 0;
    padding-block: 1.75rem;
  }

  .ps-stats dl > div {
    display: flex;
    flex-direction: column-reverse;
    justify-content: flex-end;
  }

  .ps-stats dd {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 700;
    line-height: 1.2;
    color: var(--color-primary-300);
  }

  .ps-stats dt {
    margin-top: 0.375rem;
    font-size: 1.0625rem;
    line-height: 1.4;
    color: #e4e0ee;
  }

  @media (max-width: 1100px) {
    .ps-grid--4,
    .ps-steps {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .ps-step::after {
      display: none;
    }
  }

  @media (max-width: 900px) {
    .ps-grid--2,
    .ps-grid--3,
    .ps-row,
    .ps-row--flip,
    .ps-split,
    .ps-faq {
      grid-template-columns: minmax(0, 1fr);
    }

    .ps-row--flip .ps-row-text {
      order: 0;
    }

    .ps-split > :last-child {
      border-left: 0;
      border-top: 1px solid var(--ps-line);
    }

    .ps-stats dl {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .ps-banner {
      min-height: 0;
    }

    .ps-banner::before {
      background: color-mix(in srgb, var(--ps-dark) 82%, transparent);
    }
  }

  @media (max-width: 640px) {
    .ps-grid--4,
    .ps-steps {
      grid-template-columns: minmax(0, 1fr);
    }

    .ps-card,
    .ps-link-card,
    .ps-window-body {
      padding: 1.25rem;
    }

    .ps-actions,
    .ps-btn {
      width: 100%;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ps-link-card,
    .ps-faq-item button svg {
      transition: none;
    }
  }
`;
