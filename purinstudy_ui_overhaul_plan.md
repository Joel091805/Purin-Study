# Purin Study — Phase 6: Massive UI/UX Overhaul & QA Master Plan

> **Document Purpose:** Canonical architectural and visual specification for elevating **Purin Study** from a functional v1 prototype (3/10) into a flagship, tactile, Pompompurin-themed study application (10/10) across Desktop Web, iPhone 13 Safari PWA, and Capacitor Native builds.
> **Location:** Root folder (`./purinstudy_ui_overhaul_plan.md`)
> **Baseline:** Built strictly on top of the verified **Phase 5** codebase (`project_context.md`). **Do not break** existing Dexie schemas, `ts-fsrs` v6 scheduling, 100% verbatim reviewer parsing, $0-cost Gemini free-tier routing, Firebase Cloud Sync, 1-click Firestore Share Codes, or Capacitor native bridges.

---

## 1. The 10/10 Golden Standard (Design & Engineering Pillars)

Every visual, motion, and structural change in Phase 6 must satisfy five non-negotiable pillars:

1. **Unmistakable Pompompurin World (Not Stickers on Boxes):**
   * Pompompurin must feel present from the first millisecond (a smooth, skippable pudding-bounce intro animation on cold launch) through every study interaction (tappable Home desk companion, expressive Study Stage reactions, Muffin/beret/pudding micro-accents, and warm stationery ambience).
   * Replace the flat, empty `#FFF9E6` / `#221812` void with a **Living Japanese Stationery Canvas**: subtle warm notebook dot-grid texture + ultra-soft, low-opacity floating ambient watermarks (beret, caramel pudding, paw prints, tiny sparkles) that breathe gently without distracting from text.
2. **Gizmo-Level Clarity & Above-the-Fold Priority:**
   * On both Desktop and iPhone 13, your **Decks** must be visible immediately on load—never buried beneath stacked banners or inline forms.
   * Consolidate fragmented top-bar utility pills (`Backup / Sync`, `AI Key`, `Mute`, `Theme`) into a sleek brand header and a unified tabbed **Settings** drawer/modal.
   * Eliminate desktop "stretch syndrome" by constraining content rhythm (`max-width: 1080px` for hub/detail/stats; `max-width: 680px` for focused active recall) and capping CTA button widths.
3. **Zero "Vibe-Coded" Developer Copy:**
   * Purge every paragraph explaining internal architecture (`localStorage`, `SHA-256`, `FSRS memory strength`, `IDs remap safely`, `0 AI quota`, `works online with AI or 100% offline`, `(keys 1–4 on desktop)` on mobile).
   * UI text must be concise, human, warm, and scannable (titles + 3–6 word micro-labels max).
4. **Tactile Pudding Physics & Pixel-Perfect Controls:**
   * Every interactive control—buttons, segmented tabs, dropdowns, bottom sheets, modals, inputs—must share consistent spring press physics (`translateY` compressing cleanly into hard caramel offset shadows), crisp rounded corners, and zero scrollbar clipping.
   * Warm palette discipline: remove jarring cold slate-blue pills (`Q&A`, `AI Key`) and mismatched bright mint buttons from primary chrome; unify everything under Day Custard (`#FFF9E6`, `#FFFDF7`, `#F6C445`, `#5C3A21`, `#7B4B2A`, warm matcha `#6B9E78`, soft apricot `#E88D67`) and high-contrast Night Roasted Caramel (`#221812`, `#2E2119`, `#F6C445`, `#FFF5DC`).
   * **Zero raw Unicode emojis** in UI chrome—use the unified `2.5px`-stroke SVG kit (`src/assets/purin/`).
5. **Strict Technical & TypeScript Guardrails:**
   * Respect `tsconfig.app.json` flags: `erasableSyntaxOnly`, `verbatimModuleSyntax`, `noUnusedLocals` (no `enum`, no constructor parameter properties, always use `import type` for types).
   * Preserve `prefers-reduced-motion: reduce` degradation across all new intro, background, and mascot animations.
   * Maintain `CLS = 0` stability bands and `env(safe-area-inset-bottom)` / `env(safe-area-inset-top)` clearance on iPhone 13 standalone PWAs.

---

## 2. Builder ↔ Planner Sync System (`project_context.md` Contract)

To guarantee **Antigravity (Builder)** and **Google Gemini (Planner)** remain 100% synchronized across every sub-phase, Antigravity **MUST** execute this exact protocol on every task:

### Before Writing Code
1. Read `project_context.md`, `purinstudy_ui_overhaul_plan.md`, and `purinstudy_design_system.md` completely.
2. Read all target source files listed in the active sub-phase before modifying them.

### After Finishing a Sub-Phase
1. Run `npm run build` (`tsc -b && vite build`) and `npm run lint` (`eslint .`) and resolve **all** errors and warnings.
2. Update `project_context.md` directly:
   * Add the completed sub-phase (e.g., **Phase 6.0**, **Phase 6.1**, etc.) to **Section 1 (Current Project Status → Completed)** and update **Next Up** and **Build & Lint Status**.
   * Append a concise, structured changelog section (**Section 3.28**, **3.29**, etc.) listing every modified/created file, new component/CSS class, and bug fix.
   * Update **Section 4 (Architecture & Alignment Notes)** if any new global CSS primitives, tokens, or modal patterns were introduced.
   * Update **Section 5 (Roadmap)** marking the completed sub-phase as `*(Completed)*`.
3. Never skip updating `project_context.md`—the Planner reads `project_context.md` before issuing the next sub-phase prompt.

---

## 3. Phase 6 Execution Roadmap (5 Sub-Phases)

| Sub-Phase | Codename | Primary Objective |
| :--- | :--- | :--- |
| **Phase 6.0** | **Critical QA Fixes & Copy Purge** | Fix the P0 blank Daily Review bug, stop 4× sample deck duplication, fix Stats empty-state contradiction, fix modal scrollbar clipping, and strip all vibe-coded filler copy. |
| **Phase 6.1** | **Pompompurin World, Intro & Tactile System** | Build the cold-launch Pompompurin intro animation, living stationery dot-grid + ambient watermark canvas, unified tactile buttons/dropdowns/bottom sheets, and Night Roasted Caramel contrast upgrade. |
| **Phase 6.2** | **Shell, Above-the-Fold Home & Deck Detail** | Consolidate the top bar into a Brand Header + unified Settings Drawer; put Decks above the fold on Desktop & iPhone 13 with a tappable Purin companion; move `+ New Deck` to a modal; fix Deck Detail layout & add card search. |
| **Phase 6.3** | **Expressive Study Stage, Boss Round & Add Cards** | Add live reactive Purin animations during study, fit Weekly Boss Round into 1 viewport, polish Stats KPIs, and refine Add Cards / Import File + iPhone safe-area spacing. |
| **Phase 6.4** | **Full-App QA & Stress-Testing Pass** | Systematic end-to-end verification across Desktop Chrome and iPhone 13 Safari PWA covering all 7 test modes, verbatim/AI imports, offline mode, sync, and deck sharing. |
| **Phase 6.5** | **Desktop Sidebar Workspace, 3-Tier Buttons & UX Law Overhaul** | Upgrade desktop (`>= 1024px`) to a full-viewport 2-column sidebar workspace, enforce a strict 3-tier button hierarchy, add Gizmo-style empty-deck instant actions, fix zero-state progress bars, collapse Active Recall into 1 unified top bar, and balance Stats into a 2-column wide layout. |
| **Phase 6.6** | **Add Cards Workspace Redesign, Boss Round Removal, Scoped Daily Review & Subject/Tag Filtering** | Mount `AddCardsWorkspace` inside `.purin-main-canvas` with integrated footer bar and live deck cards column, remove Weekly Boss Round completely, add a Scoped Daily Review picker modal, and add Home subject filter pills + Deck Detail tag filters with tag-scoped `Study Now`. |
| **Phase 6.7** | **Study Mode Pool Isolation, PDF Truncation Fix, Tag Taxonomy Cleanup & Filter Bar Polish** | Isolate boolean True/False cards from Q&A/MCQ/Match Pairs distractor pools, harden two-column PDF gutter detection (`pdf-col-v4:`) and verbatim question accumulation against mid-sentence truncation, strip exam-format noise tags & default `Q&A` pills, and fix filter bar clipping & desktop wrapping. |
| **Phase 6.8** | **True AI Feynman Concept Tutor & Modal UX Redesign** | Upgrade `feynmanGrader.ts` into a subject-matter AI professor returning a `miniLesson` with chapter/topic cluster support and conceptual card prioritization; rebuild `FeynmanTeachBackModal.tsx` as a 3-part `.stationery-modal` with sticky `.modal-footer`, topic/concept selector pills, unified Purin Tutor summary, zero duplicate prompts or empty alert boxes, and strict 3-tier button hierarchy. |
| **Phase 6.9** | **Fast Feynman Grading, Unclipped Modal Layout & Smart Entity-Aware MCQ Distractors** | Route Feynman grading to `gemini-3.5-flash-lite` (`12s` failover timeout, `maxOutputTokens: 700`), add live elapsed timer + `Stop` cancel control, fix Feynman modal `680px` desktop width & unclipped mascot clearance, upgrade offline `buildMcqChoices()` with structural entity-bucket matching + person-name synthesis, and add `Generate Smart Choices (AI)` batch enrichment to Deck `Manage ▾`. |
| **Phase 6.10** | **Gizmo-Style Progressive Word-Slot Recall, Study Helper Strip & Pompompurin Highlighter** | Add word-by-word answer slot recall (`buildProgressiveAnswerPlan()`, `matchProgressiveInput()`, `formatSlotHintMask()`), inline typing bar + `SendArrowIcon`, slim 3-pill `Hint` / `Reveal` / `Explain` helper strip (with `explainConceptInline()` + Dexie `remediationNote` caching), hidden bottom dock while typing, and Pompompurin highlighter affordance + live Study preview in `PolymorphicCardForm`. |
| **Phase 6.11** | **Retry Helper-Strip Reset, Unified Fill-Blanks, Highlighter Cursor/Selection & Cloud-Delete Tombstones** | Fix per-card retry state reset (including 1-card decks), unify `Fill Blanks` / `cloze` with progressive `_ _` slots and `Hint` / `Reveal` / `Explain`, add custom Pompompurin highlighter SVG cursor + tactile word chips + textarea selection **`Blank "<text>"`** bridge, persist `purin_deleted_deck_ids_v1` cloud-delete tombstones, and enable fast `visibilitychange` + `controllerchange` PWA Service Worker updates. |
| **Phase 6.12** | **Single Unified Answer Box & Multi-Word Drag-to-Highlight Fix** | Remove the duplicate second Answer box in `PolymorphicCardForm` / `InlineCardEditorModal`, add direct `<textarea>` drag-to-blank with the Pompompurin SVG cursor + `Highlight Words` / `Edit Text` ghost toggle, and fix multi-word mouse/touch drag sweeping in `HighlightNoteEditor` via parent `onPointerMove` + `document.elementFromPoint()` over `[data-token-idx]` spans. |
| **Phase 6.13** | **Pompompurin Sticker Illustrations, Sprite Auto-Trim & Pudding-Physics Micro-Animations** | Auto-trim transparent padding on all 6 sticker PNGs (`alpha > 10` + `4px` margin), export typed `stickers.ts` + `<PurinSticker />` with dark-mode outline contrast and 6 reduced-motion-safe animations, and place stickers across brand emblem, intro splash, empty decks, Home strip, AI loading states, marching progress runner, Daily Review header, and mastery/completion celebrations. |
| **Phase 6.14** | **Sticker Artifact Cleanup, Subject-Synced Home Strip, Empty-Deck Header Simplification & Study Slot Polish** | Clean stray pixels on `purin_graduate.png` via connected-component flood-fill and align Session Complete copy, sync `StudyHub`'s `.daily-companion-strip` with active subject filters and balanced `440px` meter proportions, hide redundant disabled toolbar on empty `0`-card decks with sharper `0.875rem` quickstart subtitles, and boost `.study-slot-pill--blank` contrast + `.study-overlay-shell` safe-area headroom and `4px` runner start clamp. |

