/* ==========================================================================
   PurinStudy — Design Tokens & Pudding Physics
   Aesthetic: Tactile Japanese Stationery (Pompompurin Edition)
   Themes: Day Custard (default) & Night Roasted Caramel ([data-theme="dark"])
   ========================================================================== */

:root,
[data-theme="light"] {
  color-scheme: light;

  /* --- Palette: Surfaces --- */
  --bg-canvas: #FFF9E6;          /* Warm Custard Cream */
  --surface-card: #FFFDF7;       /* Crisp Vanilla Cardstock */
  --surface-elevated: #FFF3D1;   /* Toasted Custard (hover / folder tabs) */
  --surface-code: #F5EDD6;       /* Code & Formula Block Surface */
  --surface-cloze: #FDECC8;      /* Cloze Blank Highlight Pill */
  --surface-overlay: rgba(92, 58, 33, 0.35);

  /* --- Palette: Ink & Borders --- */
  --ink-primary: #5C3A21;        /* Beret Brown (AAA contrast on Vanilla) */
  --ink-secondary: #825D41;      /* Soft Chestnut (captions, metadata) */
  --ink-muted: #A6866C;          /* Light Caramel (placeholders, hints) */
  --ink-on-accent: #5C3A21;      /* Bold ink on Purin Gold buttons */
  --border-ink-color: #5C3A21;   /* Crisp 2px stationery outline */
  --border-subtle: #E6CFA8;      /* Soft dividers & folder rims */

  /* --- Palette: Brand Accents --- */
  --accent-purin: #F6C445;       /* Signature Pompompurin Gold */
  --accent-purin-hover: #EAB432; /* Pressed / Hover Gold */
  --accent-chestnut: #7B4B2A;    /* Hard-offset shadow & keycap border */
  --accent-blush: #F4A28C;       /* Subtle cheek/streak highlight */

  /* --- Palette: Semantic Study States (No Punitive Red) --- */
  --state-matcha: #4E9A67;       /* Correct / Mastered */
  --state-matcha-bg: #EAF5ED;
  --state-apricot: #D97724;      /* Pudding Break Remediation */
  --state-apricot-bg: #FDF0E2;
  --state-sky: #4D8BBF;          /* Info / AI Streaming Badge */
  --state-sky-bg: #EAF3FA;

  /* --- Tactile Borders & Hard-Offset Ink Shadows (NO blurry gray shadows) --- */
  --border-ink: 2px solid var(--border-ink-color);
  --border-hairline: 1.5px solid var(--border-subtle);
  --shadow-hard-sm: 0 2px 0 var(--accent-chestnut);
  --shadow-hard-md: 0 4px 0 var(--accent-chestnut);
  --shadow-hard-lg: 0 6px 0 var(--accent-chestnut);
  --shadow-hard-pressed: 0 1px 0 var(--accent-chestnut);
  --shadow-matcha: 0 4px 0 #356E48;
  --shadow-apricot: 0 4px 0 #9E5214;

  /* --- Paper Grain Opacity --- */
  --grain-opacity: 0.035;
}

/* ==========================================================================
   Night Theme: Roasted Caramel (Low-Blue-Light Late-Night Study)
   ========================================================================== */
