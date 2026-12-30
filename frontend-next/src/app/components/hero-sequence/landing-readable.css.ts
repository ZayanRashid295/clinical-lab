/**
 * Text sizes of the public pages (home, FCPS-1, MDMS and their product pages).
 * Loaded last. Reading text is about 20px and nothing is below 16px.
 */

/** The app shrinks its base text on short screens; the public pages keep the browser's full size. */
export const PUBLIC_ROOT_TEXT_CSS = `
  html:has(.public-text),
  html:has(.program-ui) {
    font-size: clamp(100%, 0.5vw + 9px, 112.5%) !important;
  }

  /* The sample questions form */
  .demo-lead-modal .modal-title {
    font-family: inherit !important;
    font-weight: 600;
  }

  /* Keeps the form clear of the menu bar on laptop screens. */
  @media (max-height: 860px) {
    .public-text .demo-lead-modal,
    .program-ui .demo-lead-modal {
      padding-block: 1rem !important;
    }

    .public-text .demo-lead-modal .modal-brand,
    .program-ui .demo-lead-modal .modal-brand,
    .public-text .demo-lead-modal .modal-title,
    .program-ui .demo-lead-modal .modal-title {
      margin-bottom: 0.75rem !important;
    }
  }

  .public-text .demo-lead-modal .field,
  .program-ui .demo-lead-modal .field {
    font-size: 1.125rem !important;
    color: #1f2937 !important;
  }

  .public-text .demo-lead-modal .field input,
  .public-text .demo-lead-modal .field select,
  .public-text .demo-lead-modal button[type="submit"],
  .program-ui .demo-lead-modal button[type="submit"] {
    font-size: 1.1875rem !important;
  }
`;