---

## Phase 6.0 — Critical QA Bug Fixes & "Vibe-Coded" Copy Purge

### Objective
Eliminate every functional bug discovered in the Desktop and iPhone 13 screenshots and strip developer-sounding prose across the entire app before layering on the new visual polish.

### Target Files
* `src/components/ActiveRecallStage.tsx`
* `src/db/dexie.ts`
* `src/platform/backupSync.ts`
* `src/components/StatsView.tsx`
* `src/components/StudyHub.tsx`
* `src/components/BossRoundStage.tsx`
* `src/components/BackupSyncModal.tsx`
* `src/components/AiSettingsModal.tsx`
* `src/components/FileImportTab.tsx`
* `src/components/AddCardsWorkspace.tsx`
* `src/styles/primitives.css`

### Detailed Specifications

1. **Fix P0 Bug — Blank Flashcard on `Daily Review` (`src/components/ActiveRecallStage.tsx`, `src/App.tsx`):**
   * Audit why launching **Review Due Cards** (`Daily Review`) renders an empty white/vanilla card body containing only the `Q&A` pill, the edit icon, and the bottom hint `"Auto-graded · answer above to continue"` without the question prompt or answer input.
   * Root cause check: verify `resolveEffectiveTestMode()`, `sessionState.queue`, `currentConcept`, and conditional render branches when `sessionMode === 'qa'` vs. `quizSettings.questionStyle` (e.g., if `currentConcept.cardFormat` or `effectiveMode` falls through every `if/else` branch, or if `typedQa` vs `flip` condition fails to match when `Daily Review` launches with cross-deck concepts).
   * Guarantee a safe fallback branch so **no concept can ever render an empty card body**—every card in `Daily Review` and single-deck study must always display its question prompt and active input/controls.

2. **Fix P1 Bug — Sample Deck Duplication Across Devices/Syncs (`src/db/dexie.ts`, `src/platform/backupSync.ts`):**
   * Replace random UUID generation for the seeded `"Networking 2 — OSPF & VLANs"` sample deck and its 6 concepts with **deterministic static IDs**:
     * Deck ID: `'sample-deck-networking-2'`
     * Concept IDs: `'sample-concept-ospf-1'` through `'sample-concept-ospf-6'`
   * Add an idempotent one-time cleanup helper (`deduplicateSeededSampleDeck()`) run safely on boot: if `"Networking 2 — OSPF & VLANs"` contains duplicate cards with identical `questionPrompt` (e.g., the 18-card / 24-card synced copies), keep the single highest-progress (`reps` / `updatedAt`) copy of each unique question and delete the duplicate rows from Dexie (and mark/clean in Firestore sync if needed).

3. **Fix P1 Bug — Contradictory `Stats` Empty State (`src/components/StatsView.tsx`):**
   * Currently, when cards have been reviewed on another device (so `Familiar` shows `9 (7%)` via synced `concepts`), the bottom card still shows Sleeping Purin saying *"Complete your first review session to start tracking stability growth and daily streaks!"* because local `reviewLogs.length === 0`.
   * Update the empty-state condition to check `reviewLogs.length === 0 && !concepts.some((c) => c.reps > 0 || c.stability > 0)`.
   * When synced concepts already have progress (`reps > 0`) but local `reviewLogs` are empty for today, show a warm, accurate summary card (e.g., **"Ready for today's session"** with a single **Study Now** button) instead of claiming the user has never studied.

4. **Fix P2 Bugs — Modal Scrollbar Clipping & Paired Button Wrapping (`src/styles/primitives.css`, `src/components/BackupSyncModal.tsx`, `src/components/AiSettingsModal.tsx`):**
   * Refactor `.modal-card` / `.modal-stationery` into a strict 3-part flex container:
     * Outer container: `overflow: hidden; display: flex; flex-direction: column; max-height: min(88dvh, 720px);` (preserving rounded corners cleanly).
     * Fixed `.modal-header` (non-scrolling) + inner `.modal-body` (`flex: 1; min-height: 0; overflow-y: auto; padding-right: 4px;`) so thin caramel scrollbars stay cleanly **inside** the rounded border and never slice top/bottom corners.
   * Keep `Export (.json)` and `Import (.json)` labels concise (`white-space: nowrap`) so paired buttons stay identical in height on desktop and mobile.
   * Hide `"keys 1–4 on desktop"` hint inside `BossRoundStage.tsx` on touch viewports (`@media (hover: none)` / `max-width: 767px`) so iPhone users never see desktop keyboard instructions.

5. **The "Vibe-Coded" Copy Purge (All Screens):**
   * Remove or tighten verbose developer descriptions across every screen:
     * **`StudyHub.tsx`:** Remove `"124 cards ready for review across your decks."` (already shown by the `124 due` pill). On Weekly Boss Round, remove `"Test 10 cards across your library with scenario multiple-choice questions (works online with AI or 100% offline)."` and replace with a tight 5-word subtitle: `"10-card mixed challenge"` (or omit subtitle entirely).
     * **`StatsView.tsx`:** Remove `"Your FSRS memory strength across all decks—pick any test mode you like while Purin schedules reviews behind the scenes."`
     * **`BackupSyncModal.tsx`:** Remove `"Clone shared deck codes, export JSON, or sync with Google"`, `"Paste a friend's 6-character deck code (or full share link) to clone a fresh copy into your desk with reset study scheduling."`, and `"Export your entire library with card formats, distractors, images, and FSRS memory states into a portable .json file. Imports remap IDs safely so existing decks are never overwritten."` Replace with clean section titles + short placeholders (`"Paste code or link"`).
     * **`AiSettingsModal.tsx`:** Rename `"AI Engine (BYOK Free Tier)"` → **`AI Key`**. Remove `"$0-cost Google AI Studio models only — key stays on this device"` and `"Stored strictly in localStorage. Purin Study never sends your key to any third-party server and never enables paid tools."` Keep only the input, `"Get a free key ↗"` link, `"Stored on this device only."` (5 words), and compact daily usage bars.
     * **`FileImportTab.tsx`:** Simplify mode cards to:
       * **Exact Reviewer** — `"Word-for-word Q&A & True/False"`
       * **Notes & Slides (AI)** — `"Generate cards from lectures"`
       * Dropzone: **`Drop a file or tap to browse`** + muted **`PDF · DOCX · PPTX · TXT · Image`** (delete the 3-line `"Parsed 100% on your device with column-aware PDF ordering & local SHA-256 caching..."` paragraph).
     * **`AddCardsWorkspace.tsx`:** Replace the 2-line empty state in `Recently Added` with `"New cards appear here."`

### Acceptance Criteria (Phase 6.0)
* Launching **Review Due Cards** on both Desktop and iPhone 13 renders the active card prompt and input 100% reliably.
* `Networking 2 — OSPF & VLANs` cleans up to exactly 6 unique cards and never re-duplicates across refreshes or syncs.
* `Stats` no longer contradicts synced mastery counts.
* Zero modal scrollbars clip rounded borders; paired backup buttons sit flush at equal height.
* Zero technical/vibe-coded paragraphs remain in the UI.
* `npm run build` & `npm run lint` pass; `project_context.md` updated with **Phase 6.0**.

---

## Phase 6.1 — Pompompurin World, Intro Animation & Tactile Component System

### Objective
Transform the visual feel from "yellow boxes on a flat background" into an unmistakable, alive, tactile Pompompurin stationery world—complete with a signature intro animation, living background, cohesive warm palette, and springy interactive controls.

### Target Files
* `src/assets/purin/PurinIntroSplash.tsx` *(new)*
* `src/assets/purin/StationeryBackdrop.tsx` *(new)*
* `src/assets/purin/PurinBrandMark.tsx` *(new)*
* `src/assets/purin/PeekingPurin.tsx`
* `src/assets/purin/index.ts`
* `src/styles/tokens.css`
* `src/styles/primitives.css`
* `src/styles/animations.css`
* `src/App.tsx`

### Detailed Specifications

1. **Signature Cold-Launch Pompompurin Intro Animation (`src/assets/purin/PurinIntroSplash.tsx`):**
   * Triggered once per browser/PWA session (`sessionStorage.getItem('purin_intro_seen_v1')`), skipped automatically when `prefers-reduced-motion: reduce` is active, and **instantly skippable** on tap/click or `Escape`.
   * **Choreography (~1.9s total):**
     * `0.0s–0.45s`: Warm custard backdrop (`#FFF9E6` Day / `#221812` Night) with a soft radial caramel glow; Purin bounces up from center with elastic pudding squish (`scale(0.6) → scale(1.08, 0.92) → scale(1)`).
     * `0.40s–0.80s`: His signature dark beret (`#5C3A21`) drops cleanly onto his head with a tiny tilt bounce; 3 golden hand-drawn sparkles pop around him.
     * `0.75s–1.25s`: `Purin Study` wordmark fades & slides up gently beneath him in `Nunito` 900.
     * `1.35s–1.90s`: Smooth upward curtain fade (`opacity 0`, `scale 1.03`) revealing the live Home desk seamlessly (no white flash, no layout jump).