[data-theme="dark"] {
  color-scheme: dark;

  /* --- Palette: Surfaces --- */
  --bg-canvas: #221812;          /* Dark Espresso Desk */
  --surface-card: #2E2119;       /* Roasted Caramel Cardstock */
  --surface-elevated: #3A2A20;   /* Lifted Folder / Hover State */
  --surface-code: #3C2B20;       /* Code & Formula Block Surface */
  --surface-cloze: #4C3625;      /* Cloze Blank Highlight Pill */
  --surface-overlay: rgba(15, 9, 6, 0.65);

  /* --- Palette: Ink & Borders --- */
  --ink-primary: #F4E8D1;        /* Warm Whipped Cream Text */
  --ink-secondary: #CBB59B;      /* Soft Oat Milk */
  --ink-muted: #987F68;          /* Muted Cocoa */
  --ink-on-accent: #3B2314;      /* Deep Beret Ink on Gold Buttons */
  --border-ink-color: #6D4E3A;   /* Warm Toasted Caramel Outline */
  --border-subtle: #4A3528;      /* Subtle Divider */

  /* --- Palette: Brand Accents --- */
  --accent-purin: #F6C445;       /* Purin Gold retains warmth in dark mode */
  --accent-purin-hover: #FFD05B;
  --accent-chestnut: #140D09;    /* Deep Espresso Hard Shadow */
  --accent-blush: #E08B75;

  /* --- Palette: Semantic Study States --- */
  --state-matcha: #63B57E;
  --state-matcha-bg: #1F3527;
  --state-apricot: #E88D3F;
  --state-apricot-bg: #3D2616;
  --state-sky: #6BA7DB;
  --state-sky-bg: #1D2E3D;

  /* --- Tactile Borders & Hard-Offset Shadows --- */
  --border-ink: 2px solid var(--border-ink-color);
  --border-hairline: 1.5px solid var(--border-subtle);
  --shadow-hard-sm: 0 2px 0 var(--accent-chestnut);
  --shadow-hard-md: 0 4px 0 var(--accent-chestnut);
  --shadow-hard-lg: 0 6px 0 var(--accent-chestnut);
  --shadow-hard-pressed: 0 1px 0 var(--accent-chestnut);
  --shadow-matcha: 0 4px 0 #162B1D;
  --shadow-apricot: 0 4px 0 #29170A;

  /* --- Paper Grain Opacity --- */
  --grain-opacity: 0.045;
}

/* ==========================================================================
   Shared Scale Tokens (Typography, Spacing, Radii, Motion, Z-Index)
   ========================================================================== */
:root {
  /* --- Font Families --- */
  --font-display: "Nunito", "Quicksand", ui-rounded, system-ui, sans-serif;
  --font-body: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;

  /* --- Type Scale --- */
  --text-xs: 0.75rem;      /* 12px — badges, keycaps, interval hints */
  --text-sm: 0.875rem;     /* 14px — secondary labels, remediation body */
  --text-base: 1rem;       /* 16px — default body & MCQ options */
  --text-lg: 1.1875rem;    /* 19px — active flashcard prompt */
  --text-xl: 1.375rem;     /* 22px — screen headers, deck titles */
  --text-2xl: 1.75rem;     /* 28px — streak counters, hero stats */

  --leading-tight: 1.25;
  --leading-snug: 1.4;
  --leading-relaxed: 1.6;

  /* --- Spacing Scale (4px Base Grid) --- */
  --space-1: 0.25rem;      /* 4px */
  --space-2: 0.5rem;       /* 8px */
  --space-3: 0.75rem;      /* 12px */
  --space-4: 1rem;         /* 16px */
  --space-5: 1.25rem;      /* 20px */
  --space-6: 1.5rem;       /* 24px */
  --space-8: 2rem;         /* 32px */
  --space-10: 2.5rem;      /* 40px */

  /* --- Chubby Stationery Radii --- */
  --radius-sm: 10px;       /* Keycaps, inline cloze pills, code blocks */
  --radius-md: 16px;       /* Tactile buttons, inputs, MCQ pills */
  --radius-lg: 24px;       /* Flashcards, modals, deck folders */
  --radius-pill: 9999px;   /* Progress bars, status chips */

  /* --- Cross-Device Layout & Safe-Area Tokens --- */
  --stage-max-width: 640px;
  --tap-target-min: 48px;
  --chrome-top-height: 56px;
  --dock-bottom-height: 96px;
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);

  /* --- "Pudding Physics" Motion Curves & Durations --- */
  --ease-pudding: cubic-bezier(0.34, 1.56, 0.64, 1);    /* Elastic overshoot */
  --ease-card-flip: cubic-bezier(0.22, 1, 0.36, 1);     /* Crisp index card turn */
  --ease-smooth: cubic-bezier(0.4, 0, 0.2, 1);

  --dur-tap: 160ms;
  --dur-flip: 260ms;
  --dur-enter: 280ms;
  --dur-remediate: 300ms;

  /* --- Z-Index Layers --- */
  --z-base: 1;
  --z-mascot-behind: 5;
  --z-card: 10;
  --z-mascot-paws: 12;     /* Overlaps card top border */
  --z-dock: 20;
  --z-drawer: 40;
  --z-modal: 60;
  --z-toast: 80;
}