export const LANDING_READABLE_CSS = `
  ${PUBLIC_ROOT_TEXT_CSS}

  .medprep-landing-v2 .public-text,
  .medprep-landing-v2.public-text {
    --lp-h2-size: clamp(2.125rem, 3.6vw, 3.25rem);
    --lp-h2-lh: 1.15;
    --lp-h3-size: 1.5rem;
    --lp-h4-ui-size: 1.25rem;
    --lp-lead-size: 1.375rem;
    --lp-kicker-hero-size: 1rem;
    --lp-kicker-hero-tracking: 0.1em;
    --lp-kicker-section-size: 1rem;
    --lp-kicker-section-tracking: 0.08em;
    --lp-faq-q-size: 1.375rem;
    --lp-section-y: clamp(2.5rem, 7vh, 4.5rem);
    --lp-grid-gap: 1.5rem;
    --lp-grid-gap-lg: 2rem;
  }

  .public-text .cine-section-kicker {
    color: var(--cine-accent);
  }

  html.dark .public-text .cine-section-kicker,
  html.dark .public-text .cine-step-num,
  html.dark .public-text .cine-category-pick .cine-category-kicker,
  html.dark .public-text .cine-category-cta {
    color: color-mix(in srgb, var(--cine-accent) 55%, #fff);
  }

  .public-text .cine-text-block p,
  .public-text .cine-category-pick p,
  .public-text .cine-faq-answer,
  .public-text .cine-cross-sell p {
    font-size: 1.25rem;
    line-height: 1.6;
    color: var(--cine-body);
  }

  .public-text .cine-category-pick {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-start;
    padding: 2rem;
  }

  .public-text .cine-category-pick .lp-h3 {
    font-size: 2rem;
  }

  .public-text .cine-category-pick .cine-category-kicker {
    font-size: 1rem;
  }

  .public-text .cine-category-cta {
    margin-top: auto;
  }

  .public-text .cine-category-cta,
  .public-text .cine-step-num {
    font-size: 1.25rem;
  }

  .public-text .cine-quote-block blockquote {
    font-size: 1.375rem;
    line-height: 1.6;
  }

  .public-text .cine-testimonial-name {
    font-size: 1.25rem;
  }

  .public-text .cine-testimonial-role {
    font-size: 1.125rem;
    color: var(--cine-body);
  }

  .public-text .cine-resource-card__body h3 {
    font-size: 1.5rem;
  }

  .public-text .cine-resource-card__body p {
    font-size: 1.1875rem;
    color: var(--cine-body);
  }

  .public-text .cine-faq-list {
    max-width: 62rem;
  }

  .public-text .cine-faq-trigger span:last-child {
    font-size: 2rem;
    line-height: 1;
    color: var(--cine-accent);
  }

  .public-text .cine-section .hero-btn-primary,
  .public-text .cine-section .hero-btn-ghost,
  .public-text .hero-cinematic .hero-btn-primary,
  .public-text .hero-cinematic .hero-btn-ghost {
    font-size: 1.25rem;
    font-weight: 600;
  }

  .public-text .hero-cinematic .hero-cinematic-action-zone .hero-cinematic-stat-num {
    font-size: 1.75rem;
  }

  .public-text .hero-cinematic .hero-cinematic-action-zone .hero-cinematic-stat-label {
    font-size: 1.0625rem !important;
    letter-spacing: 0 !important;
    text-transform: none !important;
    opacity: 1 !important;
    text-wrap: wrap;
    hyphens: manual;
  }

  .public-text .hero-cinematic--brand .hero-cinematic-action-zone {
    max-width: 56rem;
  }

  /* Keeps the menu bar at the 83px that the first screen counts on. */
  .public-text .landing-cinematic-header .landing-cinematic-header-cta {
    padding-block: 0.5rem;
    line-height: 1.2;
  }

  /* Laptop screens: the home page's first screen still ends at the edge of the window. */
  @media (min-width: 769px) and (max-height: 860px) {
    .public-text .hero-cinematic--brand {
      --lp-h1-size: clamp(3rem, min(5.6vw, 11vh), 8rem);
      --lp-stack-lg: 1rem;
      --lp-stack-md: 0.5rem;
    }

    .public-text .hero-cinematic--brand .hero-btn-primary,
    .public-text .hero-cinematic--brand .hero-btn-ghost {
      padding-block: 0.75rem;
    }

    .public-text .hero-cinematic--brand .hero-cinematic-stat {
      padding-block: 0.5rem;
    }

    .public-text .hero-cinematic--brand .hero-cinematic-next {
      height: 2rem;
    }
  }

  /* ── Product pages: first screen ── */
  .public-text .hero-cinematic--program {
    --lp-h1-size: clamp(2.5rem, 4.2vw, 3.5rem);
    --lp-h1-max-w: 94vw;
    --lp-hero-sub-size: 1.375rem;
  }

  .public-text .hero-cinematic--program .hero-brand-subtitle--center {
    text-wrap: balance;
  }

  /* The floating cards stay behind the words instead of competing with them. */
  .public-text .hero-cinematic--program .hero-cinematic-blend-visual--program {
    opacity: 0.35;
  }

  .public-text .hero-cinematic--program .hero-cinematic-action-zone .hero-cinematic-stat-num {
    font-size: 1.5rem !important;
  }

  .public-text .hero-cinematic--program .hero-cinematic-stat {
    padding-inline: 0.375rem !important;
  }

  @media (min-width: 1201px) {
    .public-text .hero-cinematic--program .hero-content-3d--visual-right .hero-cinematic-action-zone {
      width: 100%;
      max-width: 620px;
      margin-inline: 0;
    }

    .public-text .hero-cinematic--program .hero-content-3d--visual-right .hero-cinematic-stats-rail {
      width: 100%;
      max-width: 620px;
      margin-top: 1rem;
    }

    .public-text .hero-cinematic--program .hero-content-3d--visual-right .hero-btn-primary,
    .public-text .hero-cinematic--program .hero-content-3d--visual-right .hero-btn-ghost {
      padding-inline: 1.375rem;
      font-size: 1.125rem;
    }
  }

  @media (min-width: 1024px) and (max-height: 860px) {
    .public-text .hero-cinematic--program .hero-content-3d:not(.hero-content-3d--visual-right) .monitor-mockup,
    .public-text .hero-cinematic--program .hero-content-3d:not(.hero-content-3d--visual-right) .monitor-mockup-trigger {
      max-width: 240px !important;
    }

    .public-text .hero-cinematic--program .hero-content-3d:not(.hero-content-3d--visual-right) .hero-brand-subtitle--center {
      max-width: min(74rem, 94vw) !important;
      font-size: 1.25rem !important;
    }

    .public-text .hero-cinematic--program .hero-cinematic-copy--center {
      max-width: min(76rem, 96vw);
    }
  }

  .public-text #categories .cine-section-inner {
    padding-bottom: var(--lp-section-y);
  }

  .public-text .hero-cinematic-next {
    color: var(--cine-text);
  }

  .public-text .lp-footer p,
  .public-text .lp-footer li,
  .public-text .lp-footer li button,
  .public-text .lp-footer li a {
    font-size: 1.1875rem !important;
  }

  .public-text .lp-footer p {
    max-width: 28rem !important;
    color: var(--mkt-footer-text) !important;
  }

  @media (max-width: 1200px) {
    .public-text .cine-text-grid--4 {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 900px) {
    .public-text .cine-text-grid--3 {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .medprep-landing-v2 .public-text,
    .medprep-landing-v2.public-text {
      --lp-h2-size: clamp(2rem, 8.5vw, 2.5rem);
      --lp-lead-size: 1.25rem;
      --lp-faq-q-size: 1.25rem;
    }

    .public-text .cine-text-grid--4 {
      grid-template-columns: 1fr;
    }

    .public-text .hero-cinematic--brand .hero-btn-primary,
    .public-text .hero-cinematic--brand .hero-btn-ghost {
      padding-block: 0.75rem;
    }

    .public-text .hero-cinematic--brand .hero-cinematic-stat {
      padding-block: 0.5rem;
    }

    .public-text .cine-text-block p,
    .public-text .cine-category-pick p,
    .public-text .cine-faq-answer {
      font-size: 1.1875rem;
    }

    .public-text .cine-quote-block blockquote {
      font-size: 1.25rem;
    }

    .public-text .cine-category-pick {
      padding: 1.5rem;
    }
  }
`;
