/**
 * Text sizes of the public pages (home, FCPS-1, MDMS-1 and their product pages).
 * Loaded last. Reading text is about 20px and nothing is below 16px.
 */

/** Headings of the public pages; loaded with a <link> in each page's <Head>. */
export const HEADING_FONT_URL =
  "https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;900&display=swap";

/** The app shrinks its base text on short screens; the public pages keep the browser's full size. */
export const PUBLIC_ROOT_TEXT_CSS = `
  html:has(.public-text) {
    font-size: clamp(100%, 0.5vw + 9px, 106.25%) !important;
  }

  /* The sample questions form */
  .demo-lead-modal .modal-title {
    font-family: "Montserrat", "Source Sans 3", sans-serif !important;
    font-size: 1.125rem !important;
    font-weight: 600 !important;
  }

  /* Above the menu bar, and scrolls when the form is taller than the screen. */
  .public-text .demo-lead-modal-overlay {
    z-index: 300 !important;
    overflow-y: auto;
    align-items: flex-start !important;
  }

  .public-text .demo-lead-modal-overlay .demo-lead-modal {
    margin-block: auto;
  }

  /* Keeps the form clear of the menu bar on laptop screens. */
  @media (max-height: 860px) {
    .public-text .demo-lead-modal{
      padding-block: 1rem !important;
    }

    .public-text .demo-lead-modal .modal-brand,
    .public-text .demo-lead-modal .modal-title{
      margin-bottom: 0.75rem !important;
    }
  }

  .public-text .demo-lead-modal {
    max-width: min(480px, calc(100vw - 2rem)) !important;
  }

  .public-text .demo-lead-modal .field{
    font-size: 0.875rem !important;
    color: #1f2937 !important;
  }

  .public-text .demo-lead-modal .field input,
  .public-text .demo-lead-modal .field select{
    height: 2.5rem;
    margin-top: 0.25rem;
    padding: 0 0.75rem !important;
    font-size: 0.9375rem !important;
  }

  .public-text .demo-lead-modal button[type="submit"]{
    min-height: 0 !important;
    height: 2.5rem;
    padding: 0 1.5rem !important;
    font-size: 0.9375rem !important;
    box-shadow: none !important;
  }

  /* Phones zoom into a field whose text is smaller than 16px. */
  @media (max-width: 640px) {
    .public-text .demo-lead-modal .field input,
    .public-text .demo-lead-modal .field select{
      font-size: 1rem !important;
    }
  }
`;