/* ==========================================================================
   Tactile Paper Grain Background Layer
   ========================================================================== */
.bg-paper-grain {
  background-color: var(--bg-canvas);
  position: relative;
}

.bg-paper-grain::before {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  opacity: var(--grain-opacity);
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}

/* ==========================================================================
   Core Tactile Primitives (Anti-Generic-UI Building Blocks)
   ========================================================================== */
.card-stationery {
  background-color: var(--surface-card);
  color: var(--ink-primary);
  border: var(--border-ink);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-hard-md);
}

.btn-pudding {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: var(--tap-target-min);
  padding: 0 var(--space-5);
  font-family: var(--font-display);
  font-weight: 800;
  font-size: var(--text-base);
  color: var(--ink-on-accent);
  background-color: var(--accent-purin);
  border: var(--border-ink);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-hard-md);
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform var(--dur-tap) var(--ease-pudding),
    box-shadow var(--dur-tap) var(--ease-smooth),
    background-color var(--dur-tap) var(--ease-smooth);
}

.btn-pudding:hover:not(:disabled) {
  background-color: var(--accent-purin-hover);
}

.btn-pudding:active:not(:disabled) {
  transform: translateY(3px) scale(1.02, 0.96);
  box-shadow: var(--shadow-hard-pressed);
}

.btn-pudding:focus-visible {
  outline: 3px solid var(--accent-purin);
  outline-offset: 2px;
}

.pill-cloze {
  display: inline-block;
  padding: 0 var(--space-2);
  margin: 0 2px;
  font-weight: 700;
  color: var(--ink-primary);
  background-color: var(--surface-cloze);
  border-bottom: 2.5px dashed var(--state-apricot);
  border-radius: var(--radius-sm);
}

/* ==========================================================================
   "Pudding Physics" Keyframes
   ========================================================================== */
@keyframes purin-squish {
  0%   { transform: scale(1, 1); }
  35%  { transform: scale(1.04, 0.94); }
  70%  { transform: scale(0.98, 1.02); }
  100% { transform: scale(1, 1); }
}

@keyframes purin-wobble {
  0%   { transform: rotate(0deg) scale(1); }
  25%  { transform: rotate(-4deg) scale(1.05, 0.95); }
  55%  { transform: rotate(3deg) scale(0.97, 1.03); }
  80%  { transform: rotate(-1.5deg) scale(1.01, 0.99); }
  100% { transform: rotate(0deg) scale(1); }
}

@keyframes purin-pop-in {
  0%   { opacity: 0; transform: translateY(12px) scale(0.95); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes purin-shake-apricot {
  0%, 100% { transform: translateX(0); }
  20%      { transform: translateX(-6px); }
  45%      { transform: translateX(6px); }
  70%      { transform: translateX(-4px); }
  88%      { transform: translateX(3px); }
}

@keyframes purin-beret-stamp {
  0%   { opacity: 0; transform: scale(1.4) rotate(-14deg); }
  65%  { opacity: 1; transform: scale(0.94) rotate(-6deg); }
  100% { opacity: 1; transform: scale(1) rotate(-8deg); }
}

.anim-squish { animation: purin-squish 220ms var(--ease-pudding); }
.anim-wobble { animation: purin-wobble 360ms var(--ease-pudding); }
.anim-pop-in { animation: purin-pop-in var(--dur-enter) var(--ease-pudding) both; }
.anim-shake  { animation: purin-shake-apricot var(--dur-remediate) var(--ease-smooth); }
.anim-stamp  { animation: purin-beret-stamp 320ms var(--ease-pudding) both; }

/* ==========================================================================
   Reduced Motion Accessibility Guardrail
   ========================================================================== */
@media (prefers-reduced-motion: reduce) {
  :root {
    --dur-tap: 80ms;
    --dur-flip: 150ms;
    --dur-enter: 150ms;
    --dur-remediate: 150ms;
  }

  .anim-squish,
  .anim-wobble,
  .anim-pop-in,
  .anim-shake,
  .anim-stamp {
    animation: none !important;
  }

  .btn-pudding:active:not(:disabled) {
    transform: translateY(2px);
  }
}