2. **Living Stationery Background (`src/assets/purin/StationeryBackdrop.tsx` & `src/styles/tokens.css`):**
   * Replace the dead flat canvas with a layered, pointer-events-none (`z-index: 0`) stationery backdrop:
     * **Layer 1 (Warm Notebook Dot-Grid):** Subtle `24px × 24px` warm caramel radial dots (`rgba(123, 75, 42, 0.08)` in Day Custard; `rgba(246, 196, 69, 0.06)` in Night Roasted Caramel) paired with a soft radial warm vignette at the corners so the center workspace feels gently illuminated.
     * **Layer 2 (Ambient Pompompurin Watermarks):** 5–6 sparse, ultra-soft (`opacity: 0.065` Day / `0.05` Night), large vector silhouettes (caramel pudding cup, Purin beret, tiny paw print, Muffin outline, four-point sparkle) anchored near the screen edges/margins with ultra-slow, soothing CSS float animations (`14s–22s ease-in-out infinite`, paused under `prefers-reduced-motion`). Never overlaps or reduces text readability.

3. **Brand Mark & Expressive Mascot Kit (`src/assets/purin/PurinBrandMark.tsx`, `src/assets/purin/PeekingPurin.tsx`):**
   * Create a crisp `32×32` `PurinBrandMark` SVG (mini Purin face + beret inside a rounded custard badge with `2px` beret-brown ink border) to anchor the `Purin Study` logo in the top-left header.
   * Enhance `PeekingPurinHead` with richer animated SVG states:
     * `'focused'`: gentle idle ear wiggle / blink every ~5s.
     * `'streak'`: happy curved eyes, rosy cheeks, subtle bounce + floating golden sparkles.
     * `'pudding-break'`: empathetic head-tilt with a tiny pudding cup comfort icon.
     * `'celebrate'`: joyful jump + star burst.
     * `'happy-tap'`: playful squish + heart/sparkle pop when the user taps/clicks Purin.

4. **Unified Warm Palette & Night Roasted Caramel Contrast Upgrade (`src/styles/tokens.css`, `src/styles/primitives.css`):**
   * **Eliminate Off-Palette Cold Accents:** Replace cold slate-blue pills (`.badge-mode`, `Q&A`, `IEEE 802.1Q`) and bright neon-mint borders with warm stationery tokens:
     * Mode/tag pills: soft honey-custard (`#FDECC8` fill, `#7B4B2A` text, `#E6C27A` border in Day; `#3D2C20` fill, `#F6C445` text, `#5C4330` border in Night).
     * Positive/Synced accents: warm Japanese matcha (`#EAF4EC` / `#3F6E4C` Day; `#223629` / `#8AD19C` Night).
   * **Fix Night Mode Contrast:**
     * Brighten input placeholder ink (`--ink-muted` in dark mode from dim brown to `#BFA893`) so `"Type your answer..."` is effortless to read.
     * Fix disabled primary button styling in Night mode so it reads as a clean, intentional muted caramel (`opacity: 0.48` on crisp border) rather than muddy olive.

5. **Tactile Component Polish (Buttons, Dropdowns, Bottom Sheets & Staggers):**
   * **Buttons:** Consistent spring hover lift (`translateY(-1px)` + shadow `+1px`) and crisp active press (`translateY(3px)` + shadow `0 1px 0`) with `cubic-bezier(0.22, 1, 0.36, 1)` timing across `.btn-pudding`, `.btn-stationery`, and `.btn-icon`.
   * **Segmented Controls:** Smooth active pill styling with subtle pop transition.
   * **Dropdowns & Mobile Bottom Sheets:**
     * Add a centered `36px × 4px` caramel **grab handle** (`border-radius: 99px`) and a clean **Sheet Title** (e.g., `"Test Mode"`, `"Deck Options"`) to every mobile bottom sheet (`< 768px`).
     * Highlight the currently selected option with a warm custard pill background (`#FEF3D6` Day / `#3C2B1F` Night), bold beret-brown ink, and a crisp right-side `CheckIcon`.
     * Animate sheet open with a smooth spring slide-up (`220ms cubic-bezier(0.22, 1, 0.36, 1)`).
   * **Subtle Entrance Staggers:** Gentle `180ms` upward fade-in (`translateY(8px) → 0`) on deck folder cards and modal dialogs.

### Acceptance Criteria (Phase 6.1)
* Cold launch plays the smooth Pompompurin intro animation and skips immediately on tap; page reload in the same session skips it automatically.
* The background feels warm, crafted, and unmistakably Japanese stationery on both Day Custard and Night Roasted Caramel.
* Every button, dropdown, and mobile bottom sheet has tactile press feedback, a grab handle + title on mobile, and a clear active highlight.
* `npm run build` & `npm run lint` pass; `project_context.md` updated with **Phase 6.1**.

---

## Phase 6.2 — Header Consolidation, Above-the-Fold Home Hub & Deck Detail Redesign

### Objective
Fix the messy layout, desktop stretch syndrome, overcrowded top bar, and mobile below-the-fold burial so Purin Study feels as clean and effortless as Gizmo—while radiating Pompompurin charm.

### Target Files
* `src/App.tsx`
* `src/components/SettingsDrawerModal.tsx` *(new — unifies Account/Sync, Share Code Import, JSON Backup, AI Key, Sound, Theme)*
* `src/components/NewDeckModal.tsx` *(new — replaces inline expanding form inside Home hero)*
* `src/components/StudyHub.tsx`
* `src/components/DeckDetailView.tsx`
* `src/styles/primitives.css`

### Detailed Specifications