export const LANDING_READABLE_CSS = `
  ${PUBLIC_ROOT_TEXT_CSS}

  .medprep-landing-v2 .public-text,
  .medprep-landing-v2.public-text {
    --lp-h1-weight: 900;
    --lp-h1-tracking: -0.02em;
    --lp-h2-size: clamp(1.75rem, 2.6vw, 2.5rem);
    --lp-h2-lh: 1.2;
    --lp-h2-weight: 900;
    --lp-h2-tracking: -0.02em;
    --lp-h3-size: 1.25rem;
    --lp-h3-weight: 900;
    --lp-h3-tracking: -0.01em;
    --lp-h4-ui-weight: 900;
    --lp-h4-ui-size: 1.125rem;
    --lp-lead-size: 1.25rem;
    --lp-kicker-hero-size: 1rem;
    --lp-kicker-hero-tracking: 0.1em;
    --lp-kicker-section-size: 1rem;
    --lp-kicker-section-tracking: 0.08em;
    --lp-faq-q-size: 1.25rem;
    --lp-section-y: clamp(2.5rem, 7vh, 4.5rem);
    --lp-grid-gap: 1.5rem;
    --lp-grid-gap-lg: 2rem;
  }

  .public-text h1,
  .public-text h2,
  .public-text h3,
  .public-text h4 {
    font-family: "Montserrat", "Source Sans 3", sans-serif;
    font-weight: 900;
  }

  .public-text .hero-cinematic .hero-btn-primary,
  .public-text .hero-cinematic .hero-btn-ghost {
    font-size: 1.125rem;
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
    font-size: 1.0625rem;
    line-height: 1.2;
  }

  .public-text .hero-cinematic--brand {
    --lp-h1-size: clamp(1.75rem, min(8.4vw, 11vh), 4.25rem);
    --lp-h1-weight: 900;
    --lp-h1-tracking: -0.02em;
    --lp-h1-lh: 1.12;
    --lp-h1-max-w: 11.6em;
  }

  @media (min-width: 769px) {
    .public-text .hero-cinematic--brand {
      --lp-h1-size: clamp(2.5rem, min(4.8vw, 10.5vh), 6.5rem);
    }
  }

  /* Laptop screens: the home page's first screen still ends at the edge of the window. */
  @media (min-width: 769px) and (max-height: 860px) {
    .public-text .hero-cinematic--brand {
      --lp-h1-size: clamp(2.25rem, min(4.6vw, 9.5vh), 6.5rem);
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
    --lp-h1-size: clamp(1.75rem, 2.8vw, 2.625rem);
    --lp-h1-max-w: 94vw;
    --lp-hero-sub-size: 1.25rem;
    --lp-hero-program-inset-top: clamp(1.5rem, 5vh, 4rem);
    --lp-hero-program-inset-bottom: clamp(1.5rem, 5vh, 3rem);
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

  /* MDMS-1: the words start under the logo, close together beside the clipboard. */
  @media (min-width: 901px) {
    .medprep-landing-v2 .public-text .hero-cinematic--program .hero-cinematic-composition:has(.hero-content-3d--visual-right) {
      padding-inline: var(--ps-pad) !important;
    }

    .public-text .hero-cinematic--program .hero-cinematic-copy--center:has(.hero-content-3d--visual-right) {
      max-width: none;
      margin-inline: 0;
    }

    .public-text .hero-cinematic--program .hero-content-3d--visual-right {
      width: 100%;
      max-width: var(--ps-width);
      padding-inline: 0;
    }

    .public-text .hero-cinematic--program .hero-content-3d--visual-right .cine-content-3d-rig {
      row-gap: 0;
    }

    .public-text .hero-cinematic--program .hero-content-3d--visual-right .hero-cinematic-action-zone {
      align-self: start;
    }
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
      max-width: 420px !important;
    }

    .public-text .hero-cinematic--program .monitor-mockup__neck {
      height: 36px;
    }

    .public-text .hero-cinematic--program .hero-content-3d:not(.hero-content-3d--visual-right) .hero-cinematic-title-zone {
      margin: 0 !important;
      padding: 0;
    }

    .public-text .hero-cinematic--program .hero-brand-kicker {
      margin-bottom: 0.5rem !important;
    }

    .public-text .hero-cinematic--program .hero-content-3d:not(.hero-content-3d--visual-right) .hero-brand-subtitle--center {
      max-width: min(74rem, 94vw) !important;
      font-size: 1.1875rem !important;
    }

    .public-text .hero-cinematic--program .hero-cinematic-copy--center {
      max-width: min(76rem, 96vw);
    }
  }

  .public-text .hero-cinematic-next {
    color: var(--cine-text);
  }

  .public-text .lp-footer p {
    max-width: 28rem !important;
    color: var(--mkt-footer-text) !important;
  }

  @media (max-width: 640px) {
    .medprep-landing-v2 .public-text,
    .medprep-landing-v2.public-text {
      --lp-h2-size: clamp(1.625rem, 7.2vw, 2rem);
      --lp-lead-size: 1.1875rem;
      --lp-faq-q-size: 1.1875rem;
    }

    .public-text .hero-cinematic--brand .hero-btn-primary,
    .public-text .hero-cinematic--brand .hero-btn-ghost {
      padding-block: 0.75rem;
    }

    .public-text .hero-cinematic--brand .hero-cinematic-stat {
      padding-block: 0.5rem;
    }
  }
`;