1. **Clean Brand Header & Unified Settings Modal (`src/App.tsx`, `src/components/SettingsDrawerModal.tsx`):**
   * **Desktop Top Chrome (`max-width: 1080px`):**
     * **Left:** `PurinBrandMark` (`32×32`) + **`Purin Study`** (`Nunito` 900).
     * **Center:** Sleek 2-tab segmented pill (**`Decks`** | **`Stats`**).
     * **Right:** Only **2 compact controls**:
       1. Quick **Day/Night Theme Toggle** (`SunIcon`/`MoonIcon`, `38×38` icon button).
       2. **Settings / Profile Pill** (`SettingsIcon` + subtle matcha dot when Google Sync is active, or user's first initial badge) opening `SettingsDrawerModal`.
   * **Mobile Top Chrome (iPhone 13):**
     * **Left:** `PurinBrandMark` + **`Purin Study`**.
     * **Right:** Single **Theme** icon + **Settings** icon (clean, spacious, zero crowding). Bottom navigation stays cleanly pinned with `Decks` | `Stats` and proper safe-area padding.
   * **Unified `SettingsDrawerModal.tsx`:**
     * Clean tabbed stationery modal (desktop) / bottom sheet (mobile) with 3 tabs:
       1. **Sync & Share** (wraps the existing Share Code import, JSON export/import, and Google Cloud Sync controls—preserving 100% of Phase 4/4.5/4.7 logic).
       2. **AI Key** (wraps the existing Google AI Studio key input, `Validate & Save`, and compact RPD meters).
       3. **Preferences** (Sound effects toggle, Day Custard / Night Roasted Caramel selector, Replay Intro Animation button).
     * Keep existing `BackupSyncModal` / `AiSettingsModal` entry points working seamlessly (e.g., clicking `AI Key` inside `FileImportTab` opens `SettingsDrawerModal` directly on the **`AI Key`** tab).

2. **Above-the-Fold Home Hub Redesign (`src/components/StudyHub.tsx` & `src/components/NewDeckModal.tsx`):**
   * Constrain wide desktop shell from `1360px` to **`max-width: 1080px`** so cards, bars, and typography have balanced, magazine-like breathing room.
   * **Compact Pompompurin Companion Strip (Top of Home):**
     * Replaces the oversized full-width progress box.
     * Displays a **tappable interactive Purin** peeking over a sleek, compact custard desk bar (`~88px` tall on desktop, compact 2-row card on iPhone):
       * Left: Interactive Purin + warm greeting (`"Ready to study?"` / `"All caught up!"`) + compact stat pills (`0d streak`, `124 due`, mini caramel `PuddingMeter`).
       * Right: Primary **`Review Due (124)`** CTA button (capped width, never stretched) + **`+ New Deck`** button.
     * Tapping Purin plays a gentle chirp (when unmuted), triggers a subtle haptic tap, and switches Purin's expression briefly (`happy-tap` + mini floating heart/sparkle).
   * **Decks Section Front-and-Center (Immediately Above the Fold on iPhone & Desktop):**
     * Section header: **`Your Decks`** (left) + optional **`+ New Deck`** quick trigger (right).
     * **Upgraded Tabbed Custard Folder Deck Cards:**
       * Give deck folder cards proper tactile hierarchy (`2px solid var(--border-ink-color)` + subtle `0 3px 0` caramel shadow + spring lift on hover) so your **Decks** are the clear visual hero of the Home screen!
       * Crisp subject folder tab on top, bold deck title, clean metadata row (`106 cards · 106 due`), and a smooth caramel mastery bar with `BeretStamp` when mastered.
       * Responsive grid: `repeat(auto-fill, minmax(300px, 1fr))` on desktop (2–3 balanced columns inside `1080px`); clean single-column stack on mobile with **at least 1–2 decks fully visible above the fold on iPhone 13**.
   * **Compact Weekly Boss Round Strip (Below Decks, Visually Subordinate):**
     * Move the **Weekly Boss Round** card **below** the Deck Grid (or as a sleek compact caramel-tinted banner with `1.5px` dashed/caramel border—never louder than your decks) with a tight 1-line layout: Crown icon + **`Weekly Boss Round`** + weak-spot pill + compact **`Start`** button.
   * **Dedicated `NewDeckModal.tsx`:**
     * Clicking **`+ New Deck`** opens a crisp, centered stationery modal (Deck Title, Subject Tag, optional Accent Color swatch) instead of pushing the whole page down inside the hero bar.

3. **Deck Detail Redesign & Card Search (`src/components/DeckDetailView.tsx`):**
   * **Balanced Action Row (Fixing the 1000px Yellow Plank):**
     * Give **`Study Now (N)`** a clean, ergonomic width (`min-width: 180px; max-width: 260px` on desktop; full-width primary row on mobile) paired cleanly with **`Mode ▾`**, **`Quiz Settings` (gear)**, **`Teach-Back`**, and **`+ Add Cards`** in a balanced wrap toolbar.
   * **Deck Header Polish:**
     * Clean breadcrumb (`← Decks`) + **`Manage ▾`** menu at top; warm `.card-stationery` deck summary with subject badge, title, card/due count, and smooth mastery bar.
   * **Card List Upgrade (Built for 100+ Card Decks):**
     * Add a compact **Search cards...** input directly beside the **`Cards (106)`** heading so users can instantly filter long reviewers (like the 106-card Rizal deck) by keyword.
     * Upgrade each card row with crisp 2-line question/answer hierarchy, subtle format badge (e.g., `T/F`, `MCQ`, `Cloze`) only when non-Q&A, and clean hover-revealed/aligned edit & delete icon buttons.

### Acceptance Criteria (Phase 6.2)
* Top bar has zero clutter on both Desktop and iPhone 13; all Sync, Share Code, Backup, AI Key, and Sound settings live cleanly inside the tabbed `SettingsDrawerModal`.
* On iPhone 13 (`390×844`), **Your Decks** are visible above the fold without scrolling.
* On Desktop (`1440×900` / `1920×1080`), content sits comfortably inside `1080px` with zero stretched planks or hollow voids.
* Clicking `+ New Deck` opens `NewDeckModal` cleanly; tapping Purin on Home triggers a cute interactive reaction.
* Searching inside a 106-card deck filters instantly.
* `npm run build` & `npm run lint` pass; `project_context.md` updated with **Phase 6.2**.

---

## Phase 6.3 — Expressive Study Stage, Single-Viewport Boss Round, Stats & Add Cards Polish

### Objective
Make the actual study experience feel rewarding, crisp, and joyful—fitting Boss Rounds in one screen, giving Purin live emotional feedback on every answer, tightening Stats KPIs, and fixing every mobile safe-area edge case in Add Cards / Import File.

### Target Files
* `src/components/ActiveRecallStage.tsx`
* `src/components/BossRoundStage.tsx`
* `src/components/StatsView.tsx`
* `src/components/AddCardsWorkspace.tsx`
* `src/components/FileImportTab.tsx`
* `src/components/PolymorphicCardForm.tsx`
* `src/styles/primitives.css`
* `src/styles/animations.css`

### Detailed Specifications

1. **Expressive Active Recall Stage (`src/components/ActiveRecallStage.tsx`):**
   * **Live Mascot Feedback:** Wire `PeekingPurinHead` expression dynamically to real study state:
     * Answering correctly triggers a brief `'streak'` bounce + subtle golden sparkle pop + wobbling `PuddingMeter` progress advance.
     * Missing a card switches Purin to `'pudding-break'` (gentle head-tilt) as the warm apricot Pudding Break card unfolds smoothly below.
     * Finishing a session transitions to a joyful `'celebrate'` Purin card with clean session accuracy, streak update, and clear **Teach-Back** / **Back to Deck** actions.
   * **Refined Top Bar & Progress Rhythm:**
     * Keep the study header ultra-clean (`X`, Deck Title, Audio Mute, Theme), with a compact sub-bar for `Mode ▾`, `Quiz Settings`, and `cleared / left` above a sleek `PuddingMeter` bar.
   * **Crisp Input & Answer Feedback:**
     * Ensure the typed Q&A input has high-contrast focus ring (`2px solid var(--accent-purin)` + soft custard glow), crisp placeholder contrast in Night mode, and smooth reveal animation on submission.

2. **Single-Viewport Weekly Boss Round (`src/components/BossRoundStage.tsx`):**
   * Fix the vertical overflow seen in Desktop and iPhone screenshots:
     * Add proper top safe-area & header spacing (`padding-top: max(12px, env(safe-area-inset-top))`) so the `Weekly Boss Round` header never jams against the browser edge.
     * Tighten vertical rhythm inside the Boss Round card (`clamp(16px, 2.5vh, 24px)` padding, `10px` option gap, compact `1.1rem–1.35rem` question sizing) so the header, progress bar, peeking Purin, question, and all 4 MCQ options fit cleanly inside a single desktop or iPhone viewport without awkward page scrolling.
     * Remove cold blue tag pills in favor of warm custard/caramel subject badges.

3. **Balanced Stats View (`src/components/StatsView.tsx`):**
   * Tighten the 4 KPI cards (`Reviewed Today`, `Daily Streak`, `Clean Recall`, `Mastered`) inside the `1080px` grid so they feel dense, balanced, and crafted (align icon + number cleanly without giant empty middle gaps).
   * Pair `Card Mastery Breakdown` with a clean **Deck Mastery Overview** list so users can jump straight into their weakest deck from `Stats` in one tap.

4. **Add Cards & Import File Polish (`src/components/AddCardsWorkspace.tsx`, `src/components/FileImportTab.tsx`, `src/components/PolymorphicCardForm.tsx`):**
   * Constrain workspace to `max-width: 1040px` on desktop with a balanced `1.45fr 1fr` 2-column grid (`Card Editor / Import` on left, `Recently Added` live list on right).
   * Add proper mobile bottom padding (`padding-bottom: calc(32px + env(safe-area-inset-bottom, 0px))`) so `Recently Added in This Session` never collides with the iPhone 13 Home Indicator bar.
   * Polish the **Import File** dropzone with a crisp warm dashed border, interactive drag-over custard highlight + bounce, clean 2-card mode selector (`Exact Reviewer` vs `Notes & Slides (AI)`), and a streamlined Staging Drawer.

### Acceptance Criteria (Phase 6.3)
* Active study sessions feel alive with expressive Purin reactions, smooth transitions, and crisp Day/Night contrast.
* Weekly Boss Round fits cleanly within one viewport on Desktop and iPhone 13 with no clipped headers or desktop-only hints on mobile.
* `Stats` KPI cards have tight, balanced spacing and accurate empty/active states.
* `Add Cards` and `Import File` clear the iPhone Home Indicator cleanly and have zero developer-jargon copy.
* `npm run build` & `npm run lint` pass; `project_context.md` updated with **Phase 6.3**.

---

## Phase 6.4 — Comprehensive Cross-Device QA & Stress-Testing Protocol

### Objective
Execute a full, structured test pass across **Windows Desktop (Chrome)** and **iPhone 13 (Safari + Standalone Home Screen PWA)** after Phase 6.3 is deployed to `https://purin-study.vercel.app`.

### Full QA Verification Matrix

| Category | Test Case | Desktop | iPhone 13 PWA |
| :--- | :--- | :---: | :---: |
| **Intro & Theme** | Cold-launch Pompompurin intro plays smoothly & skips on tap; skipped on reload | [ ] | [ ] |
| **Intro & Theme** | Day Custard ↔ Night Roasted Caramel toggle updates all borders, inputs, placeholders, and `<meta theme-color>` | [ ] | [ ] |
| **Home & Nav** | Decks appear above the fold; tapping Purin triggers bounce reaction; `+ New Deck` opens modal | [ ] | [ ] |
| **Home & Nav** | Settings Drawer opens cleanly; all 3 tabs (`Sync & Share`, `AI Key`, `Preferences`) scroll inside rounded borders | [ ] | [ ] |
| **Daily Review** | Launching `Review Due Cards` renders active question + input cleanly (zero blank cards) | [ ] | [ ] |
| **All 7 Test Modes** | `Q&A` (progressive word slots + `Hint`/`Reveal`/`Explain`), `Multiple Choice`, `Fill the blanks`, `Match pairs`, `True or False`, `Order items`, `Image question` all grade and advance cleanly | [ ] | [ ] |
| **Study Helpers & Highlighter** | Word-slot locking keeps iPhone keyboard open; `Hint` (2-step mask → reveal), `Reveal` (Pudding Break), `Explain` (offline cache + AI), and `PurinHighlighterIcon` live preview work cleanly | [ ] | [ ] |
| **Quiz Settings** | Switching `Mixed`, `Multiple choice only`, `Typing preferred`, `Flashcards only`, and `All / Shuffle / Due` applies immediately | [ ] | [ ] |
| **File Importers** | Exact Reviewer (Verbatim) imports 106-card Rizal PDF cleanly (`< 1s`, 0 AI); AI extraction works on lecture notes/slides | [ ] | [ ] |
| **Deck Management** | Card search filters 106 cards instantly; Rename, Reset Progress, Clear Cards, Delete Deck, and inline Edit (`E`) work cleanly | [ ] | [ ] |
| **Cloud & Sharing** | Google Sign-In works on both devices; `Networking 2` stays at 6 unique cards after sync; `?deck=XXXXXX` clones cleanly on a fresh/incognito device | [ ] | [ ] |
| **Offline Resilience** | Airplane Mode boot from Home Screen icon loads cached app + decks + study sessions with zero errors | [ ] | [ ] |

---

## Phase 6.5 — Desktop Full-Screen Sidebar Workspace, 3-Tier Button Hierarchy & UX Law Overhaul *(Completed)*

### Objective
Apply Jakob's Law, Von Restorff Effect, Hick's Law, Fitts's Law, and Law of Proximity to eliminate cramped desktop side margins, noisy button chrome, dead empty states, and stacked study headers—while preserving Pompompurin's tactile Japanese stationery soul and mobile `< 1024px` bottom-tab ergonomics for iPhone 13.

### Target Files
* `src/App.tsx`
* `src/components/StudyHub.tsx`
* `src/components/DeckDetailView.tsx`
* `src/components/ActiveRecallStage.tsx`
* `src/components/AddCardsWorkspace.tsx`
* `src/components/FileImportTab.tsx`
* `src/components/StatsView.tsx`
* `src/components/SettingsDrawerModal.tsx`
* `src/components/NewDeckModal.tsx`
* `src/components/BossRoundStage.tsx`
* `src/assets/purin/PuddingMeter.tsx`
* `src/styles/primitives.css`

### Implemented Specifications
1. **Full-Screen Desktop Sidebar Shell (`>= 1024px`):**
   * Replaced the centered `1080px` single-column layout and desktop top header with a full-viewport 2-column grid (`.purin-shell--workspace`: `256px` sticky `.purin-sidebar` + `minmax(0, 1fr)` `.purin-main-canvas`).
   * Sidebar houses the clickable `PurinBrandMark` + `Purin Study` brand, Primary Nav (`Home`, `Daily Review` with live due pill, `Boss Round` when library `>= 4` cards, `Stats`), 1-click **Decks** switcher with ghost `+` trigger and subtle due pills, and a pinned bottom utility rail (Theme, Sound, Settings & Account with matcha status dot).
   * Main canvas flows fluidly (`padding: 28px clamp(24px, 3vw, 44px) 44px`, deck grid `repeat(auto-fill, minmax(280px, 1fr))`) while `< 1024px` preserves the compact top bar and `< 768px` fixed bottom nav for iPhone 13.
2. **Strict 3-Tier Button Hierarchy (Von Restorff Effect):**
   * **Tier 1 (`.btn-pudding`, max 1 per screen/modal):** Solid Custard Gold (`#F6C445`) + `2px solid var(--border-ink-color)` + `0 4px 0` hard offset shadow.
   * **Tier 2 (`.btn-stationery`, `.mode-switcher-pill`):** Vanilla cardstock + `1.5px solid var(--border-caramel)` + no hard offset shadow; hover shifts to `var(--custard-tint)` with `var(--border-ink-color)`.
   * **Tier 3 (`.btn-ghost`, `.btn-icon--ghost`):** No border, no drop shadow, soft `var(--custard-tint)` hover pill (`Cancel`, `← All Decks`, `← Back to Deck`, `Manage ▾`, modal `X` buttons, card edit/delete icons, `Settings` gear, and study top-bar utilities).
3. **Purged AI-Card Patterns, Zero-State Progress Bar Fix & Empty-Deck Instant Actions:**
   * Exported `PuddingMeterTrack` (`src/assets/purin/PuddingMeter.tsx`) and `.pudding-fill[data-empty="true"]` / `.pudding-meter-fill[data-empty="true"]` (`width: 0; opacity: 0;`) so 0% bars render genuinely empty across Home, Study, and Boss Round.
   * Replaced the desktop bottom `Weekly Boss Round` card on `StudyHub` with sidebar access and kept a slim 1-line subtitle-free `.boss-round-mobile-strip` on `< 1024px`.
   * Upgraded empty decks in `DeckDetailView` to remove redundant `Empty deck` badges and mount an inline **Quick Card** form + **Drop a Reviewer / Notes File** trigger (jumping directly to `AddCardsWorkspace` `Import File` tab); anchored `+ Add Cards` to the far right (`margin-left: auto` at `>= 768px`) on populated decks.
   * Collapsed `AddCardsWorkspace` header to one line (`Add Cards · <DeckName>`) and hid the empty `Recently Added` column until `>= 1` card is added in the session.
   * Harmonized `SettingsDrawerModal` Quick Preferences tiles with explicit right-side `Day`/`Night` and `On`/`Off` pills and removed filler subtitles across all 3 tabs.
4. **Single-Bar Distraction-Free Study Stage (Hick's Law):**
   * Collapsed 3 stacked study header rows into one sleek centered `.study-unified-topbar` (`max-width: 760px`): ghost `X` left, slim `PuddingMeterTrack` + compact `0/N` counter center, and compact `Mode ▾` pill + ghost `Settings`, audio, and theme toggles right.
   * Tightened desktop vertical centering (`.study-focus-column`, `justify-content: center; gap: 20px;`) to eliminate vertical voids between the card and action dock.
5. **Balanced Dense Stats View:**
   * Bumped KPI metrics (`.stat-kpi-value`) to `1.85rem` (`font-weight: 900`), added interactive `PeekingPurinHead` + `PeekingPurinPaws` over **Card Mastery Breakdown**, and placed **Card Mastery Breakdown** + **Deck Mastery Overview** side-by-side in a 2-column `.stats-panels-grid` on wide desktop (`>= 1100px`).

---

## Phase 6.6 — Add Cards Workspace Redesign, Boss Round Removal, Scoped Daily Review & Subject/Tag Filtering *(Completed)*

### Objective
Eliminate desktop sidebar clipping in `AddCardsWorkspace`, give card authors a live side-by-side view of their active deck's cards with an integrated card footer bar, remove the Weekly Boss Round feature cleanly, and empower focused studying via a Scoped Daily Review picker, Home subject filters, and Deck Detail tag-scoped `Study Now`.

### Target Files
* `src/App.tsx`
* `src/components/AddCardsWorkspace.tsx`
* `src/components/PolymorphicCardForm.tsx`
* `src/components/DailyReviewModal.tsx` *(new)*
* `src/components/StudyHub.tsx`
* `src/components/DeckDetailView.tsx`
* `src/ai/index.ts`
* `src/assets/purin/NavIcons.tsx`, `src/assets/purin/index.ts`
* `src/styles/primitives.css`
* Deleted: `src/components/BossRoundStage.tsx`, `src/ai/bossRoundGenerator.ts`

### Implemented Specifications
1. **In-Canvas Add Cards Workspace & Integrated Footer Bar (`src/App.tsx`, `src/components/AddCardsWorkspace.tsx`, `src/components/PolymorphicCardForm.tsx`, `src/styles/primitives.css`):**
   * Mounted `AddCardsWorkspace` directly inside `.purin-main-canvas` on desktop (`>= 1024px`) so the `256px` `.purin-sidebar` never clips `← Back to Deck` or the `Quick Card` tab and users can switch decks from the sidebar at any time; preserved full-screen fixed sheet behavior (`.purin-main-canvas--sheet-open`) on `< 1024px` mobile/tablet.
   * Aligned the workspace header (`← Back to Deck` Tier 3 ghost button + `Add Cards · <DeckName>`), the 4 mode tabs, and the 2-column `.workspace-grid` onto a single crisp left axis.
   * Moved Tier 1 **`+ Save Card (Ctrl+↵)`** (and optional ghost `Cancel` in `InlineCardEditorModal`) inside `.unified-card-footer` of `.unified-card-box` (left: `Q&A ▾` format dropdown + Tier 3 ghost `TrashIcon` Clear button; right: Tier 1 Save button), removing the floating button outside the card.
   * Upgraded the desktop (`>= 1100px`) 2-column studio grid (`minmax(0, 1.35fr) minmax(300px, 0.95fr); gap: 24px;`) with a sticky right-hand **`Cards in <DeckName> (N)`** panel displaying all existing deck cards live (newly created session cards pinned at top with warm custard highlight and `New` micro-badge, compact search when `>= 6` cards, and Tier 3 ghost Edit via `InlineCardEditorModal` & Delete buttons), stacking cleanly below the editor on `< 1100px` with safe-area bottom padding.
2. **Complete Weekly Boss Round Removal:**
   * Deleted `src/components/BossRoundStage.tsx` and `src/ai/bossRoundGenerator.ts`, removed all exports/imports/state/UI/unused `CrownIcon` and `.boss-round-*` / `.boss-*` CSS rules.
   * Sidebar Primary Nav now contains 3 crisp items: **`Home`**, **`Daily Review`** (with live due pill), and **`Stats`**.
3. **Scoped Daily Review Picker (`src/components/DailyReviewModal.tsx`, `src/App.tsx`):**
   * Built 3-part stationery sheet modal (`DailyReviewModal`) triggered by Sidebar **`Daily Review`** or Home **`Review Due (N)`** whenever `>= 2` decks have due cards (launching directly in 1 click when only 1 deck is due).
   * Features quick **Subject** toggle pills (`LWR (103 due)`, `Networking (6 due)`), individual **Deck** checkbox rows with color dots and live due counts, `Select All` / `Clear` Tier 3 ghost actions, and a single Tier 1 **`Start Review (N)`** button launching `ActiveRecallStage` strictly with snapshotted due cards from the chosen decks and contextual session titles (`"Daily Review · <Subject>"` when 1 subject is selected, or `"Daily Review"`).
4. **Home Subject Filtering & Deck Detail Tag-Scoped Studying (`src/components/StudyHub.tsx`, `src/components/DeckDetailView.tsx`, `src/App.tsx`, `src/styles/primitives.css`):**
   * Added Home subject filter pills (`All`, `<Subject>`) rendered strictly when `>= 2` distinct non-empty `Deck.subjectTag` values exist, filtering `Your Decks` instantaneously and scoping Home's **`Review Due (N)`** CTA strictly to the selected subject.
   * Added horizontally scrollable Deck Detail tag filter pills (`All (N)`, `<Tag> (M)`) rendered strictly when `>= 2` distinct non-empty card tags exist in the deck, combining seamlessly with live `Search cards...`, updating the Tier 1 CTA to **`Study <Tag> (M)`** (clamped gracefully with ellipsis), and passing strictly the matching tag's concepts into `ActiveRecallStage` with title `<DeckTitle> · <Tag>`.

---

## Phase 6.7 — Study Mode Pool Isolation, PDF Truncation Fix, Tag Taxonomy Cleanup & Filter Bar Polish *(Completed)*

### Objective
Eliminate boolean `"True"`/`"False"` contamination across all study modes, prevent mid-sentence question truncation in two-column PDF reviewers, strip exam-section formatting noise from tags and card rows (including retroactively for existing Dexie decks), and fix filter bar left-edge clipping and desktop wrapping.

### Target Files
* `src/engine/testModes.ts`
* `src/components/ActiveRecallStage.tsx`
* `src/parsers/fileParsers.ts`
* `src/parsers/reviewerParser.ts`
* `src/components/FileImportTab.tsx`
* `src/components/DeckDetailView.tsx`
* `src/components/AddCardsWorkspace.tsx`
* `src/styles/primitives.css`

### Implemented Specifications
1. **Boolean Distractor Pool Isolation (`src/engine/testModes.ts`, `src/components/ActiveRecallStage.tsx`):**
   * Exported `isBooleanConcept(concept)` (matching `cardFormat === 'true_false'` or trimmed lowercase `idealAnswer` `'true'`/`'false'`) and `isBooleanAnswerText(value)`.
   * Upgraded `buildTrueFalseChallenge(concept, deckConcepts, seedKey, allConcepts?)` to return `{ proposedAnswer, expectedIsTrue, actualAnswer, isNativeStatement }`: native boolean cards set `isNativeStatement: true` and `proposedAnswer: null` (never rendering the `"Proposed Answer"` box), while non-boolean Q&A/Identification cards filter false-pairing candidates strictly with `!isBooleanConcept(other)` across same-deck, `allConcepts`, saved distractors, and deterministic non-boolean fallbacks so `"True"`/`"False"` can never appear as a Proposed Answer; Pudding Break displays `Answer: <realAnswer>` (plus `remediationNote` if present) for both Q&A and native True/False misses.
   * Upgraded `buildMcqChoices()` so non-boolean cards strictly exclude `isBooleanConcept(other)` and boolean literals across all tiers, while native boolean cards render cleanly as a 2-option `True` / `False` choice; updated `resolveEffectiveTestMode()` so boolean cards in `mixed` mode route directly to `'true_false'`.
   * Exported `filterMatchPairsEligibleConcepts()` and wired it into both `buildMatchPairsBoard()` and `ActiveRecallStage` so mixed decks filter out boolean cards before batching (falling back safely on exclusively-boolean decks).
2. **Two-Column PDF Gutter Detection & Verbatim Multi-Line Accumulation (`src/parsers/fileParsers.ts`, `src/parsers/reviewerParser.ts`):**
   * Hardened `extractOrderedPdfPageLines()` to group items onto horizontal baselines first, merge adjacent word items into unbroken horizontal `RowRun` segments separated only by genuine column gaps (`minGutterWidth`), dynamically detect the central column gutter (`detectTwoColumnGutter()`), emit genuine full-width banners intact, and keep slightly overflowing left-column lines intact within the left column without premature band flushes or mid-sentence severance.
   * Bumped PDF Dexie cache version prefix from `pdf-col-v2:` to **`pdf-col-v4:`** while preserving raw `sha256` on `ParsedDocumentResult` and `Concept.sourceDocHash`.
   * Hardened `parseVerbatimReviewer()` so wrapped continuation lines starting with initials (`A. Bonifacio`, `A. Luna`) or lowercase words (`identification`, `part 2`) never falsely trigger `ANSWER_LABEL_RE`, `QUESTION_LABEL_RE`, or section headings—continuing accumulation cleanly until an unmistakable new numbered item, explicit heading, or `Question:`/`Answer:` prefix.
3. **Clean Tag Taxonomy, Card Row Declutter & Filter Bar Polish (`src/engine/testModes.ts`, `src/parsers/reviewerParser.ts`, `src/components/FileImportTab.tsx`, `src/components/DeckDetailView.tsx`, `src/components/AddCardsWorkspace.tsx`, `src/styles/primitives.css`):**
   * Exported `isExamFormatNoiseTag(tag)` and `filterCleanStudyTags(tags)` matching generic exam-section headers (`Identification`, `Matching`, `Matching Type`, `True or False`, `True/False`, `Multiple Choice`, `Enumeration`, `Fill in the Blank(s)`, `Q&A`, `Essay`, `Short Answer`, case-insensitive).
   * Stopped saving exam-section headers into `Concept.tags` in `reviewerParser.ts` and `FileImportTab.tsx`, and retroactively filtered them in `DeckDetailView.tsx` and `AddCardsWorkspace.tsx` so already-imported Dexie decks clean up immediately.
   * Hid `.card-format-badge` for standard `Q&A` cards (rendering only for non-default formats) and capped each card row to at most **1** clean topic/chapter tag pill across both `DeckDetailView.tsx` and `AddCardsWorkspace.tsx`.
   * Fixed `.filter-pill-row` left-edge clipping (`justify-content: flex-start; padding: 2px 0; min-width: 0; width: 100%;`), enabled clean multi-line wrapping with zero scrollbar on desktop (`>= 768px`: `flex-wrap: wrap; overflow-x: visible;`), and kept hidden-scrollbar smooth horizontal touch scrolling on mobile (`< 768px`: `scrollbar-width: none` + `::-webkit-scrollbar { display: none; }`).

---

## Phase 6.8 — True AI Feynman Concept Tutor & Modal UX Redesign *(Completed)*

### Objective
Upgrade Feynman Teach-Back from a flashcard answer-key diff into a true subject-matter AI professor that grades conceptual understanding with its own domain knowledge and teaches via a concise `miniLesson`, while rebuilding the modal around Law of Proximity, Hick's Law, Fitts's Law, and Purin Study's 3-tier button hierarchy.

### Target Files
* `src/ai/feynmanGrader.ts`
* `src/ai/index.ts`
* `src/components/FeynmanTeachBackModal.tsx`
* `src/components/DeckDetailView.tsx`
* `src/styles/primitives.css`

### Implemented Specifications
1. **Subject-Matter AI Professor Grader (`src/ai/feynmanGrader.ts`, `src/ai/index.ts`):**
   * Replaced strict flashcard rubric grading with a university-professor system prompt routed through `executeWithFreeTierModel('gemini-3.5-flash', ...)` with structured JSON `responseSchema`, `ThinkingLevel.MINIMAL` fallback, and Zod `safeParse()` + 1 auto-repair retry.
   * Accepts `deckTitle`, `subjectTag`, `mode` (`'concept' | 'topic'`), `topicTitle`, and `promptText`, treating card `idealAnswer` / `remediationNote` strictly as optional background context while instructing Gemini to evaluate conceptual understanding, reasoning, cause-and-effect, and significance using its own domain knowledge—never penalizing trivial phrasing or omitted middle names.
   * Updated the Zod schema & JSON output to `{ score, nailed, missed, misstated, miniLesson }`, returning a 2–3 sentence professor `miniLesson` that teaches core mechanisms, significance, or missing nuance.
   * Exported `prioritizeConceptualConcepts()` (scoring rich "why/how/mechanism/comparison/application" prompts ahead of 1-line trivia and boolean True/False cards) and `buildFeynmanTopicClusters()` (deriving clean Chapter / Topic teach-back prompts via `filterCleanStudyTags()`).
2. **3-Part Stationery Modal Redesign & UX Law Overhaul (`src/components/FeynmanTeachBackModal.tsx`, `src/components/DeckDetailView.tsx`, `src/styles/primitives.css`):**
   * Rebuilt `FeynmanTeachBackModal` as a strict 3-part `.stationery-modal` with fixed `.modal-header` (`Feynman Teach-Back · <DeckTitle>` + Tier 3 ghost `X`), scrollable `.modal-body`, and sticky `.modal-footer`:
     * **Drafting:** Tier 3 ghost `Cancel` / `Clear` on left; Tier 1 primary **`Check Understanding`** (`Ctrl/Cmd + Enter`) on right.
     * **Graded:** Tier 3 ghost **`Try Again`** + conditional Tier 2 **`Practice Card`** (strictly when `score < 80` and `onPracticeConcept` is provided) on left; Tier 1 primary **`Next Topic`** (or **`Done`** if single item) on right.
   * Eliminated duplicate `coreTerm` / `questionPrompt` headings (including truncated `q.slice(0, 60)` prefixes), flattened nested box wrappers into a single clean `.feynman-prompt-header`, rendered the `X / N` counter + ghost `←`/`→` arrows strictly when `totalItems > 1`, and added a compact chapter/topic selector pill row (`Concepts` + clean chapter tags) when `>= 2` clean tags exist (pre-selecting `DeckDetailView`'s active tag filter via `initialTopicTag`).
   * Removed `Show Reference` / `Peek Reference` completely and replaced it with a unified `.feynman-tutor-summary` pairing `PeekingPurinHead` (`'celebrate'` for `>= 85`, `'happy'` for `65–84`, `'pudding-break'` for `< 65`), warm `Understanding: X%` score pill, and Gemini's `miniLesson`.
   * Rendered clean conditional feedback sections with zero empty alert boxes: **What you nailed** (`--matcha-soft`, when `nailed.length > 0`), **Concepts to deepen** (`--custard-tint`, when `missed.length > 0`), and **Factual slips to fix** (`--apricot-soft`, strictly when `misstated.length > 0`).

---

## Phase 6.9 — Fast Feynman Grading, Unclipped Modal Layout & Smart Entity-Aware MCQ Distractors *(Completed)*

### Objective
Eliminate slow Feynman grading hangs and desktop modal stretch/clipping issues, make offline Multiple Choice distractors entity-aware so person names and structured answers only compete against credible look-alikes, and add one-click batch AI smart-choice enrichment persisted directly in Dexie for permanent offline reuse.

### Target Files
* `src/ai/modelRouter.ts`
* `src/ai/feynmanGrader.ts`
* `src/ai/cardEnricher.ts`
* `src/ai/index.ts`
* `src/components/FeynmanTeachBackModal.tsx`
* `src/components/DeckDetailView.tsx`
* `src/engine/testModes.ts`
* `src/db/dexie.ts`
* `src/styles/primitives.css`

### Implemented Specifications
1. **Sub-2-Second Feynman Teach-Back Grading & Cancel Controls (`src/ai/modelRouter.ts`, `src/ai/feynmanGrader.ts`, `src/components/FeynmanTeachBackModal.tsx`):**
   * Hardened `executeWithFreeTierModel()` per-call `timeoutMs?: number` override (defaulting to `45_000` for heavy file extraction while letting interactive calls pass `12_000`) and updated `formatGeminiError()` to report each attempt's actual timeout seconds (`12s` vs `45s`).
   * Routed `gradeFeynmanTeachBack()` to **`gemini-3.5-flash-lite`** (`1000 RPD`) with `timeoutMs: 12_000`, `maxOutputTokens: 700`, model-appropriate minimal/zero thinking config (`thinkingBudget: 0` on Gemini 2.x, `ThinkingLevel.MINIMAL` on Gemini 3.x with safe fallback), and concise output caps (max 3 short bullets for `nailed`/`missed`/`misstated` + 2–3 crisp sentences for `miniLesson`).
   * Added a live 1-second elapsed timer (`Reviewing... 3s`) on the disabled primary CTA and an enabled Tier 3 ghost **`Stop`** button in `.modal-footer` that aborts the `AbortController` immediately and restores the user's draft without errors.
2. **Proportional Feynman Modal Width & Unclipped Purin Mascot (`src/components/FeynmanTeachBackModal.tsx`, `src/styles/primitives.css`):**
   * Fixed the CSS cascade override where `.stationery-modal { max-width: 100%; }` overrode `.feynman-modal` by targeting `.stationery-modal.feynman-modal` at `>= 768px` (`width: min(680px, 94vw); max-width: 680px;`).
   * Preserved `PeekingPurinHead` cleanly inside `.feynman-tutor-summary` inside `.modal-body` with `overflow: visible` and top clearance (`padding-top: 8px`) so Purin's full face, ears, beret, and bounce animations stay 100% unclipped in both Day Custard and Night Roasted Caramel.
3. **Entity-Aware Offline Multiple Choice Distractors (`src/engine/testModes.ts`):**
   * Added `classifyAnswerBucket()` categorizing non-boolean answers into **`person_name`**, **`titled_work`**, **`numeric_date`**, **`acronym_code`**, and **`general_term`**.
   * Upgraded `buildMcqChoices()` Tier 2 sibling ranking (`rankSiblingCandidates()`) to match structural bucket first, then word-count similarity and length proximity—preventing person names (`Jose Protacio Rizal`) from competing against institutions/projects or parenthetical works.
   * Added `synthesizePersonNameDistractors()` to recombine given/middle/surname tokens from other person names in the deck (or deterministic plausible look-alike name variants preserving honorifics and token shape) whenever a Person Name has `< 3` same-bucket deck siblings.
4. **Batch AI Smart Distractor Enrichment in Deck `Manage ▾` (`src/ai/cardEnricher.ts`, `src/ai/index.ts`, `src/db/dexie.ts`, `src/components/DeckDetailView.tsx`, `src/styles/primitives.css`):**
   * Upgraded `enrichManualCard()` with optional `deckTitle`, `subjectTag`, `timeoutMs` (default `12_000`), `signal`, `maxOutputTokens: 420`, fast thinking suppression, and same-category non-boolean distractor enforcement.
   * Added `enrichDeckDistractorsBatch(concepts, { deckTitle, subjectTag, onProgress, signal })` and `countSavedSmartDistractors()` in `src/ai/cardEnricher.ts` (exported via `src/ai/index.ts`) filtering non-boolean cards with `< 3` saved distractors, running via `runWorkerPool` (`CONCURRENCY = 3`), and persisting each enriched card directly to Dexie via `updateConceptContent()`.
   * Surfaced **`Generate Smart Choices (AI)`** inside `DeckDetailView`'s **`Manage ▾`** menu: opens `SettingsDrawerModal` on the `'ai'` tab if no BYOK API key is configured, or runs batch enrichment with an inline `.deck-enrich-status` progress bar (`Generating smart choices (12/61)...` + Tier 3 ghost `Stop` button) and clean completion banner (`Updated 61 cards with smart choices`).

---

## Phase 6.10 — Gizmo-Style Progressive Word-Slot Recall, Study Helper Strip (`Hint` / `Reveal` / `Explain`) & Pompompurin Highlighter Affordance *(Completed)*

### Objective
Elevate typed `Q&A` and `Image question` active recall to a fluid Gizmo-style progressive word-slot experience with compact inline controls (`Type your answer...` + `SendArrowIcon`, slim 3-pill `Hint` / `Reveal` / `Explain` strip, and Dexie-cached $0-cost AI explanations) that clear the iPhone 13 virtual keyboard effortlessly, and make Answer word highlighting immediately discoverable with a Pompompurin beret-highlighter icon and live Study preview.

### Target Files
* `src/engine/testModes.ts`
* `src/ai/cardEnricher.ts`
* `src/ai/index.ts`
* `src/assets/purin/NavIcons.tsx`
* `src/assets/purin/index.ts`
* `src/components/ActiveRecallStage.tsx`
* `src/components/PolymorphicCardForm.tsx`
* `src/components/HighlightNoteEditor.tsx`
* `src/styles/primitives.css`
* `src/styles/animations.css`

### Implemented Specifications
1. **Progressive Word-by-Word Slot Engine (`src/engine/testModes.ts`):**
   * Exported `AnswerSlotToken`, `ProgressiveAnswerPlan`, `buildProgressiveAnswerPlan()`, `matchProgressiveInput()`, and `formatSlotHintMask()`.
   * Parses explicit `{{c1::...}}` highlighted answers into visible context tokens and blankable word tokens (auto-skipping connector glue words `of, the, a, an, and, or, in, on, to, for, de, y, ng, sa` inside `>= 3`-word phrases), or enables progressive slots automatically for unhighlighted `1`–`6` blankable-word answers while preserving single-shot typed recall for long unhighlighted paragraphs (`> 6` blankable words).
   * Matches typed words order-independently (1 word or multiple words at once) with NFD diacritic stripping and per-word fuzzy typo tolerance for words `>= 4` chars (strict matching for pure numbers).
2. **On-Demand Inline AI Explanation (`src/ai/cardEnricher.ts`, `src/ai/index.ts`):**
   * Exported `explainConceptInline()` routed strictly through `executeWithFreeTierModel('gemini-3.5-flash-lite', ...)` (`timeoutMs: 12_000`, `maxOutputTokens: 280`, model-aware zero/minimal thinking suppression, `AbortController` forwarding) returning crisp 2–3 sentence plain-language tutor explanations.
3. **Custom `2.5px`-Stroke Study & Highlighter Icons (`src/assets/purin/NavIcons.tsx`, `src/assets/purin/index.ts`):**
   * Added and exported `HintKeyIcon`, `RevealEyeIcon`, `ExplainFlameIcon`, `SendArrowIcon`, and `PurinHighlighterIcon` (chisel-tip highlighter topped with a tiny Pompompurin beret cap).
4. **Gizmo-Style Typed Recall Stage & Slim 3-Pill Helper Strip (`src/components/ActiveRecallStage.tsx`, `src/styles/primitives.css`, `src/styles/animations.css`):**
   * Renders `.study-slot-divider` + `.study-slot-row` inside the flashcard with `.study-slot-pill--blank`, `.study-slot-pill--solved` (`.anim-slot-pop`), `.study-slot-pill--hinted`, and `.study-slot-pill--revealed` pills.
   * Places `.study-inline-input-wrap` + `SendArrowIcon` and the single-row `.study-helper-strip` (`Hint`, `Reveal` replacing `Don't Know`, `Explain` toggling `.study-explain-drawer` with Dexie `remediationNote` caching, live elapsed timer + Tier 3 ghost `Stop`, and `Add AI Key` handoff) directly beneath the card while hiding `.study-dock-inline` during active typing for clean iPhone 13 keyboard ergonomics.
   * Keeps synchronous input focus across word locks (`preventScroll: true`), plays a `220ms` `.anim-input-shake` + apricot border flash on wrong words, grades FSRS rating `3` (clean) or `2` (*Hard*, when `Hint` or `Explain` was used; rating `1` if every slot was revealed via Hint or `Reveal`), and reveals the single Tier 1 **`Got It — Next`** or **`Try Again Later`** CTA on resolution.
5. **Pompompurin Highlighter Affordance & Live Slot Preview (`src/components/PolymorphicCardForm.tsx`, `src/components/HighlightNoteEditor.tsx`, `src/styles/primitives.css`):**
   * Added `.highlighter-header-row` above the Answer `HighlightNoteEditor` for `qa` and `image` cards (`PurinHighlighterIcon` pill badge + `"Tap or drag words to blank"` / `"N word(s) blanked"` + conditional Tier 3 ghost `Clear`), added warm hover custard tint and dashed underline affordance on unhighlighted words in `'answer'` mode, and rendered a compact 1-line **Study preview** strip (`.study-preview-strip`) below the Answer editor showing live `.study-slot-pill--blank` slots.

---

## Phase 6.11 — Retry Helper-Strip Reset, Unified Fill-Blanks Slots, Highlighter Cursor/Selection, Cloud-Delete Tombstones & Fast PWA SW Updates *(Completed)*

### Objective
Ensure `Hint` / `Reveal` / `Explain` and `_ _` word slots reset reliably on every card retry (including 1-card decks), unify `Fill Blanks` / `cloze` with the progressive word-slot experience, make Answer highlighting unmistakable with a custom Pompompurin highlighter cursor and direct textarea selection-to-blank pill, stop deleted decks from resurrecting on cloud boot sync via persistent tombstones, and activate fresh PWA bundles promptly after deploys.

### Target Files
* `src/components/ActiveRecallStage.tsx`
* `src/components/HighlightNoteEditor.tsx`
* `src/components/PolymorphicCardForm.tsx`
* `src/styles/primitives.css`
* `src/db/dexie.ts`
* `src/platform/backupSync.ts`
* `src/platform/index.ts`
* `src/main.tsx`
* `vite.config.ts`

### Implemented Specifications
1. **Retry Helper-Strip Reset & Unified `Fill Blanks` (`src/components/ActiveRecallStage.tsx`):**
   * Keyed per-card state reset on `[session.currentIndex, currentConcept?.id, testMode, quizSettings.questionStyle]` alongside explicit resets inside `handleContinueAfterBreak` before `dismissPuddingBreak`, guaranteeing clean `_ _` slots, empty input, and visible `Hint` / `Reveal` / `Explain` pills on every retry turn.
   * Unified `renderedMode === 'fill_blanks'` (including `cardFormat === 'cloze'` / Highlight Notes) with progressive `_ _` slots, inline `"Type your answer..."` + `SendArrowIcon`, and the 3-pill `Hint` / `Reveal` / `Explain` strip whenever `progressivePlan.enabled` is `true`, hiding `.study-dock-inline` while actively typing.
2. **Custom Pompompurin Highlighter Cursor & Textarea Selection-to-Blank Bridge (`src/styles/primitives.css`, `src/components/HighlightNoteEditor.tsx`, `src/components/PolymorphicCardForm.tsx`):**
   * Styled `.highlight-token-canvas` / `.highlight-editor-surface` and `.highlight-word` / `.highlight-token` with a custom inline SVG data-URI cursor depicting a tilted custard-yellow (`#F6C445`) chisel-tip marker with a beret-brown (`#5C3A21`) cap (`2 22` hotspot) and upgraded unhighlighted answer tokens to tactile dashed-underline chips.
   * Tracked `onSelect` / `onMouseUp` / `onKeyUp` on the Answer `<textarea>` and exposed an imperative `toggleSelectionRange()` handle, surfacing a Tier 2 `.btn-stationery` **`Blank "<trimmedSelection>"`** pill (`PurinHighlighterIcon`) in `.highlighter-header-row` that toggles `{{c1::...}}` highlighting and keeps the live **Study preview** strip synced.
3. **Permanent Cloud Deletion Tombstones (`src/db/dexie.ts`, `src/platform/backupSync.ts`, `src/platform/index.ts`):**
   * Persisted `purin_deleted_deck_ids_v1` in `localStorage` (`getDeletedDeckTombstones()`, `addDeletedDeckTombstone()`, `removeDeletedDeckTombstone()`), wired `deleteDeckCascade()` to tombstone + call non-blocking `deleteDeckFromCloud()`, updated `syncLibraryWithFirestore()` to skip and batch-delete tombstoned remote decks/concepts, and cleared tombstones on explicit create/import/clone.
4. **Fast PWA Service Worker Update Activation (`src/main.tsx`, `vite.config.ts`):**
   * Enabled Workbox `cleanupOutdatedCaches`, `clientsClaim`, and `skipWaiting`, and added `setupFastServiceWorkerUpdates()` in `src/main.tsx` to check `registration.update()` on `visibilitychange` and reload cleanly on `controllerchange`.

---

## Phase 6.12 — Single Unified Answer Box & Multi-Word Drag-to-Highlight Fix *(Completed)*

### Objective
Eliminate the duplicate second Answer box inside `.unified-card-box` when authoring or editing `Q&A` / `Image` cards, enable direct drag-to-blank inside the Answer `<textarea>` with the Pompompurin chisel-tip highlighter cursor, and fix the multi-word drag stop bug in `HighlightNoteEditor` across both desktop mouse and mobile touch screens.

### Target Files
* `src/engine/clozeHighlighter.ts` *(new)*
* `src/components/PolymorphicCardForm.tsx`
* `src/components/HighlightNoteEditor.tsx`
* `src/styles/primitives.css`

### Implemented Specifications
1. **Single Unified Answer Section (`src/components/PolymorphicCardForm.tsx`, `src/components/HighlightNoteEditor.tsx`, `src/styles/primitives.css`):**
   * Removed the separate second Answer box below the `<textarea>` so `.unified-card-box` renders strictly one Answer surface in both `AddCardsWorkspace` and `InlineCardEditorModal`.
   * Kept `.highlighter-header-row` at the top with `PurinHighlighterIcon`, `"Drag across words to blank"` / `"N word(s) blanked"` status, a Tier 3 ghost mode toggle (`Highlight Words` / `Edit Text` when answer text is non-empty), a conditional Tier 3 ghost `Clear` button (`>= 1` word highlighted), and the 1-line **Study preview** strip (`_ _`) directly below.
2. **Direct Textarea Drag-to-Blank & Bug-Free Multi-Word Sweep (`src/components/PolymorphicCardForm.tsx`, `src/components/HighlightNoteEditor.tsx`, `src/styles/primitives.css`):**
   * Applied the Pompompurin chisel-tip highlighter SVG cursor (`.unified-card-textarea--highlighter`, `2 22` hotspot) whenever `idealAnswer.trim().length > 0`; dragging across text inside the Answer `<textarea>` (`onMouseUp` / `onTouchEnd`) expands cleanly to whole-word boundaries via `applyTextareaRangeToCloze()`, writes `{{c1::...}}` phrases immediately, collapses the browser OS selection, and switches into the inline word-chip canvas (with 1-click `Edit Text` or canvas double-click switching back).
   * Fixed multi-word drag stopping at word 1 in `HighlightNoteEditor.tsx` by rendering `<span role="button" tabIndex={0} data-token-idx={wordIdx}>` with `user-select: none; -webkit-user-select: none; touch-action: none;`, handling parent `.highlight-token-canvas` `onPointerMove` via `document.elementFromPoint(e.clientX, e.clientY)` to apply `dragTargetStateRef` across the entire contiguous range `[Math.min(start, hoverIdx) .. Math.max(start, hoverIdx)]`, and guarding `onClick` on `window` `pointerup`/`pointercancel` so multi-word drags never reset on release.

---

## Phase 6.13 — Pompompurin Sticker Illustrations, Sprite Auto-Trim & Pudding-Physics Micro-Animations *(Completed)*

### Objective
Integrate all 6 handcrafted Pompompurin sticker illustrations across the app with crisp transparent bounding-box auto-trimming, dark-mode outline contrast, and pure-CSS pudding-physics micro-animations that pause cleanly under `prefers-reduced-motion: reduce`, while keeping `PeekingPurinHead` + `PeekingPurinPaws` intact on active flashcards.

### Target Files
* `src/assets/purin/stickers/*.png` *(auto-trimmed)*
* `src/assets/purin/stickers.ts` *(new)*
* `src/assets/purin/PurinSticker.tsx` *(new)*
* `src/assets/purin/index.ts`
* `src/assets/purin/PurinBrandMark.tsx`
* `src/assets/purin/PuddingMeter.tsx`
* `src/styles/animations.css`
* `src/styles/primitives.css`
* `src/App.tsx`
* `src/components/PurinIntroSplash.tsx`
* `src/components/StudyHub.tsx`
* `src/components/DeckDetailView.tsx`
* `src/components/FileImportTab.tsx`
* `src/components/FeynmanTeachBackModal.tsx`
* `src/components/DailyReviewModal.tsx`
* `src/components/ActiveRecallStage.tsx`

### Implemented Specifications
1. **Sprite Auto-Trim & Typed Sticker Kit (`src/assets/purin/stickers/`, `src/assets/purin/stickers.ts`, `src/assets/purin/PurinSticker.tsx`, `src/assets/purin/index.ts`):**
   * Auto-trimmed all 6 PNG stickers to their non-transparent pixel bounding boxes (`alpha > 10`) + `4px` margin (`purin_graduate.png` `375×666` → `141×171`, `purin_quiz_loading.png` `500×500` → `435×253`, `purin_relaxing.png` `500×500` → `356×327`, `purin_school.png` `500×500` → `262×242`, `purin_studying.png` `500×500` → `417×439`, `purin_study_icon.png` `500×500` → `491×376`).
   * Exported static Vite URLs (`stickers.ts`) and `<PurinSticker />` (`PurinSticker.tsx`) with `decoding="async"`, `draggable={false}`, `object-fit: contain`, accessible `alt`/`decorative` handling, and `flipX` wrapper mirroring.
2. **Pudding-Physics Animations & Night-Mode Contrast (`src/styles/animations.css`, `src/styles/primitives.css`):**
   * Added `.anim-sticker-megaphone`, `.anim-sticker-relax`, `.anim-sticker-graduate`, `.anim-sticker-march`, `.anim-sticker-float`, `.anim-sticker-emblem`, and `.purin-intro-sticker-enter`, all disabled cleanly under `@media (prefers-reduced-motion: reduce)`.
   * Added warm custard dark-mode outline halo (`filter: drop-shadow(0 0 5px rgba(255, 245, 220, 0.22));`) on `[data-theme="dark"] .purin-sticker`.
3. **Strategic Sticker Placements:**
   * **`purin_studying.png`:** `34×34` circular custard `.purin-brand-badge` in `PurinBrandMark.tsx` with `.anim-sticker-emblem` hover wiggle.
   * **`purin_study_icon.png`:** Centerpiece in `PurinIntroSplash.tsx` (`clamp(148px, 24vw, 188px)`, `.purin-intro-sticker-enter` + `.anim-sticker-float`) and top of `.deck-empty-quickstart` in `DeckDetailView.tsx` (`116px`).
   * **`purin_quiz_loading.png`:** Perched flush along the top border of `.daily-companion-strip` in `StudyHub.tsx` (`64px`, when `totalDue > 0`) and mounted in AI loading states in `FileImportTab.tsx` (`60px`), `FeynmanTeachBackModal.tsx` (`56px`), and `ActiveRecallStage.tsx`'s `.study-explain-drawer` (`52px`).
   * **`purin_relaxing.png`:** Displayed in `StudyHub.tsx` (`76px`, when `totalDue === 0`) and `ActiveRecallStage.tsx` (`96px`, empty due-scope state).
   * **`purin_school.png`:** Marching progress bar runner (`showRunner` on `PuddingMeterTrack`, `34px`, `scaleX(-1)` + `.anim-sticker-march`, `left: clamp(0%, ${pct}%, calc(100% - 34px))`) in `ActiveRecallStage.tsx`, and beside the title in `DailyReviewModal.tsx` (`44px`).
   * **`purin_graduate.png`:** Celebrates Session Complete in `ActiveRecallStage.tsx` (`112px`), `result.score >= 85` in `FeynmanTeachBackModal.tsx` (`76px`), and `masteryPct === 100` decks in `DeckDetailView.tsx` (`48px`).

---

## Phase 6.14 — Sticker Artifact Cleanup, Subject-Synced Home Strip, Empty-Deck Header Simplification & Study Slot Polish *(Completed)*

### Objective
Eliminate stray faint/disconnected pixels on `purin_graduate.png`, align Session Complete copy with the graduation celebration sticker, sync the Home Daily Companion Strip with active subject filters and balanced desktop proportions, simplify empty `0`-card deck headers, and improve active recall blank-slot legibility and marching runner top/left clearance.

### Target Files
* `src/assets/purin/stickers/purin_graduate.png`
* `src/components/ActiveRecallStage.tsx`
* `src/components/StudyHub.tsx`
* `src/components/DeckDetailView.tsx`
* `src/assets/purin/PuddingMeter.tsx`
* `src/styles/primitives.css`

### Implemented Specifications
1. **Graduate Sticker Cleanup & Session Complete Copy (`src/assets/purin/stickers/purin_graduate.png`, `src/components/ActiveRecallStage.tsx`):**
   * Filtered `purin_graduate.png` via a zero-dependency Node connected-component flood-fill keeping the main mascot component intact, clearing `153` stray/faint pixels outside it, and re-cropping cleanly to `alpha > 10` + `4px` transparent margin (`141×171`).
   * Updated Session Complete heading from `"Nap time! You cleared this stack. Streak +1."` to **`"Nice work! Stack cleared. Streak +1"`** (or **`"Stack cleared! Keep the streak rolling."`** when no reviews were completed).
2. **Subject-Synced Home Daily Strip & Balanced Desktop Rhythm (`src/components/StudyHub.tsx`, `src/styles/primitives.css`):**
   * Synced `.daily-companion-strip` badges, `purin_quiz_loading.png` / `purin_relaxing.png` stickers, `PuddingMeterTrack` progress (`scopedProgressPct`), and Tier 1 CTA to `activeSubject` (`"{scopedDue} due"` + **`Review {activeSubject} ({scopedDue})`** when `scopedDue > 0`; **`All caught up in {activeSubject}!`** + `purin_relaxing.png` when `scopedDue === 0`).
   * Capped `.daily-strip-meter` to `max-width: 440px` and `.daily-strip-main` to `max-width: 520px` on desktop (`>= 768px`) for balanced rhythm.
3. **Empty-Deck Header Simplification & Helper Legibility (`src/components/DeckDetailView.tsx`, `src/styles/primitives.css`):**
   * Hid `.deck-action-toolbar` when `concepts.length === 0` so empty decks show only the top nav, subject pill, deck title, `0 cards`, `0%` mastery bar, and `.deck-empty-quickstart`.
   * Upgraded `.deck-empty-quickstart .deck-empty-subtitle` and `.deck-empty-quickstart .deck-drop-formats` to `font-size: 0.875rem; color: var(--ink-secondary);`.
4. **Blank Slot Contrast & Marching Runner Headroom (`src/styles/primitives.css`, `src/assets/purin/PuddingMeter.tsx`):**
   * Strengthened `.study-slot-pill--blank` with `padding: 4px 12px; font-weight: 800; color: var(--ink-secondary); border-bottom: 2px solid var(--caramel-accent);`.
   * Increased `.study-overlay-shell` top clearance to `padding-top: max(16px, env(safe-area-inset-top, 16px));` and clamped `PuddingMeterTrack`'s marching runner to `left: clamp(4px, ${clamped}%, calc(100% - 34px))`.

---

## 4. How to Execute Phase 6 with Antigravity

1. Save this file as **`purinstudy_ui_overhaul_plan.md`** in the root folder of your `Purin-Study` repository (right beside `project_context.md` and `purinstudy_design_system.md`).
2. Run **one sub-phase at a time** in Antigravity (`Phase 6.0` → `Phase 6.1` → `Phase 6.2` → `Phase 6.3`), pushing to GitHub after each pass so you can inspect the live result on both Desktop and your iPhone 13.
3. After Antigravity completes each sub-phase and updates `project_context.md`, attach the updated `project_context.md` (plus screenshots if you want a visual review) to the Planner so we can verify every detail before issuing the next sub-phase prompt.