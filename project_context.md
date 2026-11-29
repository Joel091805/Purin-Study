# Purin Study — Project Context (Builder ↔ Planner Sync)

> **Purpose:** Shared source of truth between the **Builder** (Antigravity) and the **Planner** (Google Gemini). Updated at the end of each phase so architectural decisions, folder paths, installed packages, and upcoming milestones stay 100% aligned.

---

## 1. Current Project Status

* **Completed:**
  * **Phase 0 — Project Scaffolding & PWA Setup**
  * **Phase 1 — "Soul Anchor" UI, Core State Machine & Manual Studio**
  * **Phase 2 — Full Pompompurin Shell, Recall Ladder & Tactile Polish**
  * **Phase 2.5 — Visual & Mobile Polish**
  * **Phase 2.6 — Gizmo-Style Information Architecture Refactor & QA Bug Fixes**
  * **Phase 2.7 — Gizmo Test Mode Selector & Anki-Bloat Removal**
  * **Phase 2.8 — Full-Screen Desktop Layout, Gizmo Mode Dropdown & Complete Delete/Deck Management**
  * **Phase 2.9 — Dropdown Z-Index Fix, Full-Size Polymorphic Card Workspace & Highlight-to-Answer**
  * **Phase 2.9.1 — Test Mode Dropdown Polish & Card Creator Cleanup**
  * **Phase 2.9.2 — Study Stage Spacing, Mode-Specific Layouts & Mobile Sheet Fix**
  * **Phase 2.9.4 — Gizmo Quiz Settings Modal & Auto-Filled Multiple Choice Distractors**
  * **Phase 2.9.5 — Gizmo Answer Highlighting & Typed Q&A Active Recall**
  * **Phase 3 — Any-File Ingestion & Mandatory $0-Cost Free-Tier AI Pipeline**
  * **Phase 3.1 — Valid Gemini Free-Tier Model IDs & Phase 3 UX/Mobile Polish**
  * **Phase 3.2 — Gemini 3.5 Model Routing, Zero-RPD Key Validation & Clean Error Formatting**
  * **Phase 3.3 — Single-Shot First Extraction & Macro-Chunk Deduplication**
  * **Phase 3.4 — Comprehensive Reviewer Coverage & Per-Card Chapter Provenance**
  * **Phase 3.5 — Chapter-Aware Macro-Batching & 100% Reviewer Item Coverage**
  * **Phase 3.6 — 100% Verbatim Reviewer Importer, Column-Aware PDF Extraction & Fast AI Timeout Failover**
  * **Phase 4 — Feynman "Teach-Back" Mode, Weekly "Boss Rounds", JSON Deck Export/Import & Optional Firebase Cloud Sync**
  * **Phase 4.5 — Multi-User Deck Share Codes, Zero-Config Firebase Sign-In & Production PWA Hosting Setup**
  * **Phase 4.6 — iOS Safari / Standalone PWA Boot Fix, Lazy Parser Loading & Startup Error Boundary**
  * **Phase 4.7 — iOS Safari & Standalone PWA Google Sign-In Fix**
  * **Phase 5 — Custom Pompompurin App Icons, Capacitor Native Packaging, Taptic Haptics & GitHub Actions Build Workflows**
  * **Phase 6.0 — Critical QA Bug Fixes, Structural Modal Cleanup & App-Wide Copy Purge**
  * **Phase 6.1 — Pompompurin World, Intro Animation & Tactile Component System**
  * **Phase 6.2 — Header Consolidation, Above-the-Fold Home Hub & Deck Detail Redesign**
  * **Phase 6.3 — Expressive Study Stage, Single-Viewport Boss Round, Stats & Add Cards Polish**
  * **Phase 6.5 — Desktop Full-Screen Sidebar Workspace, 3-Tier Button Hierarchy & UX Law Overhaul**
  * **Phase 6.6 — Add Cards Workspace Redesign, Boss Round Removal, Scoped Daily Review & Subject/Tag Filtering**
  * **Phase 6.7 — Study Mode Pool Isolation, PDF Truncation Fix, Tag Taxonomy Cleanup & Filter Bar Polish**
  * **Phase 6.8 — True AI Feynman Concept Tutor & Modal UX Redesign**
  * **Phase 6.9 — Fast Feynman Grading, Unclipped Modal Layout & Smart Entity-Aware MCQ Distractors**
  * **Phase 6.10 — Gizmo-Style Progressive Word-Slot Recall, Study Helper Strip (`Hint` / `Reveal` / `Explain`) & Pompompurin Highlighter Affordance**
  * **Phase 6.11 — Retry Helper-Strip Reset, Unified Fill-Blanks Slots, Custom Highlighter Cursor/Selection Bridge, Cloud-Delete Tombstones & Fast PWA SW Updates**
  * **Phase 6.12 — Single Unified Answer Box & Multi-Word Drag-to-Highlight Fix**
* **Next Up:** **Phase 6.4 — Full-App QA & Stress-Testing Pass** (active Phase 6 spec: [`purinstudy_ui_overhaul_plan.md`](purinstudy_ui_overhaul_plan.md))
* **Build & Lint Status:** `npm run build` (`tsc -b && vite build`) and `npm run lint` (`eslint .`) verified passing after final Phase 6.12 edits.

---

## 2. Tech Stack & Installed Packages (`package.json`)

| Category | Package | Installed Version | Notes |
| :--- | :--- | :--- | :--- |
| **UI Runtime** | `react`, `react-dom` | `^19.3.1` | React 19 with `react-jsx` transform |
| **Build & Tooling** | `vite`, `typescript` | `^8.4.0`, `~6.0.3` | Strict TS (`noUnusedLocals`, `erasableSyntaxOnly`, `verbatimModuleSyntax`) |
| **PWA** | `vite-plugin-pwa` | `^2.0.0` | Workbox SW generation (`registerSW.js`, `manifest.webmanifest`) |
| **Local Database** | `dexie`, `dexie-react-hooks` | `^4.4.7`, `^4.4.0` | Wired in Phase 1 (`src/db/schema.ts`, `src/db/dexie.ts`, `useLiveQuery`) |
| **Spaced Repetition** | `ts-fsrs` | `^6.0.1` | Wired in Phase 1 (`src/engine/fsrsScheduler.ts` + interval previews) |
| **AI & Validation** | `@google/genai`, `zod` | `^3.6.1`, `^4.6.7` | Wired in Phase 3 (`src/ai/` free-tier extraction & card enrichment) |
| **Client File Parsers** | `pdfjs-dist`, `mammoth`, `jszip` | `^6.5.438`, `^1.13.0`, `^3.10.2` | Wired in Phase 3 (`src/parsers/` offline PDF, DOCX, PPTX, TXT/MD/CSV & image ingestion) |
| **Optional Cloud Sync** | `firebase` | `^13.4.0` | Wired in Phase 4 (`src/platform/backupSync.ts` strictly modular `firebase/app`, `firebase/auth`, `firebase/firestore`) |
| **Native Packaging** | `@capacitor/core`, `@capacitor/ios`, `@capacitor/android`, `@capacitor/haptics`, `@capacitor/cli` | `^8.6.3` (`haptics` `^8.0.2`) | Wired in Phase 5 (`capacitor.config.ts`, `src/platform/haptics.ts`, `src/platform/backupSync.ts`, GitHub Actions `.apk` & `.ipa` workflows) |

### Deferred Dependencies
* None — all planned Phase 0–5 dependencies are installed.

---

## 3. Changes Made in Phase 0

1. **Dependencies Installed:**
   * Runtime: `dexie`, `dexie-react-hooks`, `ts-fsrs`, `@google/genai`, `zod`
   * Dev: `vite-plugin-pwa`
2. **Vite & TypeScript Configuration:**
   * [`vite.config.ts`](vite.config.ts): Added `VitePWA` (`registerType: 'autoUpdate'`, `includeAssets: ['favicon.svg']`) with Web App Manifest (`name: 'Purin Study'`, `short_name: 'Purin Study'`, `display: 'standalone'`, `theme_color: '#FFF9E6'`, `background_color: '#FFF9E6'`, `start_url: '/'`). Added `@` path alias resolving to `./src`.
   * [`tsconfig.app.json`](tsconfig.app.json): Added `paths: { "@/*": ["./src/*"] }` to match the Vite alias.
3. **HTML Shell & Typography:**
   * [`index.html`](index.html): Set `<html lang="en" data-theme="light">`, title `Purin Study`, mobile viewport meta with `viewport-fit=cover`, `theme-color` (`#FFF9E6`), Apple PWA meta tags, and Google Fonts imports for `Nunito` (700/800/900), `Plus Jakarta Sans` (400/500/600/700), and `JetBrains Mono` (500/600).
4. **Styles & Boilerplate Cleanup:**
   * [`src/main.tsx`](src/main.tsx): Replaced `./index.css` import with `./styles/tokens.css`.
   * Deleted unused Vite boilerplate files `src/App.css` and `src/index.css`.
   * [`src/styles/tokens.css`](src/styles/tokens.css): Kept all existing Day Custard & Night Roasted Caramel tokens, tactile primitives (`.bg-paper-grain`, `.card-stationery`, `.btn-pudding`, `.pill-cloze`), and Pudding Physics keyframes; appended a minimal base document reset (`box-sizing: border-box`, zero margin, `min-height: 100dvh`, default canvas/ink/font inheritance).
5. **Phase 0 Verification Screen:**
   * [`src/App.tsx`](src/App.tsx): Built a minimal "Phase 0 Ready" screen rendering `.bg-paper-grain` canvas, `.card-stationery` Vanilla card (`#FFFDF7` with `2px solid #5C3A21` border and `#7B4B2A` hard offset shadow in Day mode), semantic palette swatches, `JetBrains Mono` active-theme readout, and a `.btn-pudding` Day/Dark theme toggle that updates `<html data-theme>` (`light` ↔ `dark`) and `<meta name="theme-color">` (`#FFF9E6` ↔ `#221812`). Uses inline SVG icons (no Unicode emojis).
6. **Directory Skeleton Created (Empty Folders):**
   * `src/db/`
   * `src/engine/`
   * `src/ai/`
   * `src/parsers/`
   * `src/platform/`
   * `src/components/`
   * `src/assets/purin/`

---

## 3.5. Changes Made in Phase 1

1. **Styles & Motion (`src/styles/`):**
   * [`src/styles/primitives.css`](src/styles/primitives.css): Added CLS=0 layout bands (`.purin-shell`, `.purin-top-chrome` 56px, `.purin-stage` max 640px, `.purin-bottom-dock` 96px), tactile buttons (`.btn-stationery`, `.btn-icon`, `.btn-rating` with semantic apricot/matcha/purin hard shadows), `.keycap` desktop hints, `.pudding-meter-bar`, `.card-stage-wrapper` ("Paws Over the Border" z-index layering), `.pudding-break-drawer`, `.folder-tabs`, stationery form inputs, and `.modal-backdrop`.
   * [`src/styles/animations.css`](src/styles/animations.css): Added 260ms 3D Y-axis card flip (`.flip-scene`, `.flip-card`, `.flip-face--front/back`), `.anim-drawer-unfold`, `.anim-mascot-bob`, and full `@media (prefers-reduced-motion: reduce)` degradation to 150ms opacity crossfade.
   * [`src/main.tsx`](src/main.tsx): Imported `tokens.css`, `primitives.css`, and `animations.css`.
2. **Custom 5-Piece Purin SVG Kit (`src/assets/purin/`):**
   * [`src/assets/purin/PeekingPurin.tsx`](src/assets/purin/PeekingPurin.tsx): `PeekingPurinHead` (`expression: 'focused' | 'streak' | 'pudding-break' | 'celebrate'`) at `z-index: 5` and `PeekingPurinPaws` overlapping the card's top `2px` border at `z-index: 12`.
   * [`src/assets/purin/PuddingMeter.tsx`](src/assets/purin/PuddingMeter.tsx): Caramel pudding cup anchored to the session progress bar with `wobbleKey`-driven `.anim-wobble`.
   * [`src/assets/purin/SleepingPurinMuffin.tsx`](src/assets/purin/SleepingPurinMuffin.tsx): Purin & Muffin napping illustration for empty deck / daily completion states.
   * [`src/assets/purin/BeretStamp.tsx`](src/assets/purin/BeretStamp.tsx): Circular matcha stationery ink stamp for concepts with `stability >= 21` days.
   * [`src/assets/purin/NavIcons.tsx`](src/assets/purin/NavIcons.tsx) & [`src/assets/purin/index.ts`](src/assets/purin/index.ts): Unified `2.5px` rounded stroke icons (`StudyIcon`, `DecksIcon`, `StudioIcon`, `StatsIcon`, `SunIcon`, `MoonIcon`, `CloseIcon`, `PlusIcon`, `CheckIcon`).
3. **Local Database, FSRS Engine & Remediation Queue (`src/db/`, `src/engine/`):**
   * [`src/db/schema.ts`](src/db/schema.ts): Exported canonical types and interfaces (exact signatures listed below).
   * [`src/db/dexie.ts`](src/db/dexie.ts): `PurinStudyDB` (`decks`, `concepts`, `reviewLogs`, `cachedDocuments`), CRUD helpers, transactional `persistReviewOutcome()`, and idempotent `seedSampleDeckIfEmpty()` seeding **"Networking 2 — OSPF & VLANs"** (6 concepts with clozes, distractors, and remediation notes) on first run.
   * [`src/engine/fsrsScheduler.ts`](src/engine/fsrsScheduler.ts): `ts-fsrs` wrapper (`getRatingPreviews()`, `scheduleConceptReview()`, `formatInterval()`, `RATING_META` `as const`). Maps `learning_steps` cleanly for `ts-fsrs` v6.
   * [`src/engine/sessionQueue.ts`](src/engine/sessionQueue.ts): Unlimited-hearts "Pudding Break" remediation queue (`createSessionState()`, `applyReviewToSession()`, `dismissPuddingBreak()`) re-inserting missed cards at `currentIndex + 3` (clamped to queue tail) and requiring clean recall before completion.
   * [`src/engine/bulkParser.ts`](src/engine/bulkParser.ts): Offline parser supporting `Term :: Definition [:: Hint]`, `Q: ... A: ...` (single- or multi-line), and TSV (`Term\tDefinition[\tHint]`).
5. **Soul Anchor Active Recall Stage & Manual Deck Studio (`src/components/`, `src/App.tsx`):**
   * [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx): Peeking Purin paws over top border, 260ms 3D Y-axis flip, inline Pudding Break explanation drawer, fixed 96px bottom thumb-zone rating dock with live FSRS intervals, and desktop shortcuts (`Space`, `1–4`, `E`).
   * [`src/components/ManualDeckStudio.tsx`](src/components/ManualDeckStudio.tsx): Deck selector + New Deck creator, Quick Card form (`Ctrl/Cmd + Enter` save-and-next + `{{c1::word}}` text selection wrapper), Bulk Paste parser with live preview, and deck card list with edit/delete.
   * [`src/components/InlineCardEditorModal.tsx`](src/components/InlineCardEditorModal.tsx): Mid-session inline card editor (`E`) updating Dexie in place without breaking the active queue.
   * [`src/components/ClozeText.tsx`](src/components/ClozeText.tsx): Renders `{{c1::target}}` markers as `.pill-cloze`.
   * [`src/App.tsx`](src/App.tsx): Wired `seedSampleDeckIfEmpty()`, reactive `useLiveQuery`, Study/Studio switcher, and Day Custard / Night Roasted Caramel toggle.

---

## 3.6. Changes Made in Phase 2

1. **Platform Adapters (`src/platform/`):**
   * [`src/platform/audio.ts`](src/platform/audio.ts): Synthesized Web Audio API cardstock paper flip (`playPaperFlip()`), warm marimba streak chime (`playStreakChime()`), and soft wooden tap for Pudding Break (`playPuddingBreakTap()`), plus `localStorage`-backed mute state (`isAudioMuted()`, `setAudioMuted()`, `toggleAudioMuted()`).
   * [`src/platform/haptics.ts`](src/platform/haptics.ts): Capacitor-ready `triggerHaptic('light' | 'medium' | 'success' | 'warning')` adapter with safe web/desktop no-op fallback.
   * [`src/platform/storagePersist.ts`](src/platform/storagePersist.ts): `requestPersistentStorage()` calling `navigator.storage.persist()` on app boot.
   * [`src/platform/theme.ts`](src/platform/theme.ts): `getInitialTheme()` and `applyTheme()` persisting `light` / `dark` in `localStorage` and syncing `<html data-theme>` + `<meta name="theme-color">`.
   * [`src/platform/index.ts`](src/platform/index.ts): Barrel export for all platform adapters.
2. **Progressive Recall Ladder (`src/engine/recallLadder.ts` & `src/components/ActiveRecallStage.tsx`):**
   * [`src/engine/recallLadder.ts`](src/engine/recallLadder.ts): `resolveRecallLadder()` routing `stability < 2d` → Level 1 MCQ, `2d <= stability < 10d` → Level 2 Cloze, `stability >= 10d` → Level 3 Cold Typed Recall, with automatic graceful fallback when manual cards lack 3 distinct distractors or `{{c1::...}}` markers. Includes deterministic seeded MCQ shuffling (`buildMcqChoices()`) and case/punctuation-normalized fuzzy answer checking (`evaluateTypedRecall()`, `evaluateClozeRecall()`).
   * [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx): Upgraded with interactive Level 1 MCQ pill buttons (keyboard `1–4` on front face, FSRS rating `1–4` on back face), Level 2 Cloze inline input + `.pill-cloze` reveal, Level 3 Cold Typed Recall input with fuzzy verdict banner, `renderMode` logging to Dexie, and Web Audio / haptic feedback cues.
3. **Study Hub, Stats & 4-Tab Pompompurin Shell (`src/components/`, `src/assets/purin/`, `src/styles/`, `src/App.tsx`):**
   * [`src/assets/purin/NavIcons.tsx`](src/assets/purin/NavIcons.tsx): Added `VolumeOnIcon` and `VolumeOffIcon` (`2.5px` rounded stroke) for the persistent top-chrome mute toggle.
   * [`src/styles/primitives.css`](src/styles/primitives.css): Added responsive 4-tab navigation (`.purin-desktop-nav`, `.purin-mobile-nav`), tabbed custard folder deck cards (`.deck-folder-wrapper`, `.deck-folder-tab`, `.deck-folder-card`), FSRS stability bars (`.stability-track`, `.stability-fill`), MCQ option pills (`.mcq-option`), recall feedback banners, and `.stat-grid`.
   * [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx): Tabbed custard folder deck cards with live due-count pills, average FSRS stability bars (scaled to 21d mastery), `BeretStamp` badges on decks with mastered cards (`stability >= 21d`), `SleepingPurinMuffin` empty/completed states, and wobbling caramel `PuddingMeter` daily progress bar.
   * [`src/components/StatsView.tsx`](src/components/StatsView.tsx): Daily review count, streak, clean recall rate, mastered count (`BeretStamp`), Recall Ladder distribution bars, and per-deck FSRS stability overview.
   * [`src/components/ManualDeckStudio.tsx`](src/components/ManualDeckStudio.tsx): Added `BeretStamp` badge on mastered cards (`stability >= 21d`) in the deck card list.
   * [`src/App.tsx`](src/App.tsx): Wired 4-tab navigation (`Study`, `Decks`, `Studio`, `Stats`), persistent top-chrome mute & theme toggles, and `requestPersistentStorage()` on boot.

## 3.7. Changes Made in Phase 2.5 (Visual & Mobile Polish)

1. **Mobile Viewport, Safe-Area Bottom Nav & Custom Scrollbars (`src/styles/primitives.css`):**
   * Enforced `box-sizing: border-box`, `max-width: 100vw`, `overflow-x: hidden` on `.purin-shell` and symmetric `16px` (`var(--space-4)`) horizontal padding across `.purin-top-chrome`, `.purin-stage`, and `.purin-bottom-dock` to eliminate right-edge overflow on `360px–390px` viewports.
   * Fixed `.purin-mobile-nav` to `position: fixed; bottom: 0; left: 0; right: 0;` with `env(safe-area-inset-bottom, 0px)` padding, gave `.purin-stage` `padding-bottom: calc(84px + env(safe-area-inset-bottom, 0px))` on mobile, and cleared `.purin-bottom-dock` above the fixed mobile nav.
   * Styled `.textarea-stationery` (and `.stationery-textarea`) with `resize: none` and thin caramel scrollbars (`scrollbar-width: thin` + `::-webkit-scrollbar*`).
2. **Pompompurin Presence Across Tabs & Zero-Card Onboarding (`src/assets/purin/`, `src/components/StudyHub.tsx`, `src/components/StatsView.tsx`):**
   * [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx): Anchored `PeekingPurinHead` and `PeekingPurinPaws` onto the top `2px` border of the main Study Hub summary card via `.purin-peeking-card` ("Paws Over the Border" layering). Fixed zero-card copy (`allConcepts.length === 0`) to show *"Your desk is empty! Open Studio to add or import your first cards."* instead of the daily-clear message.
   * [`src/assets/purin/PurinAccents.tsx`](src/assets/purin/PurinAccents.tsx) & [`src/assets/purin/NavIcons.tsx`](src/assets/purin/NavIcons.tsx): Added unified `2.5px`-stroke `PurinPawBadge`, `PurinCleanRecallBadge`, and `ChevronDownIcon`, exported from [`src/assets/purin/index.ts`](src/assets/purin/index.ts).
   * [`src/components/StatsView.tsx`](src/components/StatsView.tsx): Added cohesive Purin SVG accents to all four KPI cards (`PuddingMeter`, `PurinPawBadge`, `PurinCleanRecallBadge`, and `BeretStamp`).
3. **Mobile Form Declutter & Responsive Desktop Grid (`src/components/ManualDeckStudio.tsx`, `src/styles/primitives.css`):**
   * Grouped optional fields (**Core Term**, **Pudding Break Hint**, **Cloze Sentence**) in [`src/components/ManualDeckStudio.tsx`](src/components/ManualDeckStudio.tsx) behind a collapsible **Advanced (Cloze & Hint)** toggle (`.btn-advanced-toggle`) so **Save & Next Card** stays visible above the fold on mobile.
   * Added `@media (min-width: 900px)` rules keeping `ActiveRecallStage` centered at `640px` while widening `StudyHub`, `ManualDeckStudio`, and `StatsView` to `920px` (`.purin-stage--wide`), with a 2-column `.deck-folder-grid` on Decks and a side-by-side `.studio-workbench-grid` (Quick Card form + sticky Live Flashcard Preview) in Studio.

## 3.8. Changes Made in Phase 2.6 (Gizmo-Style IA Refactor & QA Bug Fixes)

1. **QA Fix — Empty Seeded Deck Repair (`src/db/dexie.ts`):**
   * Upgraded `seedSampleDeckIfEmpty()` to verify whether `"Networking 2 — OSPF & VLANs"` actually has concepts in `db.concepts` (rather than stopping at `db.decks.count() > 0`). If the sample deck exists with `0` concepts, it transactionally populates the 6 OSPF/VLAN sample concepts while remaining idempotent once cards exist.
2. **2-Tab Navigation + Full-Screen Study Overlay (`src/App.tsx`, `src/components/ActiveRecallStage.tsx`):**
   * Simplified top-level desktop and mobile navigation from 4 tabs (`Study | Decks | Studio | Stats`) to **2 tabs**: **`Decks`** (Home) and **`Stats`**, alongside top-chrome audio mute and Day/Night theme toggles.
   * Converted `ActiveRecallStage` into a **full-screen study overlay** launched from a deck or the daily review banner, with a top-left `CloseIcon` (`X`) returning directly to the previous screen (eliminating the empty `Study` tab dead-end). Updated `persistReviewOutcome()` to log against `currentConcept.deckId` so cross-deck Daily Review sessions persist accurately.
3. **Unified Deck-Centric Flow (`src/components/StudyHub.tsx`, `src/components/DeckDetailView.tsx`):**
   * Refactored [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx) into a compact daily header card (with `PeekingPurinHead` + `PeekingPurinPaws`, daily streak, due count, inline **New Deck** creator, and **Review Due Cards** CTA when `dueCount > 0`) above the clickable **Deck Folder Card** grid, replacing raw `0.0d / 21d` decimals with **Mastery %** (`Math.min(100, Math.round((avgStability / 21) * 100))`).
   * Created [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx) with a top `← All Decks` button, deck title, subject tag, **Mastery %** progress bar, primary **Study Now** + **+ Add Cards** action row, and the full deck **Card List** with inline Edit (`InlineCardEditorModal`) and Delete actions on every card.
4. **Contextual Card Creator (`src/components/AddCardsModal.tsx`):**
   * Replaced `src/components/ManualDeckStudio.tsx` with [`src/components/AddCardsModal.tsx`](src/components/AddCardsModal.tsx) (pre-bound to the active `deckId`, removing the global `<select>` dropdown, right-hand Live Preview pane, and duplicate `Ctrl+↵` badges).
   * Features **Quick Card** and **Bulk Paste** mode pills (structured via `ADD_CARD_MODES` so a Phase 3 **Import File** pill slots in cleanly) and student-friendly labels (**Question**, **Answer**, and collapsible **Optional: Topic Tag, Hint & Cloze**) so **Save & Add Another** (`Ctrl/Cmd + Enter`) stays visible above the fold on mobile.
5. **Visual Breathing Room & Border Hierarchy (`src/styles/primitives.css`, `src/components/StatsView.tsx`, `src/components/InlineCardEditorModal.tsx`):**
   * Defined `--border-caramel` (`#DEC39A` Day / `#543D2E` Night) and introduced `.surface-panel` and `.card-list-row` with `1.5px solid var(--border-caramel)` and no drop shadow for passive layout containers (KPI stat cards, form wrappers, deck headers, and card list rows), reserving heavy `2px solid var(--border-ink-color)` + hard offset shadows (`0 4px 0`) strictly for interactive buttons and active study flashcards.

## 3.9. Changes Made in Phase 2.7 (Gizmo Test Mode Selector & Anki-Bloat Removal)

1. **User-Selected Test Modes Engine (`src/engine/testModes.ts`, `src/db/schema.ts`, `src/db/dexie.ts`):**
   * Removed automatic `stability`-based mode switching (`src/engine/recallLadder.ts`) and replaced it with [`src/engine/testModes.ts`](src/engine/testModes.ts), supporting 7 user-selectable `TestMode` options: **Q&A (Default)** (`qa`), **Multiple Choice** (`mcq`), **Fill the blanks** (`fill_blanks`), **Match pairs** (`match_pairs`), **True or False** (`true_false`), **Order items** (`order_items`), and **Image question** (`image_question`).
   * Added optional `imageDataUrl?: string` to `Concept` in [`src/db/schema.ts`](src/db/schema.ts) and wired it into `NewConceptDraft`, `buildNewConcept()`, and `updateConceptContent()` in [`src/db/dexie.ts`](src/db/dexie.ts). Expanded `RenderMode` to include all `TestMode` values while staying backward-compatible with existing `ReviewLog` entries.
   * Updated [`src/components/StatsView.tsx`](src/components/StatsView.tsx) and [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx) to import `MASTERY_STABILITY_DAYS` from `testModes.ts`, replacing the old Recall Ladder distribution section with **Card Mastery Breakdown** (`New & Learning`, `Familiar`, `Mastered`).
2. **Gizmo-Style Test Mode Selector & Quick Mode Switcher (`src/components/DeckDetailView.tsx`, `src/components/ActiveRecallStage.tsx`, `src/App.tsx`):**
   * Added **"How do you want to test yourself?"** radio selector styled in the Pompompurin stationery theme directly on [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx), passing the chosen `TestMode` when launching **Study Now**.
   * Added a quick mode switcher pill (`.mode-switcher-pill` + popover menu) inside [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx) so learners can switch between all 7 test modes mid-session.
3. **2-Button Binary Dock & Auto-Graded Interactive Quiz Modes (`src/components/ActiveRecallStage.tsx`, `src/styles/primitives.css`):**
   * Eliminated the 4-button `Again / Hard / Good / Easy` rating dock and all raw day-interval counters (`10m`, `8d`, `9d`, `13d`).
   * For **Q&A (Default)** and **Image question** flip cards, rendered only **2 tactile buttons** (`.rating-grid--binary`): **Still Learning** (FSRS rating `1` + Pudding Break) and **Got It!** (FSRS rating `3`).
   * For **Multiple Choice**, **Fill the blanks**, **Match pairs**, **True or False**, and **Order items**, answers are **auto-graded immediately**—persisting FSRS rating `3` and auto-advancing on correct recall, or persisting rating `1` and unfolding the inline Pudding Break drawer on miss.
4. **Essential-Only Manual Card Creation (`src/components/AddCardsModal.tsx`, `src/components/InlineCardEditorModal.tsx`, `src/assets/purin/NavIcons.tsx`):**
   * Stripped the `Optional: Topic Tag, Hint & Cloze` accordion, `Topic Tag`, `Hint`, `Cloze Sentence`, and `Wrap {{c1::word}}` button completely from both [`src/components/AddCardsModal.tsx`](src/components/AddCardsModal.tsx) and [`src/components/InlineCardEditorModal.tsx`](src/components/InlineCardEditorModal.tsx).
   * Kept only **Question**, **Answer**, and an optional **Attach Image** button (with `ImageIcon`, thumbnail preview, and remove/replace controls) alongside the **Bulk Paste** tab.

## 3.10. Changes Made in Phase 2.8 (Full-Screen Desktop Layout, Gizmo Mode Dropdown & Complete Delete/Deck Management)

1. **Full-Screen Desktop Layout (`src/styles/primitives.css`):**
   * Widened `.purin-stage--wide` and `.purin-top-chrome` on desktop (`@media (min-width: 1024px)`) from `920px` to `min(1360px, 94vw)` so `StudyHub`, `DeckDetailView`, and `StatsView` utilize full desktop screen real estate cleanly.
   * Updated `.deck-folder-grid` to scale across **3 columns** on wide desktop (`repeat(auto-fill, minmax(320px, 1fr))`).
   * Kept `ActiveRecallStage` centered at `max-width: 720px` (`.study-overlay-shell .purin-top-chrome--study`, `.purin-stage`, `.purin-bottom-dock`) for optimal reading ergonomics during active study sessions.
2. **Gizmo Compact Test Mode Dropdown (`src/components/DeckDetailView.tsx`, `src/components/ActiveRecallStage.tsx`, `src/styles/primitives.css`):**
   * Removed the 7-box "How do you want to test yourself?" radio card wall from [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx) and replaced it with a compact, tactile **Test Mode Dropdown (`Mode: Q&A (Default) ▾`)** positioned right beside **Study Now**, supporting all 7 modes with image counts and active checkmarks.
   * Mirrored the `Mode: <Label> ▾` dropdown format in the top bar of [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx).
3. **Gizmo Unified Card Authoring Box (`src/components/AddCardsModal.tsx`, `src/components/InlineCardEditorModal.tsx`, `src/styles/primitives.css`):**
   * Replaced the two separate textareas in [`src/components/AddCardsModal.tsx`](src/components/AddCardsModal.tsx) with **one unified stationery card container** (`.unified-card-box`) separated by a subtle dashed divider (`Question` on top with a top-right `Photo` button, `Answer` on bottom).
   * Added a compact **Card Format / Test Mode dropdown** in the bottom-left footer and a **Clear Draft** button (`TrashIcon`) in the bottom-right footer, with **`Save Card (Ctrl+↵)`** below and the **Bulk Paste** mode toggle at the top.
   * Replaced hardcoded OSPF networking placeholders with generic `"Type or paste a question..."` and `"Type or paste an answer..."` across card authoring and editing modals.
4. **Complete Delete & Deck Management (`src/db/dexie.ts`, `src/components/StudyHub.tsx`, `src/components/DeckDetailView.tsx`, `src/assets/purin/NavIcons.tsx`):**
   * Added transactional `deleteDeckCascade(deckId)` (deletes deck, `concepts`, and `reviewLogs` in one Dexie transaction), `renameDeck(deckId, title)`, `deleteAllConceptsInDeck(deckId)`, and `resetDeckProgress(deckId)` (resets FSRS fields back to `State.New` without deleting cards) in [`src/db/dexie.ts`](src/db/dexie.ts).
   * Added `TrashIcon`, `ResetIcon`, and `MoreIcon` (`2.5px` rounded stroke) to [`src/assets/purin/NavIcons.tsx`](src/assets/purin/NavIcons.tsx).
   * Surfaced **Rename Deck**, **Reset Progress**, **Clear All Cards**, and **Delete Deck** (with clean stationery confirmation dialogs) in a **Manage** menu on [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx), plus a quick delete button with confirmation dialog on each deck folder card in [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx).

## 3.11. Changes Made in Phase 2.9 (Dropdown Z-Index Fix, Full-Size Polymorphic Card Workspace & Highlight-to-Answer)

1. **Dropdown Stacking Fix & Clean Empty Deck State (`src/styles/primitives.css`, `src/components/DeckDetailView.tsx`, `src/components/ActiveRecallStage.tsx`):**
   * Added `.dropdown-elevated` (`position: relative; z-index: 60`) and elevated `.mode-switcher-menu` to `z-index: 100` so `Mode: Q&A (Default) ▾`, `Manage ▾`, and card-format menus always paint above sibling `.surface-panel.anim-pop-in` containers and cards, with click-outside and `Escape` dismissal across all dropdowns.
   * Kept `Study Now` disabled when `concepts.length === 0` and removed the duplicate `+ Add Cards` button inside the Sleeping Purin empty-deck card in [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx) so there is one clear `+ Add Cards` CTA.
2. **Structured Card Schema, Dexie Helpers & Native Study Renderer (`src/db/schema.ts`, `src/db/dexie.ts`, `src/engine/testModes.ts`, `src/components/ActiveRecallStage.tsx`):**
   * Exported `CardFormat` (`'qa' | 'mcq' | 'cloze' | 'order' | 'match' | 'true_false' | 'image'`) and added optional `cardFormat`, `orderedItems`, `matchPairs`, and `isTrueAnswer` fields to `Concept` in [`src/db/schema.ts`](src/db/schema.ts), wired through `NewConceptDraft`, `buildNewConcept()`, and `updateConceptContent()` in [`src/db/dexie.ts`](src/db/dexie.ts).
   * Added `CARD_FORMATS`, `resolveEffectiveTestMode()`, and `buildConceptMatchPairsBoard()` in [`src/engine/testModes.ts`](src/engine/testModes.ts) and updated [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx) so structured cards (`order`, `match`, `true_false`, `mcq`, `cloze`, `image`) render natively in default mode while preserving session-wide mode overrides.
3. **Full-Width Add Cards Workspace (`src/components/AddCardsWorkspace.tsx`, `src/components/DeckDetailView.tsx`):**
   * Replaced `AddCardsModal.tsx` with [`src/components/AddCardsWorkspace.tsx`](src/components/AddCardsWorkspace.tsx) (`max-width: 1120px` desktop container with `24px` card padding; full-screen sheet on mobile), single **`← Back to Deck`** header button, prominent **`Save Card (Ctrl+↵)`** action, three tabs (**Quick Card**, **Highlight Notes**, **Bulk Paste** — ready for Phase 3 **Import File**), and a live **Recently Added in This Session** sidebar/panel.
4. **Shared Polymorphic Card Form (`src/components/PolymorphicCardForm.tsx`, `src/components/InlineCardEditorModal.tsx`):**
   * Built [`src/components/PolymorphicCardForm.tsx`](src/components/PolymorphicCardForm.tsx) shared by both [`src/components/AddCardsWorkspace.tsx`](src/components/AddCardsWorkspace.tsx) and [`src/components/InlineCardEditorModal.tsx`](src/components/InlineCardEditorModal.tsx), dynamically morphing the unified Gizmo-style stationery card box across **Q&A**, **Multiple Choice**, **Fill the blanks**, **Order items**, **Match pairs**, **True or False**, and **Image question** (with click/drag/paste image dropzone).
5. **Gizmo-Style "Highlight-to-Answer" (`src/components/HighlightNoteEditor.tsx`):**
   * Built [`src/components/HighlightNoteEditor.tsx`](src/components/HighlightNoteEditor.tsx) used in both the **Highlight Notes** tab and the **Fill the blanks** card format, rendering text as interactive word tokens with warm custard highlighter styling (`#FDECC8` fill + `2px` `#F6C445` bottom border), desktop mouse drag-selection, mobile tap-to-toggle, automatic adjacent-word phrase merging, and one-click **`Create X Cards from Highlights`** generation into Dexie.

## 3.12. Changes Made in Phase 2.9.1 (Test Mode Dropdown Polish & Card Creator Cleanup)

1. **Unified `2.5px`-Stroke Test Mode Icons (`src/assets/purin/NavIcons.tsx`, `src/assets/purin/index.ts`):**
   * Added `QaModeIcon`, `McqModeIcon`, `FillBlanksIcon`, `MatchPairsIcon`, `TrueFalseIcon`, and `OrderItemsIcon` matching the Purin rounded `2.5px`-stroke SVG kit alongside `ImageIcon`, and exported them from [`src/assets/purin/index.ts`](src/assets/purin/index.ts).
2. **Test Mode Dropdown Polish (`src/components/DeckDetailView.tsx`, `src/components/ActiveRecallStage.tsx`, `src/styles/primitives.css`):**
   * **Trigger-to-Menu Width Alignment:** Added `.mode-switcher-wrap--toolbar` and `.mode-switcher-menu--match-trigger` so the `Mode: Q&A (Default) ▾` trigger sits as a compact pill beside **Study Now** on desktop (and full-width on narrow mobile) with its open popover matching the trigger width symmetrically.
   * **Mobile Height Overflow & Corner Clipping Fix:** Set `overflow: hidden` on the outer `.mode-switcher-menu` container and moved `max-height: min(65vh, 420px); overflow-y: auto; overscroll-behavior: contain;` with thin caramel scrollbar styling onto an inner `.mode-switcher-list` wrapper so all 7 options fit cleanly inside `390×844` mobile viewports and scrollbars never overlap the rounded `2px` border.
   * **Left Mode Icons & Image-Only Disabling:** Rendered each mode's `2.5px`-stroke icon on the left side of every option row in both [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx) and [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx). Kept all 6 standard test modes (`Q&A`, `Multiple Choice`, `Fill the blanks`, `Match pairs`, `True or False`, `Order items`) permanently enabled at full contrast regardless of card count, disabling only **Image question** when `imageCount === 0` (while keeping **Study Now** disabled when `concepts.length === 0`).
3. **Card Creator Cleanup (`src/components/PolymorphicCardForm.tsx`):**
   * **Fill Blanks:** Removed `OPTIONAL QUESTION / CONTEXT` so only the sentence input and interactive `HighlightNoteEditor` word-blanking highlighter remain, deriving `questionPrompt` automatically from the blanked sentence on save.
   * **True / False:** Removed `OPTIONAL EXPLANATION (SHOWN ON PUDDING BREAK)` so only the **Statement** input and **True / False** toggle buttons remain, preserving `remediationNote` in `src/db/schema.ts` and existing card records for Phase 3 AI extraction.

## 3.13. Changes Made in Phase 2.9.2 (Study Stage Spacing, Mode-Specific Layouts & Mobile Sheet Fix)

1. **Content-Hugging, Optically Centered Flashcard Stage (`src/styles/primitives.css`, `src/styles/animations.css`, `src/components/ActiveRecallStage.tsx`):**
   * Vertically centered the study flashcard inside `.study-overlay-shell .purin-stage` (`display: flex; flex-direction: column; justify-content: center; gap: 20px;`) and converted `.flip-card` / `.flip-face` (using a `grid-template-areas: "face"` stack) and `.study-quiz-card` to natural content-hugging proportions (`min-height: clamp(250px, 36dvh, 320px); height: auto; padding: clamp(20px, 4vw, 32px);`).
   * Added `.study-prompt-centered` (`text-align: center; font-size: clamp(1.2rem, 2.4vw, 1.65rem); line-height: 1.45; max-width: 46ch; margin-inline: auto;`) for optically centered prompts across `Q&A`, `True or False`, `Fill the blanks`, `Multiple Choice`, and `Image question`.
   * Removed the duplicate bottom-right `E Edit` footer bar from the flashcard front face so only the top-right pencil edit button remains (keeping the desktop `E` shortcut active), and hid `.keycap` badges automatically on touch devices via `@media (hover: none)`.
2. **Mode-Specific Internal Spacing for All 7 Test Types (`src/components/ActiveRecallStage.tsx`, `src/styles/primitives.css`):**
   * **Q&A (Default):** Centered prompt on front; back shows subtly muted question (`0.9rem`, `.qa-back-question`), `1.5px` dashed caramel divider (`margin: 16px 0`, `.qa-back-divider`), and centered answer below (`.qa-back-answer`).
   * **Multiple Choice:** Centered question prompt (`margin-bottom: 20px`) above a `12px`-gap stack of `.mcq-option` pills (`padding: 14px 18px`) with left `A / B / C / D` badges.
   * **Fill the blanks:** Eliminated redundant stacked answer boxes; renders the centered prompt sentence with inline `.pill-cloze` blanks, centered input (`max-width: 420px`) below, and a single consolidated `.fill-feedback-card` after grading (matcha `"Got It — Next"` if right; compact soft apricot `"Your answer: ..."` + `"Correct: ..."` box if wrong).
   * **Match pairs:** Balanced 2-column grid (`grid-template-columns: 1fr 1fr; gap: 12px`) with equal-height `.match-tile` buttons (`min-height: 56px; padding: 12px 14px;`).
   * **True or False:** Centered statement above two equal-width side-by-side tactile buttons (`grid-template-columns: 1fr 1fr; gap: 16px; min-height: 60px`).
   * **Order items:** Visually separated numbered **Your Sequence** slots (`gap: 10px`) on top from the **Tap to Order** chip pool below (`margin-top: 16px; padding-top: 16px; border-top: 1.5px dashed var(--border-caramel)`).
   * **Image question:** Centered attached image frame (`max-height: 220px; width: auto; max-width: 100%; object-fit: contain; border-radius: 12px; margin-bottom: 16px`) above the prompt.
3. **Post-Miss Primary Button Copy (`src/components/ActiveRecallStage.tsx`):**
   * Updated the bottom dock primary button during Pudding Break (missed card) from `"Got it — Next Card"` to **`Try Again Later`**, reserving **`Got It — Next`** strictly for correct answers.
4. **Mobile Bottom-Sheet Mode Selector (`src/styles/primitives.css`, `src/components/DeckDetailView.tsx`, `src/components/ActiveRecallStage.tsx`):**
   * On viewports `< 768px`, open `.mode-switcher-menu` popovers render as a fixed bottom sheet (`position: fixed; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 220; max-height: 72dvh;`) with a dimmed `.mode-switcher-backdrop` (`z-index: 210`), clearing `.purin-mobile-nav` without clipping while preserving standard anchored popovers on desktop (`>= 768px`).

## 3.14. Changes Made in Phase 2.9.4 (Gizmo Quiz Settings Modal & Auto-Filled Multiple Choice Distractors)

1. **Gizmo-Style `Quiz Settings` Modal & `localStorage` Persistence (`src/platform/quizSettings.ts`, `src/components/QuizSettingsModal.tsx`, `src/components/DeckDetailView.tsx`, `src/components/ActiveRecallStage.tsx`, `src/App.tsx`, `src/styles/primitives.css`):**
   * Added [`src/platform/quizSettings.ts`](src/platform/quizSettings.ts) (`QuizSettings`, `QuestionStylePreference`, `CardScope`, `loadQuizSettings()`, `saveQuizSettings()`) persisted under `localStorage` key `purin_quiz_settings_v1` and exported from [`src/platform/index.ts`](src/platform/index.ts).
   * Added unified `2.5px`-stroke `SettingsIcon` (gear) and `SparklesIcon` to [`src/assets/purin/NavIcons.tsx`](src/assets/purin/NavIcons.tsx) and [`src/assets/purin/index.ts`](src/assets/purin/index.ts).
   * Built [`src/components/QuizSettingsModal.tsx`](src/components/QuizSettingsModal.tsx) (bottom sheet on mobile `< 768px`, centered `.card-stationery` modal on desktop `>= 768px`) with two Gizmo-style radio groups:
     * **Preferred question style:** `Mixed` (authored `cardFormat`, or blends `qa`, `mcq`, `fill_blanks`, and `true_false` for general cards), `Multiple choice only`, `Typing preferred` (typed `Q&A` with fuzzy grading via `evaluateTypedQa()` + `Fill the blanks`), and `Flashcards only` (classic 3D flip cards with `Still Learning` / `Got It!`).
     * **Card scope (Spaced repetition):** `All cards (N)`, `Shuffle all cards (N)`, and `Due cards (N)` (`due <= now`), wired into `createSessionState()` in [`src/engine/sessionQueue.ts`](src/engine/sessionQueue.ts) with an empty-due-scope state offering 1-click fallback to `All cards`.
   * Added a tactile **Settings (Gear)** icon button beside **Study Now** in [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx) and in the top bar of [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx), applying changes immediately to active sessions.
2. **Optional & 3-Tier Auto-Filled Multiple Choice Distractors (`src/components/PolymorphicCardForm.tsx`, `src/engine/testModes.ts`, `src/App.tsx`):**
   * Updated the `Multiple Choice` form in [`src/components/PolymorphicCardForm.tsx`](src/components/PolymorphicCardForm.tsx) so all distractor inputs are clearly marked optional with the helper note *"Leave blank to auto-fill distractors from your deck"* and a disabled preview **`AI Distractors (Phase 3)`** badge (`SparklesIcon`).
   * Upgraded `buildMcqChoices()` in [`src/engine/testModes.ts`](src/engine/testModes.ts) with a 3-tier offline fallback guaranteeing 4 distinct choices: (1) saved `concept.plausibleDistractors`, (2) other concepts in the same deck then across all decks in Dexie (`allConcepts` passed from `App.tsx`), and (3) deterministic offline structural distractors (perturbed numbers/dates, polarity/antonym swaps, and fallback study choices).

## 3.15. Changes Made in Phase 2.9.5 (Gizmo Answer Highlighting & Typed Q&A Active Recall)

1. **Answer Highlighting in Q&A & Image Authoring (`src/components/HighlightNoteEditor.tsx`, `src/components/PolymorphicCardForm.tsx`, `src/components/InlineCardEditorModal.tsx`):**
   * Extended [`src/components/HighlightNoteEditor.tsx`](src/components/HighlightNoteEditor.tsx) with Unicode-aware word tokenization (`\p{L}\p{N}`) and an `'answer'` mode integrated into the **Answer** section of [`src/components/PolymorphicCardForm.tsx`](src/components/PolymorphicCardForm.tsx) for `qa` and `image` cards, enabling desktop drag-highlighting, mobile tap-to-toggle, and automatic adjacent-word phrase merging.
   * Stored the clean plain-text answer in `idealAnswer` and serialized highlighted target phrases with `{{c1::...}}` markers into `clozeSentence` (leaving `clozeSentence` empty `""` when no words are highlighted so the full `idealAnswer` is graded).
   * Restored existing `{{c1::...}}` highlights when editing `qa` or `image` cards in [`src/components/InlineCardEditorModal.tsx`](src/components/InlineCardEditorModal.tsx) while preserving any existing `remediationNote` on save.
2. **Target Extraction & Diacritic-Safe Multi-Target Grading (`src/engine/testModes.ts`):**
   * Exported `extractQaTargetPhrases(concept: Concept): string[]` extracting all `{{c1::...}}` highlighted phrases from `concept.clozeSentence` with fallback to `[concept.idealAnswer]`.
   * Upgraded `normalizeForComparison()` to Unicode NFD diacritic/accent stripping (`José` ↔ `Jose`) with Unicode letter/number preservation, and upgraded `evaluateTypedQa()` to grade typed answers against `extractQaTargetPhrases(concept)` with fuzzy typo tolerance and order-independent multi-target matching (comma/`and`-separated or sliding-window sentence match), leaving `buildMcqChoices()` untouched.
3. **Unified Typed Q&A & Flashcards-Only Study Modes (`src/components/ActiveRecallStage.tsx`):**
   * Preserved classic 3D flip cards (`Reveal Answer` → `Still Learning` / `Got It!`) when `QuizSettings.questionStyle === 'flashcards_only'`.
   * Rendered `qa` and `image` cards across **`Q&A (Default)`**, **`Image question`**, **`Mixed`**, and **`Typing preferred`** as **Typed Active Recall**: centered question prompt (plus image frame when attached) above an auto-focused **Type your answer...** input (`Enter` to submit), with **Don't Know** and **Check Answer** buttons in the bottom dock prior to submission.
   * After submission, displays the full `idealAnswer` with highlighted target phrases emphasized as custard `.pill-cloze` badges, a single consolidated match/miss verdict box (without duplicate answer text), and a primary bottom dock CTA set to **Got It — Next** (FSRS rating `3`) on match or **Try Again Later** (FSRS rating `1` + Pudding Break) on miss/skip.

## 3.16. Changes Made in Phase 3 (Any-File Ingestion & Mandatory $0-Cost Free-Tier AI Pipeline)

1. **Offline Client File Parsers, SHA-256 Cache & Semantic Chunker (`src/parsers/`):**
   * Installed `pdfjs-dist` (`^6.5.438`), `mammoth` (`^1.13.0`), and `jszip` (`^3.10.2`), bundling the `pdfjs-dist` worker locally via Vite `?url` import (`import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'`) for 100% offline PWA PDF parsing.
   * [`src/parsers/documentHash.ts`](src/parsers/documentHash.ts): Web Crypto `SHA-256` hashing (`computeSha256Hex()`) with Dexie `db.cachedDocuments` lookup/persistence (`getCachedDocument()`, `saveCachedDocument()`).
   * [`src/parsers/chunker.ts`](src/parsers/chunker.ts): `chunkDocumentSections()` splitting document sections into ~1,500–2,500 token (~6,000–9,500 character) semantic chunks preserving paragraph/slide boundaries and prepending a 2-line context header (`Source: <fileName> | Section: <sectionLabel>`).
   * [`src/parsers/fileParsers.ts`](src/parsers/fileParsers.ts): `parseUploadedFile(file)` supporting PDF (page-by-page), DOCX (`mammoth.extractRawText`), PPTX (`jszip` + browser-native `DOMParser` reading `<a:t>` runs in numeric slide order), TXT/MD/CSV (`file.text()`), and images (`.png`, `.jpg`, `.jpeg`, `.webp`) downscaled via `<canvas>` (max `1600px`, JPEG `0.85`) for multimodal Gemini extraction.
2. **Mandatory $0-Cost Free-Tier AI Pipeline (`src/ai/`):**
   * [`src/ai/modelRouter.ts`](src/ai/modelRouter.ts): Strict `FreeTierModel = 'gemini-3.8-flash' | 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen'` guardrail, BYOK Google AI Studio key stored strictly in `localStorage` (`purin_gemini_api_key_v1`), lightweight key validation (`validateGeminiApiKey()`), and local-date `YYYY-MM-DD` daily free-tier RPD tracking (`purin_gemini_rpd_v1`). Never enables paid tools.
   * [`src/ai/workerPool.ts`](src/ai/workerPool.ts): Bounded concurrent runner (`CONCURRENCY = 3`) with exponential backoff + jitter on HTTP `429` / rate-limit errors, per-section progress callbacks (`queued | processing | done | error`), and single-section retry (`runSingleWithRetry()`).
   * [`src/ai/conceptExtractor.ts`](src/ai/conceptExtractor.ts): `@google/genai` extraction using `'gemini-3.8-flash'` with structured JSON `responseSchema`, `ExtractionLens` tailoring (`exam_prep`, `deep_mechanism`, `syntax_procedures`), strict `zod` `safeParse()` validation + 1 automatic JSON-repair retry, supporting both text chunks (`extractConceptsFromChunk()`) and multimodal image uploads (`extractConceptsFromImage()`).
   * [`src/ai/cardEnricher.ts`](src/ai/cardEnricher.ts): `enrichManualCard()` using `'gemini-3.5-flash-lite'` with Zod validation + auto-repair to generate 3 distinct `plausibleDistractors`, a concise `remediationNote`, and `{{c1::target}}` `clozeSentence`.
3. **AI Settings, Live-Streaming Import Tab, Distractor Auto-Fill & Metadata Preservation (`src/components/`, `src/App.tsx`, `src/db/dexie.ts`):**
   * [`src/components/AiSettingsModal.tsx`](src/components/AiSettingsModal.tsx) & [`src/App.tsx`](src/App.tsx): Added compact **AI Key** pill (`SparklesIcon`) in the top chrome (and inside `FileImportTab`) opening a stationery modal to save/validate/clear the BYOK key and inspect today's free-tier RPD meters.
   * [`src/components/FileImportTab.tsx`](src/components/FileImportTab.tsx) & [`src/components/AddCardsWorkspace.tsx`](src/components/AddCardsWorkspace.tsx): Added 4th **`Import File`** tab with drag-and-drop/file picker, *"Loaded from local SHA-256 cache"* badge, **Extraction Lens** selector pills, live-streaming **Staging Drawer** with per-section progress pills & **Retry** buttons, inline card editing/removal, and bulk save via `addConceptsBulk()` (`buildNewConcept()`) preserving `sourceDocHash`.
   * [`src/components/PolymorphicCardForm.tsx`](src/components/PolymorphicCardForm.tsx): Activated **Auto-Fill Distractors** (`SparklesIcon`) on Multiple Choice cards wired to `enrichManualCard()` (`gemini-3.5-flash-lite`), populating distractors plus `remediationNote` and `clozeSentence`.
   * [`src/db/dexie.ts`](src/db/dexie.ts) & [`src/components/InlineCardEditorModal.tsx`](src/components/InlineCardEditorModal.tsx): Updated `updateConceptContent()` and inline edit saves to preserve existing `remediationNote` and `sourceDocHash` unless explicitly overwritten.

## 3.17. Changes Made in Phase 3.1 (Valid Gemini Free-Tier Model IDs & Phase 3 UX/Mobile Polish)

1. **Valid Google AI Studio Free-Tier Model IDs (`src/ai/modelRouter.ts`, `src/ai/conceptExtractor.ts`, `src/ai/cardEnricher.ts`, `src/components/AiSettingsModal.tsx`, `src/components/FileImportTab.tsx`, `src/components/PolymorphicCardForm.tsx`):**
   * Replaced placeholder model IDs (`gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-4-hydrogen`) with active Google AI Studio free-tier models: `FreeTierModel = 'gemini-2.5-flash' | 'gemini-2.5-flash-lite'`.
   * Routed document/image extraction & future mastery grading to `'gemini-2.5-flash'` (`250 RPD`) and instant card enrichment / distractors / key validation to `'gemini-2.5-flash-lite'` (`1000 RPD`), updating RPD tracking keys, `validateGeminiApiKey()` (with offline detection), and the `AiSettingsModal.tsx` quota meters.
2. **Streamlined AI Settings & File Import UX (`src/components/AiSettingsModal.tsx`, `src/components/FileImportTab.tsx`, `src/styles/primitives.css`):**
   * Removed the redundant **Save Key** button in [`src/components/AiSettingsModal.tsx`](src/components/AiSettingsModal.tsx), leaving **Clear** and a single primary **Validate & Save** button that validates online and still saves gracefully to `localStorage` when temporarily offline.
   * Added an external **"Get a free API key from Google AI Studio ↗"** link (`https://aistudio.google.com/apikey`) directly beneath the API key input.
   * Aligned the [`src/components/FileImportTab.tsx`](src/components/FileImportTab.tsx) header pill label to **AI Key** and added a warm custard `.ai-key-notice-banner` above the dropzone whenever no API key is configured yet.
3. **Mobile Header Compaction & Offline PWA Worker Precaching (`src/App.tsx`, `src/styles/primitives.css`, `vite.config.ts`):**
   * Added `@media (max-width: 479px)` compaction for `.ai-key-pill--header` (icon + `"AI"`) and `.purin-top-chrome` spacing so `Purin Study`, `AI`, `Mute`, and `Theme` never overflow on `360px–390px` viewports.
   * Configured `workbox.globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}']` in [`vite.config.ts`](vite.config.ts) so the bundled `pdfjs-dist` `.mjs` worker is precached for 100% offline PWA PDF parsing.

## 3.18. Changes Made in Phase 3.2 (Gemini 3.5 Model Routing, Zero-RPD Key Validation & Clean Error Formatting)

1. **Gemini 3.5 Free-Tier Routing, Dynamic `404` Fallback & Accurate RPD Accounting (`src/ai/modelRouter.ts`, `src/ai/index.ts`):**
   * Updated `FreeTierModel` to `'gemini-3.5-flash' | 'gemini-3.5-flash-lite'` (`250 RPD` / `1000 RPD`) and added `resolveCandidateModels()` + `executeWithFreeTierModel()` to prioritize project-available Flash / Flash-Lite models cached in `localStorage` (`purin_gemini_available_models_v1`) and automatically fall back to `'gemini-2.5-flash'` / `'gemini-3.5-flash-lite'` / `'gemini-2.5-flash-lite'` if a model variant returns `404 NOT_FOUND`.
   * Rewrote `validateGeminiApiKey()` to query Google's model listing endpoint (`GET https://generativelanguage.googleapis.com/v1beta/models?key=...`), validating keys with **0 RPD usage** and caching the project's available Flash / Flash-Lite model IDs.
   * Updated `getDailyRpdUsage()` to cleanly reset stale `2.5` entries in `purin_gemini_rpd_v1`, and ensured RPD counters increment strictly on successful API responses or HTTP `429` rate-limit responses (never on `400`, `401`, `403`, or `404` configuration errors).
   * Exported `formatGeminiError(err: unknown): string` to parse raw `@google/genai` / REST JSON error payloads into clean, human-readable UI messages.
2. **Updated AI Modules & Clean UI Error Display (`src/ai/conceptExtractor.ts`, `src/ai/cardEnricher.ts`, `src/ai/workerPool.ts`, `src/components/AiSettingsModal.tsx`, `src/components/FileImportTab.tsx`, `src/components/PolymorphicCardForm.tsx`):**
   * Routed document/image extraction in [`src/ai/conceptExtractor.ts`](src/ai/conceptExtractor.ts) through `executeWithFreeTierModel('gemini-3.5-flash', ...)` and manual card enrichment / distractors in [`src/ai/cardEnricher.ts`](src/ai/cardEnricher.ts) through `executeWithFreeTierModel('gemini-3.5-flash-lite', ...)`.
   * Wired `formatGeminiError()` across [`src/ai/workerPool.ts`](src/ai/workerPool.ts), [`src/components/AiSettingsModal.tsx`](src/components/AiSettingsModal.tsx), [`src/components/FileImportTab.tsx`](src/components/FileImportTab.tsx) (including an inline alert banner for failed sections), and [`src/components/PolymorphicCardForm.tsx`](src/components/PolymorphicCardForm.tsx), and updated `AiSettingsModal.tsx` quota meters to `gemini-3.5-flash` and `gemini-3.5-flash-lite`.

## 3.19. Changes Made in Phase 3.3 (Single-Shot First Extraction & Macro-Chunk Deduplication)

1. **Single-Shot First Chunking (`src/parsers/chunker.ts`):**
   * Raised the single-pass threshold (`SINGLE_PASS_MAX_CHARS`) in `chunkDocumentSections()` from `6,000–9,500` characters to **`45,000` characters** (~11,000 tokens / ~15–25 pages) and added `isSinglePass: boolean` to `SemanticChunk`.
   * Combined all sections of documents `<= 45,000` characters into **1 unified chunk** with inline `[Section: <sectionLabel>]` markers so the entire reviewer generates all flashcards in one single API call without cross-page duplicates.
   * Partitioned only documents exceeding `45,000` characters into large macro-chapters (`38,000–42,000` characters each) along section/page/slide boundaries.
2. **Cross-Chapter Deduplication & Flash Candidate Fallback (`src/ai/modelRouter.ts`, `src/ai/conceptExtractor.ts`):**
   * Kept `FreeTierModel = 'gemini-3.5-flash' | 'gemini-3.5-flash-lite'`, `validateGeminiApiKey()`, `executeWithFreeTierModel()`, and `AiSettingsModal.tsx` RPD quota meters intact while adding `'gemini-3.6-flash'` alongside `'gemini-3.5-flash'` and `'gemini-2.5-flash'` in `resolveCandidateModels()` and `classifyAvailableModels()`.
   * Extended `extractConceptsFromChunk()` with an optional `existingTerms?: string[]` parameter that injects already-extracted `coreTerm` titles with a strict no-duplicates directive for macro-chapters, raised `extractionEnvelopeSchema` max cards to `60` for full-document passes, and instructed Gemini to cover all distinct high-yield concepts across single-pass documents without repeating definitions.
3. **Unified Single-Pass Staging UI & Sequential Multi-Chapter Deduplication (`src/components/FileImportTab.tsx`):**
   * When `chunks.length === 1`, replaced multi-partition chunk pills with a cohesive **"Generating flashcards from your reviewer..."** progress indicator inside the Staging Drawer, alongside an inline error banner + **Retry** button on failure.
   * When `chunks.length > 1` (large textbooks `> 45,000` chars), switched extraction to sequential macro-chapter execution passing accumulated `coreTerm` strings into `existingTerms` (including on single-chapter retries) while preserving per-chapter progress pills and **Retry** buttons.

## 3.20. Changes Made in Phase 3.4 (Comprehensive Reviewer Coverage & Per-Card Chapter Provenance)

1. **Exhaustive, Non-Truncated Extraction (`src/ai/conceptExtractor.ts`):**
   * Removed the card-count ceiling on `extractionEnvelopeSchema` (`.min(1)` with no low cap) and raised `maxOutputTokens` to **`32768`** (`EXTRACTION_MAX_OUTPUT_TOKENS`) across chunk extraction, image extraction, and JSON repair requests so dense multi-chapter reviewers never truncate.
   * Updated `exam_prep` and general extraction system instructions to mandate exhaustive coverage of every distinct concept, term, identification item, matching pair, and factual question across the entire provided text (e.g., 60–100+ cards for a 100+ item reviewer) rather than a brief summary.
   * Added explicit prompt directives to deduplicate exact repeats across chapters (merging repeated characters, works, or terms into one richer card) and convert `FALSE` True/False items into accurate positive factual questions rather than discarding them.
2. **Per-Card Chapter / Section Provenance (`src/ai/conceptExtractor.ts`, `src/components/FileImportTab.tsx`):**
   * Added a required `sectionLabel: string` property to `CONCEPT_RESPONSE_SCHEMA`, `ExtractedConceptSchema`, and `ExtractedConceptDraft` in [`src/ai/conceptExtractor.ts`](src/ai/conceptExtractor.ts), instructing Gemini to populate each card's specific chapter, heading, or page (e.g., `"Chapter 5"`, `"Chapter 6 — Return to Europe"`, or `"Page 3"`) read from inline `[Section: ...]` markers.
   * Updated [`src/components/FileImportTab.tsx`](src/components/FileImportTab.tsx) to preserve each card's `sectionLabel` (falling back to `chunkSectionLabel` if empty) on staged card badges so single-pass imports display accurate chapter/page provenance instead of `"Page 1 – Page 9"`.

## 3.21. Changes Made in Phase 3.5 (Chapter-Aware Macro-Batching & 100% Reviewer Item Coverage)

1. **Chapter-Aware Macro-Batching (`src/parsers/chunker.ts`):**
   * Tuned `chunkDocumentSections()` to a **`7,500`-character** target (`MACRO_BATCH_TARGET_CHARS`) with a **`9,000`-character** hard ceiling (`MACRO_BATCH_MAX_CHARS`, `SINGLE_PASS_MAX_CHARS = 9_000`), splitting cleanly at `[Section: ...]` / chapter / page boundaries so a dense 9-page, 4-chapter reviewer partitions into **2 balanced macro-batches** (~40–45 cards per batch) instead of stalling at a single-turn JSON ceiling.
2. **High-Capacity Free-Tier Flash Priority (`src/ai/modelRouter.ts`):**
   * Updated `resolveCandidateModels()` and `classifyAvailableModels()` so Flash extraction prioritizes `'gemini-3.8-flash'` and `'gemini-3.6-flash'` first, followed by `'gemini-3.5-flash'` and `'gemini-2.5-flash'` (plus any other cached full Flash models), reserving `'gemini-3.5-flash-lite'` / `'gemini-2.5-flash-lite'` strictly as last-resort fallback.
3. **1-to-1 Reviewer Exhaustiveness & Cross-Batch Deduplication (`src/ai/conceptExtractor.ts`):**
   * Added an explicit **Reviewer Exhaustiveness Rule** to `exam_prep` instructions requiring 1-to-1 extraction of every non-duplicate numbered item across `IDENTIFICATION`, `TRUE OR FALSE`, `MATCHING TYPE`, and `ENUMERATION` lists—including converting every `FALSE` True/False statement into an accurate positive factual question (or `true_false` card) rather than skipping it.
   * Strengthened `existingTerms` cross-batch deduplication directives so later batches strictly skip any character, person, poem, literary work, term, or event already extracted in earlier batches while covering 100% of remaining unique items.
4. **Unified Progress Bar & Live-Streaming Staging Drawer (`src/components/FileImportTab.tsx`):**
   * Removed per-page/per-chapter progress pills and unified extraction progress behind **one cohesive progress bar** in the Staging Drawer (`"Generating flashcards (Part 1 of 2)..."` for multi-batch, streaming cards live as each batch finishes), while retaining the inline error banner and **Retry** button (`handleRetryFailedTasks()`) if any batch fails.

## 3.22. Changes Made in Phase 3.6 (100% Verbatim Reviewer Importer, Column-Aware PDF Extraction & Fast AI Timeout Failover)

1. **Column-Aware PDF Text Ordering (`src/parsers/fileParsers.ts`):**
   * Upgraded `parsePdfSections()` to inspect each PDF text item's `(x, y)` coordinates (`item.transform[4]`, `item.transform[5]`), widths, and page viewport width.
   * Added `extractOrderedPdfPageLines()` to detect two-column layouts (`x < pageWidth * 0.48` vs `x >= pageWidth * 0.48` with vertical overlap) and emit full-width headers/banners first, followed by the **entire left column top-to-bottom**, then the **entire right column top-to-bottom** so two-column reviewers never interleave questions across columns.
   * Versioned the PDF Dexie cache key (`pdf-col-v2:<sha256>`) so previously cached interleaved PDFs automatically re-parse with column-aware ordering while preserving raw `sha256` on `ParsedDocumentResult` and `Concept.sourceDocHash`.
2. **100% Verbatim Offline Reviewer Parser (`src/parsers/reviewerParser.ts`, `src/parsers/index.ts`):**
   * Built `parseVerbatimReviewer(sections)` to deterministically extract pre-written reviewer items word-for-word with **zero AI calls and zero paraphrasing**:
     * Tracks active chapter/heading titles (`CHAPTER 5`, `CHAPTER 6`, etc.) and subsection types (`IDENTIFICATION`, `TRUE OR FALSE`, `MATCHING TYPE`, `ENUMERATION`, etc.) into `sectionLabel` (e.g. `"Chapter 5 • Identification"`).
     * Extracts numbered Answer + `Question:` blocks (`1. Crisostomo Ibarra` → `Question: ...`) into `cardFormat: 'qa'`, stripping optional matching-type letter prefixes (`1. W. Doña Victoria` → `"Doña Victoria"`) while preserving personal initials (`J. P. Rizal`).
     * Extracts numbered `TRUE` / `FALSE` + `Question:` blocks into native `cardFormat: 'true_false'` cards with `isTrueAnswer: true | false`, exact verbatim `questionPrompt`, and `idealAnswer: 'True' | 'False'`.
     * Supports standard `Q:` / `A:` and `Question:` / `Answer:` blocks and normalizes soft PDF line-wrap breaks into clean single spaces while preserving every word intact.
3. **Two Explicit Import Modes & Live Elapsed Timer (`src/components/FileImportTab.tsx`, `src/styles/primitives.css`):**
   * Added a tactile 2-option **Import Mode** switcher (`.import-mode-grid` / `.import-mode-card`) at the top of [`src/components/FileImportTab.tsx`](src/components/FileImportTab.tsx):
     1. **Exact Reviewer (Verbatim)** — auto-selected when parsed sections match verbatim reviewer blocks, populating the Staging Drawer immediately (`< 1s`, offline, 0 AI quota) with a live matcha count badge (`"N verbatim cards ready"`).
     2. **Generate from Notes / Slides (AI)** — shows the **Extraction Lens** pills (`Exam Prep`, `Deep Mechanism`, `Syntax & Procedures`), connects to Gemini Free Tier, and displays a live elapsed-seconds timer (`"Generating flashcards (Part 1 of 4 • 12s)..."`).
   * Kept Staging Drawer card editing (including `True` / `False` toggles for native `true_false` cards), deletion, and **Save X Cards to Deck** (now persisting `isTrueAnswer`) unified across both modes.
4. **Hardened AI Timeout & Instant Failover (`src/ai/modelRouter.ts`, `src/ai/workerPool.ts`, `src/ai/conceptExtractor.ts`, `src/ai/cardEnricher.ts`, `src/parsers/chunker.ts`, `src/ai/index.ts`):**
   * Wrapped every model call inside `executeWithFreeTierModel()` with an `AbortController` timeout (`PER_ATTEMPT_TIMEOUT_MS = 45_000`) passed via `config.abortSignal` and raced against a timeout rejection (plus forwarding external user `Stop` signals).
   * Enabled immediate failover across `gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite` → `gemini-2.5-flash-lite` (then remaining Flash variants) on `404`, `429`, `503` ("temporarily busy"), or timeout, and tightened `runSingleWithRetry()` in [`src/ai/workerPool.ts`](src/ai/workerPool.ts) so busy endpoints never stall for minutes.
   * Updated [`src/ai/conceptExtractor.ts`](src/ai/conceptExtractor.ts) to pass `thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL }` (stripping `thinkingConfig` automatically if a fallback model rejects it) and `maxOutputTokens: 16384`, added `isTrueAnswer?: boolean` to `ExtractedConceptDraft`, and tuned [`src/parsers/chunker.ts`](src/parsers/chunker.ts) to `MACRO_BATCH_TARGET_CHARS = 4_500` / `MACRO_BATCH_MAX_CHARS = 5_500`.

## 3.23. Changes Made in Phase 4 (Feynman "Teach-Back" Mode, Weekly "Boss Rounds", JSON Deck Export/Import & Optional Firebase Cloud Sync)

1. **Modular Firebase SDK (`package.json`, `vite.config.ts`):**
   * Installed `firebase` (`^13.4.0`), using strictly tree-shakeable modular imports (`firebase/app`, `firebase/auth`, `firebase/firestore`) with zero `firebase/compat/*` usage.
2. **Feynman "Teach-Back" Mode (`src/ai/feynmanGrader.ts`, `src/components/FeynmanTeachBackModal.tsx`, `src/components/DeckDetailView.tsx`, `src/components/ActiveRecallStage.tsx`):**
   * [`src/ai/feynmanGrader.ts`](src/ai/feynmanGrader.ts): Added `gradeFeynmanTeachBack()` routed through `executeWithFreeTierModel('gemini-3.5-flash', ...)` with structured JSON `responseSchema`, `ThinkingLevel.MINIMAL` (with automatic fallback if unsupported), `maxOutputTokens: 4096`, `zod` `safeParse()` validation + 1 auto-repair retry, and `pickRelatedDeckConcepts()` for 2–3 concept clusters. Returns `{ score, nailed, missed, misstated, coachingTip }`.
   * [`src/components/FeynmanTeachBackModal.tsx`](src/components/FeynmanTeachBackModal.tsx): Built Pompompurin stationery modal/sheet launched from `DeckDetailView` (**Teach-Back**) and the session completion screen of `ActiveRecallStage`. Supports cycling/selecting concepts or toggling 2–3 related concept clusters, typing plain-language explanations, viewing structured feedback cards (**What you nailed** in matcha, **What you missed** in custard, **What you misstated** in soft apricot), and 1-click **"Practice Missed Card"** launching a focused practice session on that card.
3. **Weekly "Boss Rounds" (`src/ai/bossRoundGenerator.ts`, `src/components/BossRoundStage.tsx`, `src/components/StudyHub.tsx`, `src/App.tsx`):**
   * [`src/ai/bossRoundGenerator.ts`](src/ai/bossRoundGenerator.ts): Added `selectBossRoundConcepts()` (up to 10 concepts ranked by highest `lapses` then lowest `stability`), `countWeakSpotConcepts()`, `generateBossRound()` (calling `executeWithFreeTierModel('gemini-3.5-flash', ...)` + Zod validation + 1 repair retry when online with an API key), and deterministic offline fallback `buildOfflineBossRoundQuestions()` powered by `buildMcqChoices()` so Boss Rounds work 100% offline or without an API key.
   * [`src/components/BossRoundStage.tsx`](src/components/BossRoundStage.tsx) & [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx): Surfaced a tactile **"Weekly Boss Round"** card on `StudyHub` whenever the library has `>= 4` cards (showing targeted `lapses > 0` weak-spot count), launching a full-screen Boss Round overlay with `PeekingPurinHead`, `PeekingPurinPaws`, `PuddingMeter`, scenario MCQ cards (`1–4` + `Space` shortcuts), immediate explanation feedback, FSRS logging via `persistReviewOutcome()`, and a Boss Round Victory summary.
4. **JSON Backup/Export/Import & Optional Firebase Cloud Sync (`src/db/dexie.ts`, `src/platform/backupSync.ts`, `src/components/BackupSyncModal.tsx`, `src/components/DeckDetailView.tsx`, `src/App.tsx`, `src/assets/purin/NavIcons.tsx`, `src/styles/primitives.css`):**
   * [`src/db/dexie.ts`](src/db/dexie.ts): Added `exportDeckToJson(deckId)`, `exportFullLibraryToJson()`, and `importLibraryFromJson(jsonText)` with Zod schema validation and safe ID remapping (preserving all `Deck` and `Concept` fields including `cardFormat`, `clozeSentence`, `isTrueAnswer`, `orderedItems`, `matchPairs`, `plausibleDistractors`, `remediationNote`, `imageDataUrl`, and full FSRS scheduling state).
   * [`src/platform/backupSync.ts`](src/platform/backupSync.ts) & [`src/components/BackupSyncModal.tsx`](src/components/BackupSyncModal.tsx): Added downloadable `.json` backup helpers (`purin-study-<slug>-YYYY-MM-DD.json`) and optional non-blocking Firebase Auth (`GoogleAuthProvider` + `signInWithPopup`) + Firestore sync (`users/{uid}/decks` & `users/{uid}/concepts`, `updatedAt` last-write-wins merge, omitting `imageDataUrl` payloads `> 500 KB` to stay under Firestore's 1 MB document limit) supporting `import.meta.env.VITE_FIREBASE_*` or pasted config JSON in `localStorage` (`purin_firebase_config_v1`).
   * Added **Export Deck (.json)** inside the **Manage** menu of `DeckDetailView`, a **Backup / Sync** pill in top chrome (`App.tsx`) with silent non-blocking boot sync when signed in, and unified `2.5px`-stroke SVG icons (`DownloadIcon`, `CloudSyncIcon`, `TeachBackIcon`, `CrownIcon`) in [`src/assets/purin/NavIcons.tsx`](src/assets/purin/NavIcons.tsx).

## 3.24. Changes Made in Phase 4.5 (Multi-User Deck Share Codes, Zero-Config Firebase Sign-In & Production PWA Hosting Setup)

1. **Zero-Config Firebase Auth & Standalone-Safe Mobile Sign-In (`src/platform/backupSync.ts`, `src/components/BackupSyncModal.tsx`, `src/App.tsx`):**
   * Prioritized `import.meta.env.VITE_FIREBASE_*` environment variables (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`) as the default zero-setup Firebase configuration in [`src/platform/backupSync.ts`](src/platform/backupSync.ts) (falling back to or allowing explicit overrides via `localStorage` under a collapsed **"Advanced: Custom Firebase Config"** toggle in [`src/components/BackupSyncModal.tsx`](src/components/BackupSyncModal.tsx)).
   * Upgraded `signInWithGoogle()` to use `signInWithPopup` on desktop browsers and automatically fall back to `signInWithRedirect` when running in mobile standalone PWA mode (`(display-mode: standalone)` / iOS `navigator.standalone`), on iOS/Android mobile browsers, or when popups are blocked, paired with deduplicated `completeFirebaseRedirectSignIn()` (`getRedirectResult()`) executed on app boot in [`src/App.tsx`](src/App.tsx).
2. **1-Click Firestore Deck Share Codes & Deep-Link URL Import (`src/platform/backupSync.ts`, `src/db/dexie.ts`, `src/components/ShareDeckModal.tsx`, `src/components/DeckDetailView.tsx`, `src/components/BackupSyncModal.tsx`, `src/App.tsx`, `src/assets/purin/NavIcons.tsx`, `src/styles/primitives.css`):**
   * Added `publishDeckShareCode(deckId)`, `fetchSharedDeckByCode(code)`, `importSharedDeckByCode(code)`, and `normalizeShareCode(input)` in [`src/platform/backupSync.ts`](src/platform/backupSync.ts) writing collision-checked 6-character uppercase alphanumeric codes (excluding ambiguous `0/O` and `1/I`) to Firestore `sharedDecks/{code}` with `{ code, title, subjectTag, colorAccent, ownerUid, createdAt, cardCount, concepts }`, stripping `imageDataUrl` payloads over `400 KB` (and enforcing a total document ceiling safely under Firestore's 1 MB limit), and generating `${window.location.origin}/?deck=${code}` links.
   * Added `cloneSharedDeckToDexie()` in [`src/db/dexie.ts`](src/db/dexie.ts) cloning shared deck snapshots into IndexedDB with fresh IDs and reset FSRS scheduling (`State.New`, `reps: 0`, `lapses: 0`).
   * Added unified `2.5px`-stroke `ShareIcon` and `LinkIcon` to [`src/assets/purin/NavIcons.tsx`](src/assets/purin/NavIcons.tsx) & [`src/assets/purin/index.ts`](src/assets/purin/index.ts), surfaced **Share Deck Code** inside the **Manage** menu of [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx) launching [`src/components/ShareDeckModal.tsx`](src/components/ShareDeckModal.tsx) (large `JetBrains Mono` code display, **Copy Code**, **Copy Share Link**, and fallback **Backup / Sync** sign-in prompt).
   * Added **"Import Shared Deck Code"** + **Clone Deck** at the top of [`src/components/BackupSyncModal.tsx`](src/components/BackupSyncModal.tsx) (usable by both signed-in and signed-out users), and wired `?deck=<CODE>` deep-link detection in [`src/App.tsx`](src/App.tsx) showing a confirmation modal with deck title & card count, 1-tap cloning into Dexie, and URL cleanup via `window.history.replaceState`.
3. **Production Hosting Configs, `.env.example` & Firestore Rules (`.env.example`, `vercel.json`, `public/_redirects`, `firestore.rules`):**
   * Created [`.env.example`](.env.example) documenting the six `VITE_FIREBASE_*` keys with an explicit warning not to add any Gemini API key to public environment variables.
   * Created [`vercel.json`](vercel.json) with SPA fallback rewrite (`/(.*)` → `/index.html`) and `Cache-Control: public, max-age=0, must-revalidate` headers on `/index.html` and `/sw.js`, plus [`public/_redirects`](public/_redirects) (`/* /index.html 200`) for Netlify / Cloudflare Pages compatibility.
   * Created [`firestore.rules`](firestore.rules) securing `users/{uid}/{document=**}` to authenticated owners (`request.auth != null && request.auth.uid == uid`), allowing public read and authenticated create/update on `sharedDecks/{code}`, and denying all other paths by default.

## 3.25. Changes Made in Phase 4.6 (iOS Safari / Standalone PWA Boot Fix, Lazy Parser Loading & Startup Error Boundary)

1. **`Promise.withResolvers` Polyfill & iOS-Compatible Vite Build Target (`src/main.tsx`, `vite.config.ts`):**
   * Added a runtime `Promise.withResolvers` polyfill at the very top of [`src/main.tsx`](src/main.tsx) (before importing `App`) guarded by `typeof Promise.withResolvers !== 'function'` so `pdfjs-dist` v6 runs safely on iOS Safari < 17.4.
   * Set `build.target: 'es2022'` in [`vite.config.ts`](vite.config.ts) to prevent emitting ES2023+/ES2024 syntax unsupported by older iOS WebKit engines.
2. **Lazy-Loaded Document Parsers (`src/components/FileImportTab.tsx`):**
   * Replaced static runtime imports from `../parsers` in [`src/components/FileImportTab.tsx`](src/components/FileImportTab.tsx) with type-only imports (`import type`), a local `SUPPORTED_UPLOAD_ACCEPT` constant, and a cached dynamic `import('../parsers')` loader (`loadParsersModule()`) invoked only when a user selects or drops a file.
   * Verified in `dist/index.html` and `vite build` output that `parsers-*.js` (`15.09 kB`) and `vendor-parsers-*.js` (`750.30 kB`, containing `pdfjs-dist`, `mammoth`, and `jszip`) are completely code-split out of the initial boot bundle and are not module-preloaded on startup.
3. **Hardened iOS Standalone PWA Boot & Static Asset Rewrites (`src/platform/backupSync.ts`, `src/platform/storagePersist.ts`, `src/App.tsx`, `vercel.json`):**
   * Wrapped Firebase initialization (`getApps`, `initializeApp`, `getAuth`, `getFirestore`), `onAuthStateChanged()`, `getRedirectResult()`, `getCurrentCloudUser()`, `shouldUseRedirectSignIn()`, and `localStorage` config reads in [`src/platform/backupSync.ts`](src/platform/backupSync.ts) with defensive `try/catch` blocks and safe feature detection so iOS WebKit storage partitioning or standalone mode quirks never throw uncaught errors on startup.
   * Moved `navigator.storage` feature detection inside `try/catch` in [`src/platform/storagePersist.ts`](src/platform/storagePersist.ts) and hardened boot `useEffect` hooks (`requestPersistentStorage`, `seedSampleDeckIfEmpty`, Firebase boot sync, `URLSearchParams`, and `window.history.replaceState`) in [`src/App.tsx`](src/App.tsx).
   * Verified [`vercel.json`](vercel.json) uses `"rewrites"` (not `"routes"`) and narrowed the SPA fallback pattern to `"/((?!assets/|sw\\.js|workbox-|registerSW\\.js|manifest\\.webmanifest|favicon\\.svg).*)"` so static JS/MJS/SW files always receive JavaScript MIME types and stale chunk paths never silently return `index.html`.
4. **Pompompurin Startup `<ErrorBoundary>` & Pre-Mount Error Capture (`src/main.tsx`):**
   * Added pre-mount `window` `error` / `unhandledrejection` listeners and wrapped `<App />` in a React class `ErrorBoundary` (plus a DOM fallback around `createRoot(...).render(...)`) in [`src/main.tsx`](src/main.tsx) rendering a Day Custard stationery card (`#FFF9E6` / `#FFFDF7`, `2px solid #5C3A21`, hard `#7B4B2A` offset shadow) with the exact error message, **Reload App**, and **Clear Cache & Reload** (`caches.keys()` + `navigator.serviceWorker.getRegistrations()` reset without deleting local IndexedDB decks).

## 3.26. Changes Made in Phase 4.7 (iOS Safari & Standalone PWA Google Sign-In Fix)

1. **Synchronous Popup-First Google Sign-In & Readable Redirect Errors (`src/platform/backupSync.ts`, `src/platform/index.ts`):**
   * Removed mobile/standalone redirect-first branching (`shouldUseRedirectSignIn()`) so `signInWithGoogle()` calls `signInWithPopup(auth, provider)` immediately and synchronously on all platforms (including iOS Safari and mobile standalone PWAs) with `provider.setCustomParameters({ prompt: 'select_account' })` and zero preceding `await` calls.
   * Added clean handling for `auth/popup-closed-by-user` and `auth/cancelled-popup-request` (`{ status: 'cancelled' }`), falling back to `signInWithRedirect(auth, provider)` only when `signInWithPopup` throws `auth/popup-blocked` or `auth/operation-not-supported-in-this-environment`.
   * Wrapped `getRedirectResult(auth)` inside `completeFirebaseRedirectSignIn()` in a `try/catch` that stores any redirect auth failure in a readable status string (`getLastRedirectAuthError()`, `clearLastRedirectAuthError()`, `subscribeRedirectAuthError()`) via `formatFirebaseSyncError()` instead of swallowing it silently.
   * Upgraded `formatFirebaseSyncError()` to inspect both Firebase error `.code` and `.message`, providing explicit guidance for `auth/popup-blocked` (including tapping **"Allow"** if Safari prompts to open a popup) and `auth/unauthorized-domain`.
2. **Synchronous Click Trigger & Clear Status Feedback (`src/components/BackupSyncModal.tsx`):**
   * Refactored the **Sign in with Google** button `onClick` (`handleGoogleSignIn`) to invoke `signInWithGoogle()` synchronously before scheduling React loading state updates (`setAuthBusy(true)`), preserving iOS Safari user-gesture popup activation.
   * Surfaced boot redirect auth errors and `auth/popup-blocked` / `auth/unauthorized-domain` messages directly in the modal's status banner, along with a clear Safari **"Allow"** popup hint.
3. **First-Party Firebase Auth Proxy Rewrite & SW Denylist (`vercel.json`, `vite.config.ts`):**
   * Added `{ "source": "/__/auth/(.*)", "destination": "https://purin-study.firebaseapp.com/__/auth/$1" }` before the SPA catch-all rewrite in [`vercel.json`](vercel.json) (and excluded `__/auth/` from the catch-all negative lookahead) so Firebase auth handler assets are reachable first-party on `purin-study.vercel.app`.
   * Added `navigateFallbackDenylist: [/^\/__\/auth\//]` in [`vite.config.ts`](vite.config.ts) Workbox config so the PWA Service Worker does not intercept `/__/auth/*` navigations with `index.html`.

## 3.27. Changes Made in Phase 5 (Custom Pompompurin App Icons, Capacitor Native Packaging, Taptic Haptics & GitHub Actions Build Workflows)

1. **Custom Pompompurin App Icons & Placeholder Cleanup (`public/`, `scripts/generate-icons.mjs`, `vite.config.ts`, `index.html`, `vercel.json`):**
   * Deleted unused Vite template placeholders `src/assets/hero.png`, `src/assets/react.svg`, and `src/assets/vite.svg`.
   * Replaced [`public/favicon.svg`](public/favicon.svg) with a crisp Pompompurin custard & beret-brown vector icon (`#FFF9E6` canvas, `#F6C445` pudding head & floppy ear silhouette, `#5C3A21` beret & ink outline, `#F4A28C` rosy cheeks).
   * Created zero-dependency Node icon generator [`scripts/generate-icons.mjs`](scripts/generate-icons.mjs) using built-in `node:zlib` + `node:fs` with an anti-aliased 2D SDF renderer to generate real raster PNG icons on disk: [`public/apple-touch-icon.png`](public/apple-touch-icon.png) (`180×180`), [`public/pwa-192x192.png`](public/pwa-192x192.png) (`192×192`), and [`public/pwa-512x512.png`](public/pwa-512x512.png) (`512×512`).
   * Updated [`vite.config.ts`](vite.config.ts) `VitePWA` `includeAssets` and `manifest.icons` to reference `/pwa-192x192.png` (`192x192`, `image/png`, `any maskable`) and `/pwa-512x512.png` (`512x512`, `image/png`, `any maskable`), linked `<link rel="apple-touch-icon" href="/apple-touch-icon.png" />` in [`index.html`](index.html), and excluded the PNG icon paths from the SPA rewrite catch-all in [`vercel.json`](vercel.json).
2. **Capacitor Native Bridge Configuration (`package.json`, `capacitor.config.ts`, `tsconfig.node.json`, `eslint.config.js`):**
   * Installed `@capacitor/core`, `@capacitor/ios`, `@capacitor/android` (`^8.6.3`), `@capacitor/haptics` (`^8.0.2`), and `@capacitor/cli` (`^8.6.3` devDependency).
   * Created [`capacitor.config.ts`](capacitor.config.ts) with `appId: 'com.purin.study'`, `appName: 'Purin Study'`, `webDir: 'dist'`, and `server: { androidScheme: 'https', iosScheme: 'capacitor' }`, included it in [`tsconfig.node.json`](tsconfig.node.json), and ignored generated `android/` and `ios/` directories in [`eslint.config.js`](eslint.config.js).
   * Added convenience scripts `cap:sync`, `cap:android`, and `cap:ios` to [`package.json`](package.json).
3. **Native Taptic Engine Haptics & Capacitor WebView Guards (`src/platform/haptics.ts`, `src/platform/backupSync.ts`, `src/platform/index.ts`, `src/components/BackupSyncModal.tsx`, `src/App.tsx`):**
   * Upgraded `triggerHaptic('light' | 'medium' | 'success' | 'warning')` in [`src/platform/haptics.ts`](src/platform/haptics.ts) to invoke `@capacitor/haptics` (`Haptics.impact` for `Light`/`Medium` and `Haptics.notification` for `Success`/`Warning`) whenever `Capacitor.isNativePlatform()` is true while preserving the silent web/desktop fallback.
   * Exported `isNativeCapacitorApp()` from [`src/platform/backupSync.ts`](src/platform/backupSync.ts) (re-exported via [`src/platform/index.ts`](src/platform/index.ts)), kept web/PWA `signInWithPopup` untouched, skipped redirect checks inside native WebViews, and added a `Capacitor.isNativePlatform()` guard that surfaces a clear, friendly message reminding users they can transfer decks via a 6-character Share Code or `.json` backup whenever native WebView blocks OAuth popups (with matching native guidance in [`src/components/BackupSyncModal.tsx`](src/components/BackupSyncModal.tsx)).
   * Wired `document.documentElement.dataset.platform` (`'native' | 'web'`), native redirect-check skip, and subtle `triggerHaptic` navigation/study feedback in [`src/App.tsx`](src/App.tsx).
4. **GitHub Actions CI Workflows for `.apk` & `.ipa` Artifacts (`.github/workflows/build-android.yml`, `.github/workflows/build-ios.yml`):**
   * Created [`.github/workflows/build-android.yml`](.github/workflows/build-android.yml) (`workflow_dispatch` + pushes to `main` touching `src/**` or `package.json`) setting up Node 22 + Java 21, running `npm ci` + `npm run build`, initializing/syncing Capacitor Android, assembling `app-debug.apk` via `./gradlew assembleDebug`, and uploading the `purin-study-android-apk` artifact.
   * Created [`.github/workflows/build-ios.yml`](.github/workflows/build-ios.yml) (`workflow_dispatch` on `macos-latest`) setting up Node 22 + Xcode, running `npm ci` + `npm run build`, initializing/syncing Capacitor iOS, applying the Pompompurin icon via `sips`, building an unsigned `.xcarchive` (`CODE_SIGNING_ALLOWED=NO`, supporting both Xcodeproj/SPM and CocoaPods workspaces), packaging `Payload/App.app` into `PurinStudy-unsigned.ipa` for AltStore/Sideloadly sideloading, and uploading the `purin-study-ios-ipa` artifact.

## 3.28. Changes Made in Phase 6.0 (Critical QA Bug Fixes, Structural Modal Cleanup & App-Wide Copy Purge)

1. **P0 Fix — Blank Flashcard on Daily Review (`src/App.tsx`, `src/components/StudyHub.tsx`, `src/engine/testModes.ts`, `src/components/ActiveRecallStage.tsx`):**
   * **Root Cause Diagnosed:** [`src/App.tsx`](src/App.tsx) passed `handleLaunchDailyReview` (which accepted an optional `testMode: TestMode = DEFAULT_TEST_MODE`) directly to `StudyHub`'s `onReviewDueCards`, and [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx) wired `onClick={onReviewDueCards}` directly to the **Review Due Cards** button. Clicking the button forwarded React's `SyntheticBaseEvent` object as `testMode`, causing `resolveEffectiveTestMode()` to return the event object (`sessionMode !== 'qa'`), which bypassed every card-body render branch while `getTestModeMeta()` fell back to the `Q&A` badge and the bottom dock fell through to `"Auto-graded · answer above to continue"`.
   * **Structural Fix & Hardening:** Wrapped the callback cleanly in [`src/App.tsx`](src/App.tsx) (`onReviewDueCards={() => handleLaunchDailyReview()}`) and [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx) (`onClick={() => onReviewDueCards()}`), exported `isValidTestMode()` and `sanitizeTestMode()` from [`src/engine/testModes.ts`](src/engine/testModes.ts) (enforced in `App.tsx`, `resolveEffectiveTestMode()`, and `ActiveRecallStage.tsx`), and added a guaranteed `renderedMode` fallback in [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx) that validates mode challenge payloads and falls back safely to typed `qa` (or flip card when `flashcards_only`) so an empty flashcard body is structurally impossible across single-deck study, cross-deck Daily Review, and all 7 card formats.
2. **P1 Fix — Sample Deck Duplication Across Devices & Syncs (`src/db/dexie.ts`, `src/platform/backupSync.ts`, `src/App.tsx`):**
   * Replaced random UUID generation inside `seedSampleDeckIfEmpty()` in [`src/db/dexie.ts`](src/db/dexie.ts) with deterministic static IDs: `SAMPLE_DECK_ID = 'sample-deck-networking-2'` and `'sample-concept-ospf-1'` through `'sample-concept-ospf-6'` (using a fixed baseline `SAMPLE_SEED_BASE_TIME` for `createdAt`/`updatedAt` so reviewed cards from other devices always win last-write-wins sync).
   * Persisted `SAMPLE_DECK_SEEDED_KEY = 'purin_sample_deck_seeded_v1'` in `localStorage` (set whenever decks exist, after seeding, or when `deleteDeckCascade()` deletes the sample deck) so syncing or deleting never re-creates the sample deck.
   * Added idempotent `deduplicateSampleDeckIfNeeded()` in [`src/db/dexie.ts`](src/db/dexie.ts) run on app boot in [`src/App.tsx`](src/App.tsx) and before/after Firestore merges in [`src/platform/backupSync.ts`](src/platform/backupSync.ts), consolidating legacy (`deck_seed_networking2_ospf_vlans`) and static sample decks, grouping by normalized `questionPrompt`, keeping the single highest-progress copy (`reps`, then `updatedAt`, then `stability`), deleting duplicate copies transactionally in Dexie, and batch-deleting stale remote duplicates in Firestore (`commitBatchedDeletes()`).
3. **P1 Fix — Contradictory Stats Empty State (`src/components/StatsView.tsx`):**
   * Updated [`src/components/StatsView.tsx`](src/components/StatsView.tsx) so the Sleeping Purin first-session onboarding card renders strictly when `reviewLogs.length === 0 && !allConcepts.some((c) => c.reps > 0 || c.stability > 0)`.
   * When synced concepts already have progress without local `reviewLogs`, displays the **Deck Mastery Overview** breakdown (with a compact **Start Studying** button) instead of claiming the user has never studied.
4. **P2 Fixes — 3-Part Stationery Modals, Equal-Height Backup Buttons & Mobile Touch/Safe-Area Fixes (`src/styles/primitives.css`, all modal components, `src/components/BossRoundStage.tsx`, `src/components/AddCardsWorkspace.tsx`):**
   * Added `.modal-card` / `.stationery-modal` (`display: flex; flex-direction: column; overflow: hidden; max-height: min(88dvh, 720px); padding: 0;`), fixed `.modal-header`, scrollable inner `.modal-body` (`flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;`), and `.modal-footer` in [`src/styles/primitives.css`](src/styles/primitives.css), and refactored [`BackupSyncModal.tsx`](src/components/BackupSyncModal.tsx), [`AiSettingsModal.tsx`](src/components/AiSettingsModal.tsx), [`QuizSettingsModal.tsx`](src/components/QuizSettingsModal.tsx), [`FeynmanTeachBackModal.tsx`](src/components/FeynmanTeachBackModal.tsx), [`ShareDeckModal.tsx`](src/components/ShareDeckModal.tsx), [`InlineCardEditorModal.tsx`](src/components/InlineCardEditorModal.tsx), and the deep-link modal in [`App.tsx`](src/App.tsx) so scrollbars stay cleanly inside rounded `2px` ink corners.
   * Added `.backup-action-row` in [`src/styles/primitives.css`](src/styles/primitives.css) and shortened labels to **Export (.json)** and **Import (.json)** with `white-space: nowrap` in [`BackupSyncModal.tsx`](src/components/BackupSyncModal.tsx) so paired buttons stay balanced on one row at identical height.
   * Added `.touch-only-hint` and `.desktop-only-hint` using `@media (hover: none), (pointer: coarse)` (also extended `.keycap` hiding to coarse pointers) so [`BossRoundStage.tsx`](src/components/BossRoundStage.tsx) displays `"Tap an answer above"` on touch devices and `"Pick an answer above (keys 1–4)"` on desktop.
   * Added `padding-bottom: calc(32px + env(safe-area-inset-bottom, 0px))` to `.workspace-container` in [`src/styles/primitives.css`](src/styles/primitives.css) so `"Recently Added in This Session"` in [`AddCardsWorkspace.tsx`](src/components/AddCardsWorkspace.tsx) clears the iPhone Home Indicator bar.
5. **App-Wide Copy Purge (`StudyHub.tsx`, `StatsView.tsx`, `BackupSyncModal.tsx`, `AiSettingsModal.tsx`, `FileImportTab.tsx`, `AddCardsWorkspace.tsx`, `BossRoundStage.tsx`, `ShareDeckModal.tsx`, `App.tsx`):**
   * Stripped developer-sounding jargon (`localStorage`, `IndexedDB`, `SHA-256`, `FSRS memory strength`, `IDs remap safely`, `0 AI quota`, `45s timeout failover`, `works online with AI or 100% offline`) and verbose helper paragraphs across all views while keeping labels concise, warm, and scannable.

## 3.29. Changes Made in Phase 6.1 (Pompompurin World, Intro Animation & Tactile Component System)

1. **Cold-Launch Pompompurin Intro Splash (`src/components/PurinIntroSplash.tsx`, `src/platform/audio.ts`, `src/platform/index.ts`, `src/styles/animations.css`, `src/App.tsx`):**
   * Created [`src/components/PurinIntroSplash.tsx`](src/components/PurinIntroSplash.tsx) exporting `PurinIntroSplash` (gated by `sessionStorage` key `purin_intro_shown_v1`, with optional `forceShow` and `onFinish` props). Automatically bypassed under `prefers-reduced-motion: reduce` or once shown in the current session, and instantly skippable via click/tap or `Escape`/`Space`/`Enter`.
   * Choreographed the ~2.2s pure CSS transform/opacity sequence (`0ms–650ms` warm custard canvas + floating caramel pudding cup + spring squash-and-stretch golden face; `650ms–1200ms` dark-brown beret drop + happy ear wiggle + golden sparkles + `triggerHaptic('light')` + autoplay-safe `playIntroChime()` in [`src/platform/audio.ts`](src/platform/audio.ts); `1100ms–1650ms` `Purin Study` display wordmark reveal; `1750ms–2200ms` smooth upward curtain lift/fade setting `purin_intro_shown_v1`).
2. **Living Japanese Stationery Background (`src/components/StationeryBackdrop.tsx`, `src/styles/tokens.css`, `src/styles/animations.css`, `src/styles/primitives.css`, `src/App.tsx`, `src/components/BossRoundStage.tsx`):**
   * Upgraded `.bg-paper-grain` in [`src/styles/tokens.css`](src/styles/tokens.css) with a warm Japanese `24px × 24px` dot-grid (`--dot-grid-color`) and subtle radial corner vignette (`--canvas-vignette`) tuned for crisp contrast in both Day Custard and Night Roasted Caramel.
   * Created [`src/components/StationeryBackdrop.tsx`](src/components/StationeryBackdrop.tsx) rendering 7 ultra-subtle (`--backdrop-motif-opacity`: `0.055` Day / `0.045` Night), slow-drifting `pointer-events: none` SVG Pompompurin motifs (caramel pudding cups, chestnut beret, Muffin hamster silhouette, mini paw print, four-point sparkles) anchored around outer viewport margins at `z-index: 0` (automatically hidden under `prefers-reduced-motion: reduce`), with `.purin-shell > .stationery-backdrop` keeping all app shells cleanly above it (`z-index: 1+`).
3. **Pompompurin Brand Mark & Expressive Mascot Kit (`src/assets/purin/PurinBrandMark.tsx`, `src/assets/purin/PeekingPurin.tsx`, `src/assets/purin/index.ts`, `src/App.tsx`, `src/components/StudyHub.tsx`):**
   * Created [`src/assets/purin/PurinBrandMark.tsx`](src/assets/purin/PurinBrandMark.tsx) (`32×32` circular Pompompurin emblem with `#F6C445` golden face, floppy ears, `#5C3A21` beret + `2px` ink border, rosy `#F4A28C` cheeks), exported from [`src/assets/purin/index.ts`](src/assets/purin/index.ts) and mounted beside `Purin Study` in the header of [`src/App.tsx`](src/App.tsx).
   * Upgraded `PeekingPurinHead` in [`src/assets/purin/PeekingPurin.tsx`](src/assets/purin/PeekingPurin.tsx) to support 7 distinct expressions (`'idle'`, `'focused'`, `'happy'`, `'streak'`, `'pudding-break'`, `'celebrate'`, `'sleepy'`) with tailored eyes, brows, ear/beret poses, and props, plus an optional `interactive?: boolean` prop (enabled on [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx)) triggering springy `.anim-purin-boop` ear-wiggle & bounce, `triggerHaptic('light')`, and `playStreakChime()`.
4. **Warm Palette Harmonization & Night Roasted Caramel Contrast Upgrade (`src/styles/tokens.css`, `src/styles/primitives.css`):**
   * Added unified warm Pompompurin semantic tokens (`--purin-gold`, `--custard-tint`, `--caramel-accent`, `--caramel-soft`, `--caramel-border`, `--matcha-soft`, `--matcha-ink`, `--apricot-soft`, `--apricot-ink`) and eliminated cold slate-blue hexes across `.pill-sky` (plus `.pill-gold`/`.pill-custard`), `.ai-key-pill`, `.ai-enrich-btn`, `.ai-preview-badge`, and `.section-progress-pill`.
   * Fixed Night Roasted Caramel (`[data-theme="dark"]`) contrast by brightening `--ink-muted` to `#BFA893` (with `opacity: 1` on `::placeholder` rules) and styling dark-mode disabled buttons (`button:disabled`, `.btn-pudding:disabled`, `.btn-stationery:disabled`, `.btn-rating:disabled`, `.btn-icon:disabled`) with warm muted cocoa (`#3A291F` fill, `#8C7260` ink, `#543D2E` border).
5. **Tactile Button Physics, Segmented Tab Pills & Upgraded Mobile Bottom Sheets (`src/styles/primitives.css`, `src/styles/animations.css`, `src/components/AddCardsWorkspace.tsx`, `src/components/DeckDetailView.tsx`, `src/components/ActiveRecallStage.tsx`, `src/components/PolymorphicCardForm.tsx`, `src/components/QuizSettingsModal.tsx`, `src/components/AiSettingsModal.tsx`, `src/components/BackupSyncModal.tsx`, `src/components/FeynmanTeachBackModal.tsx`, `src/components/ShareDeckModal.tsx`):**
   * Refined `.btn-pudding`, `.btn-stationery`, and `.btn-icon` with `120ms cubic-bezier(0.22, 1, 0.36, 1)` press physics (`translateY(2px)` + `var(--shadow-hard-pressed)` on `:active`, `-1px` lift + warm custard hover on `@media (hover: hover)`).
   * Upgraded segmented tab bars (`.folder-tabs`, `.purin-desktop-nav`, `.studio-tabs`) with `2px solid var(--border-ink-color)` + `0 3px 0` offset shadow on active tabs.
   * Upgraded `< 768px` mobile bottom sheets (`.mode-switcher-menu` and `.stationery-modal--sheet` / `.quiz-settings-backdrop .stationery-modal`) with centered `36px × 4px` drag-handle pills (`var(--border-caramel)`), `.anim-sheet-up` / `purin-sheet-up` slide-up entrance, `22px 22px 0 0` top corners, mobile `.mode-switcher-sheet-title` headers, and `var(--custard-tint)` + `1.5px solid var(--border-ink-color)` active-row highlights.

## 3.30. Changes Made in Phase 6.2 (Header Consolidation, Above-the-Fold Home Hub & Deck Detail Redesign)

1. **Consolidated 3-Zone Top Chrome & Unified `SettingsDrawerModal` (`src/App.tsx`, `src/components/SettingsDrawerModal.tsx`, `src/styles/primitives.css`):**
   * Replaced the 4 fragmented utility pills (`Backup / Sync`, `AI Key`, `Mute`, `Theme`) in [`src/App.tsx`](src/App.tsx) with a balanced 3-zone header (`.purin-top-chrome--main`, constrained to `max-width: 1080px` / `width: min(1080px, 94vw)` on desktop with a 3-column CSS grid `1fr auto 1fr` on `>= 768px`):
     * **Left (`.purin-header-left`):** Clickable `PurinBrandMark` + `Purin Study` brand button (`.purin-brand-btn`) returning directly to the `Decks` home view.
     * **Center (`.purin-header-center`):** Centered `Decks` | `Stats` segmented switcher on desktop (`>= 768px`).
     * **Right (`.purin-header-right`):** Single tactile **Settings / Account** trigger button (`.settings-trigger-btn` with `SettingsIcon` and subtle matcha `.settings-status-dot` when signed into Firebase or configured with an AI key) opening `SettingsDrawerModal`.
   * Created [`src/components/SettingsDrawerModal.tsx`](src/components/SettingsDrawerModal.tsx) using the 3-part `.card-stationery.stationery-modal.stationery-modal--sheet` pattern (`modal-header`, scrollable `modal-body`, mobile drag handle) with:
     * **Quick Preferences Row (`.settings-quick-prefs`):** 1-tap **Day Custard / Night Caramel** theme tile and **Sound Effects** mute tile.
     * **3 Segmented Drawer Tabs (`.settings-drawer-tabs` — `Share & Backup` | `Cloud Sync` | `AI Key`):** Preserves 100% of existing 6-character Share Code cloning, equal-height `.backup-action-row` JSON Export/Import, synchronous click-tick Google Sign-In / Sign-Out / Sync Now / collapsed **Advanced: Custom Firebase Config**, BYOK Google AI Studio key input (`Show`/`Hide`, `Clear`, `Validate & Save`, Google AI Studio link), and `gemini-3.5-flash` / `gemini-3.5-flash-lite` daily RPD meters. Wired `onOpenAiSettings` (`'ai'`) and `onOpenBackupSync` (`'cloud'`) across `App.tsx` directly into `SettingsDrawerModal` while retaining `AiSettingsModal.tsx` and `BackupSyncModal.tsx` for nested importers.
2. **Above-the-Fold Home Hub & `NewDeckModal` (`src/components/StudyHub.tsx`, `src/components/NewDeckModal.tsx`, `src/styles/primitives.css`):**
   * Constrained `.purin-stage--wide` and `.purin-top-chrome` on desktop from `1360px` to cohesive **`max-width: 1080px`** (`width: min(1080px, 94vw)`) with responsive `.deck-folder-grid` (`2` columns on `>= 720px`, `repeat(auto-fill, minmax(300px, 1fr))` on `>= 1024px`).
   * Replaced the tall daily hero + inline new-deck form in [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx) with a compact `.daily-companion-strip` featuring interactive `PeekingPurinHead` + `PeekingPurinPaws`, compact **Streak** / **Due** / **Today** badges, concise `PuddingMeter` progress track, and a single crisp **`Review Due (N)`** button (`.daily-review-cta`) when `totalDue > 0`.
   * Surfaced the **`Your Decks`** header row (`.hub-section-header`) with a compact **`+ New Deck`** button directly below the daily strip so deck folder cards appear immediately above the fold on both `1440×900` desktop and `390×844` iPhone 13.
   * Created [`src/components/NewDeckModal.tsx`](src/components/NewDeckModal.tsx) (3-part `.stationery-modal.stationery-modal--sheet` with `Deck Title`, optional `Subject Tag`, 6 warm Pompompurin folder tab accent swatches `.accent-swatch-row` / `.accent-swatch-btn`, live folder tab preview, and **Create Deck** action).
   * Upgraded `.deck-folder-tab` and `.deck-folder-card` to tactile `2px solid var(--border-ink-color)` + `var(--shadow-hard-sm)` hero hierarchy with `120ms` hover/press physics, clean `Due` & `Cards` pills, and `BeretStamp` mastered badges.
   * Demoted **Weekly Boss Round** *below* the deck grid as a subordinate `.surface-panel.boss-round-secondary` card with `.boss-round-crown-badge` and compact **`Start Boss Round`** button.
3. **Deck Detail Redesign & Live Card Search (`src/components/DeckDetailView.tsx`, `src/assets/purin/NavIcons.tsx`, `src/assets/purin/index.ts`, `src/styles/primitives.css`):**
   * Replaced the stretched `Study Now` plank in [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx) with a proportional `44px`-tall `.deck-action-toolbar`: primary **`Study Now (N)`** (`.deck-study-cta`, `min-width: 180px; max-width: 260px` on desktop, full-width on narrow mobile), compact **`Mode: Q&A ▾`** dropdown (`.deck-mode-wrap`), **`Settings`** gear icon button (`.deck-toolbar-gear`), **`Teach-Back`**, and **`+ Add Cards`** (`.deck-toolbar-btn`).
   * Added unified `2.5px`-stroke `SearchIcon` in [`src/assets/purin/NavIcons.tsx`](src/assets/purin/NavIcons.tsx) (exported via [`src/assets/purin/index.ts`](src/assets/purin/index.ts)) and wired a warm stationery **Search cards...** input (`.card-search-wrap` / `.card-search-input`) beside `Cards (N)` whenever `concepts.length >= 6`, filtering instantaneously across `questionPrompt`, `idealAnswer`, `coreTerm`, and `tags` with live result counts and 1-tap clear.
   * Added subtle `.card-format-badge` (`Q&A`, `True/False`, `MCQ`, `Cloze`, `Match`, `Order`, `Image`) + micro tag pills and clean 2-line answer clamping (`.card-list-answer-clamp`) on every `.card-list-row`.

## 3.31. Changes Made in Phase 6.3 (Expressive Study Stage, Single-Viewport Boss Round, Stats & Add Cards Polish)

1. **Expressive Active Recall Stage & Live Mascot State Machine (`src/components/ActiveRecallStage.tsx`, `src/assets/purin/PeekingPurin.tsx`, `src/styles/primitives.css`, `src/styles/animations.css`):**
   * Extended `PeekingPurinHead` in [`src/assets/purin/PeekingPurin.tsx`](src/assets/purin/PeekingPurin.tsx) with an optional `reactionKey?: number` prop and wired distinct pure-CSS expression motion classes in [`src/styles/animations.css`](src/styles/animations.css): `.anim-purin-cheer` (joyful hop + ear-wiggle on `'happy'` / `'streak'`), `.anim-purin-comfort` (gentle head-tilt on `'pudding-break'`), and `.anim-purin-celebrate` (victory jump on `'celebrate'`), all cleanly disabled under `@media (prefers-reduced-motion: reduce)`.
   * Wired live session reactions in [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx): `'focused'` while awaiting input, `'happy'` (or `'streak'` when session streak `>= 2`, with a `950ms` joyful pulse so fast flip/auto-advance cards still animate Purin) on correct recall / `"Got It!"` / Match Pairs hits, `'pudding-break'` on missed cards / `"Don't Know"` / `"Still Learning"` / wrong match / open Pudding Break drawer, and `'celebrate'` on Session Complete.
   * Refined the `720px` study overlay vertical rhythm (`.study-overlay-shell` top safe-area clearance, top-pinned `.study-progress-cluster` with `.study-toolbar-row` + `PuddingMeter`, and optically centered `.study-card-center`), upgraded `.input-stationery:focus` with a crisp `--accent-purin` custard glow ring, harmonized `.fill-feedback-card` / `.recall-feedback-banner` / `.pudding-break-drawer` onto warm Pompompurin semantic tokens (`--matcha-soft`, `--apricot-soft`, `--custard-tint`), and eliminated duplicate answer text across Typed Q&A, Fill the Blanks, and auto-graded MCQ/True-False Pudding Break banners.
2. **Single-Viewport Weekly Boss Round (`src/components/BossRoundStage.tsx`, `src/styles/primitives.css`):**
   * Refactored [`src/components/BossRoundStage.tsx`](src/components/BossRoundStage.tsx) into a compact `100dvh` single-viewport layout (`.boss-round-shell`, `.purin-top-chrome--boss`, `.btn-icon--compact`, `.boss-progress-strip`, `.boss-card-center`, `.boss-card-wrapper`, `.boss-quiz-card`, `.boss-prompt`, `10px`-gap `.boss-mcq-list` with `11px 14px` `.boss-mcq-option` pills, compact `.boss-feedback-inline` explanation banner, and `.purin-bottom-dock--boss`) with `padding-top: max(12px, env(safe-area-inset-top, 12px))` and scrollable `.boss-missed-list` on Victory so both desktop (`1440×900`) and iPhone 13 (`390×844`) fit cleanly without vertical page scrolling.
   * Connected `PeekingPurinHead` (`reactionKey={mascotReactionKey}`) directly to Boss Round picks: `'focused'` while choosing, `'happy'` / `'streak'` (`streak >= 2`) on correct pick, `'pudding-break'` on wrong pick, and `'celebrate'` on Victory.
3. **Dense, Proportionate Stats Dashboard (`src/components/StatsView.tsx`, `src/App.tsx`, `src/styles/primitives.css`):**
   * Redesigned the 4 KPI cards (`Reviewed Today`, `Daily Streak`, `Clean Recall`, `Mastered (21d+)`) inside `max-width: 1080px` as tight left-aligned clusters (`.stat-kpi-card` pairing a warm `38px` tinted `.stat-kpi-badge` directly beside `.stat-kpi-value` + `.stat-kpi-label`), eliminating hollow horizontal voids.
   * Polished **Card Mastery Breakdown** (`New & Learning`, `Familiar`, `Mastered`) and **Deck Mastery Overview** progress bars with distinct warm Pompompurin semantic fills (`--purin-gold`, `--caramel-accent`, `--matcha-ink`), matching `.stats-tier-dot` indicators, and 1-tap interactive deck navigation (`onOpenDeck` wired in [`src/App.tsx`](src/App.tsx)).
4. **Refined Add Cards & File Import Workspace (`src/components/AddCardsWorkspace.tsx`, `src/components/FileImportTab.tsx`, `src/components/PolymorphicCardForm.tsx`, `src/styles/primitives.css`):**
   * Mounted `<StationeryBackdrop />` inside `.workspace-overlay`, aligned `.workspace-container` to `max-width: 1080px` with a proportional `>= 960px` 2-column split (`1.45fr` editor/importer + `1fr` sticky `.workspace-recent-panel` with thin caramel scrollbar) and mobile `env(safe-area-inset-bottom)` clearance.
   * Polished [`src/components/FileImportTab.tsx`](src/components/FileImportTab.tsx) with equal-height `.import-mode-card` buttons featuring `.import-mode-icon` badges and `var(--custard-tint)` active highlights, a warm `.dropzone-icon-badge` stationery upload dropzone, and refined `.staging-card` rows; tightened distractor helper copy in [`src/components/PolymorphicCardForm.tsx`](src/components/PolymorphicCardForm.tsx) and unified `120ms` (`var(--dur-press) var(--ease-press)`) tactile press physics across workspace tabs, `Save Card (Ctrl+↵)`, mode pills, and interactive quiz buttons.

## 3.32. Changes Made in Phase 6.5 (Desktop Full-Screen Sidebar Workspace, 3-Tier Button Hierarchy & UX Law Overhaul)

1. **Full-Screen Desktop Sidebar Workspace (`src/App.tsx`, `src/styles/primitives.css`):**
   * Upgraded `@media (min-width: 1024px)` layout from a centered `1080px` single-column shell to a full-viewport 2-column grid (`.purin-shell--workspace`, `grid-template-columns: 256px minmax(0, 1fr); min-height: 100dvh;`) with `overflow-x: clip` preserving sticky positioning.
   * Built persistent left `.purin-sidebar` (`256px`, sticky `100dvh`, warm vanilla cardstock surface with `1.5px solid var(--border-caramel)` right border): clickable `PurinBrandMark` + `Purin Study` brand header, Primary Nav (`Home`, `Daily Review` with live `.sidebar-due-pill`, `Boss Round` when library has `>= 4` cards, `Stats`), scrollable **Decks** list with ghost `+` trigger (lifted `NewDeckModal` into `App.tsx`), warm color dots, truncated titles, active highlights, and subtle due pills, plus a pinned `.sidebar-footer` utility rail (Theme toggle, Sound mute toggle, and Settings & Account with matcha `.sidebar-settings-dot`).
   * Made `.purin-main-canvas` full-bleed fluid (`padding: 28px clamp(24px, 3vw, 44px) 44px`, deck grid `repeat(auto-fill, minmax(280px, 1fr))`) while preserving the `< 1024px` compact top bar and `< 768px` fixed bottom nav for iPhone 13.
2. **Strict 3-Tier Button Hierarchy (`src/styles/primitives.css` & all components):**
   * Enforced **Tier 1** (`.btn-pudding`, Custard Gold + `2px` ink outline + `0 4px 0` hard offset shadow, max 1 per screen/modal), **Tier 2** (`.btn-stationery` & `.mode-switcher-pill`, vanilla surface + `1.5px solid var(--border-caramel)` + no hard offset shadow, warm custard hover), and **Tier 3** (`.btn-ghost` & `.btn-icon--ghost`, borderless/shadowless utility buttons with `var(--custard-tint)` hover pill) across [`NewDeckModal.tsx`](src/components/NewDeckModal.tsx), [`StudyHub.tsx`](src/components/StudyHub.tsx), [`DeckDetailView.tsx`](src/components/DeckDetailView.tsx), [`AddCardsWorkspace.tsx`](src/components/AddCardsWorkspace.tsx), [`FileImportTab.tsx`](src/components/FileImportTab.tsx), [`SettingsDrawerModal.tsx`](src/components/SettingsDrawerModal.tsx), [`ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx), [`BossRoundStage.tsx`](src/components/BossRoundStage.tsx), [`QuizSettingsModal.tsx`](src/components/QuizSettingsModal.tsx), [`InlineCardEditorModal.tsx`](src/components/InlineCardEditorModal.tsx), [`ShareDeckModal.tsx`](src/components/ShareDeckModal.tsx), [`FeynmanTeachBackModal.tsx`](src/components/FeynmanTeachBackModal.tsx), [`AiSettingsModal.tsx`](src/components/AiSettingsModal.tsx), and [`PolymorphicCardForm.tsx`](src/components/PolymorphicCardForm.tsx).
3. **Zero-State Progress Bar Fix, Copy Purge & Gizmo-Style Empty-Deck Instant Actions (`src/assets/purin/PuddingMeter.tsx`, `src/assets/purin/index.ts`, `src/components/StudyHub.tsx`, `src/components/DeckDetailView.tsx`, `src/components/AddCardsWorkspace.tsx`, `src/components/SettingsDrawerModal.tsx`, `src/components/BossRoundStage.tsx`):**
   * Exported `PuddingMeterTrack` from [`src/assets/purin/PuddingMeter.tsx`](src/assets/purin/PuddingMeter.tsx) and added `.pudding-fill[data-empty="true"]` / `.pudding-meter-fill[data-empty="true"]` (`width: 0; opacity: 0; border-right: none;`) so 0% bars render genuinely empty across Home, Active Recall, and Boss Round.
   * Removed the bottom desktop `Weekly Boss Round` card from [`StudyHub.tsx`](src/components/StudyHub.tsx) (keeping a slim 1-line subtitle-free `.boss-round-mobile-strip` below `1024px`) and removed redundant `Empty` / `Empty deck` badges next to `0 cards`.
   * Upgraded empty decks in [`DeckDetailView.tsx`](src/components/DeckDetailView.tsx) with `.deck-empty-quickstart` offering two instant actions right inside the deck: an inline **Quick Card** Question/Answer form (`addConcept` in 1 click) and a **Drop a Reviewer / Notes File** trigger opening `AddCardsWorkspace` directly on `'import'` (`initialTab?: AddCardTab`); anchored `+ Add Cards` to the far right (`.deck-add-cards-btn`, `margin-left: auto` on `>= 768px`) on populated decks.
   * Streamlined [`AddCardsWorkspace.tsx`](src/components/AddCardsWorkspace.tsx) header to one clean line (`Add Cards · <DeckName>`) and hid the `Recently Added` column via `.workspace-grid--single` until at least 1 card is added in the session.
   * Unified both Quick Preferences tiles (**Theme** and **Sound Effects**) in [`SettingsDrawerModal.tsx`](src/components/SettingsDrawerModal.tsx) with matching stationery borders and explicit right-side `.settings-pref-pill` indicators (`Day`/`Night`, `On`/`Off`), demoted `Export (.json)` to Tier 2 so `Clone Deck` is the sole Tier 1 action on Tab 1, and stripped filler subtitles across all 3 tabs.
4. **Single-Bar Distraction-Free Study Stage (`src/components/ActiveRecallStage.tsx`, `src/App.tsx`, `src/styles/primitives.css`):**
   * Collapsed the 3 stacked header rows above the flashcard into one unified centered `.study-unified-topbar` (`max-width: 760px`): ghost `X` close button left, slim `PuddingMeterTrack` + compact `0/N` counter center, and compact `Mode ▾` pill + ghost `Settings`, audio, and theme toggles right.
   * Wrapped the active card and bottom action dock in `.study-focus-column` (`justify-content: center; gap: 20px;` on `>= 768px`) to eliminate awkward desktop vertical voids while preserving mobile thumb-zone spacing.
5. **Balanced Dense Stats View (`src/components/StatsView.tsx`, `src/styles/primitives.css`):**
   * Bumped `.stat-kpi-value` to `1.85rem` (`font-weight: 900`), mounted interactive `PeekingPurinHead` + `PeekingPurinPaws` peeking over **Card Mastery Breakdown**, and placed **Card Mastery Breakdown** alongside **Deck Mastery Overview** in a balanced 2-column `.stats-panels-grid` on wide desktop (`>= 1100px`).

## 3.33. Changes Made in Phase 6.6 (Add Cards Workspace Redesign, Boss Round Removal, Scoped Daily Review & Subject/Tag Filtering)

1. **In-Canvas Add Cards Workspace, Integrated Card Footer & Live Deck Cards Column (`src/App.tsx`, `src/components/AddCardsWorkspace.tsx`, `src/components/PolymorphicCardForm.tsx`, `src/components/DeckDetailView.tsx`, `src/styles/primitives.css`):**
   * Lifted `AddCardsWorkspace` mounting into [`src/App.tsx`](src/App.tsx) directly inside `.purin-main-canvas` on desktop (`>= 1024px`) so the `256px` `.purin-sidebar` never clips `← Back to Deck` or `Quick Card` and users can switch decks from the sidebar at any time; preserved full-screen fixed sheet behavior on `< 1024px` mobile/tablet via `.purin-main-canvas--sheet-open` + `.workspace-shell` with `env(safe-area-inset-bottom)` clearance.
   * Aligned the workspace header (Tier 3 `.btn-ghost.workspace-back-btn` + `Add Cards · <DeckName>`), the 4 mode tabs (`Quick Card | Highlight Notes | Bulk Paste | Import File`), and `.workspace-grid` onto one crisp left axis.
   * Moved Tier 1 **`+ Save Card (Ctrl+↵)`** (and optional ghost `Cancel` in `InlineCardEditorModal`) inside `.unified-card-footer` in [`src/components/PolymorphicCardForm.tsx`](src/components/PolymorphicCardForm.tsx) (`.unified-card-footer-left`: format dropdown + Tier 3 ghost `TrashIcon` Clear button; `.unified-card-footer-right`: optional Cancel + Tier 1 `.unified-card-save-btn`), eliminating the floating button outside `.unified-card-box`.
   * Replaced the temporary `Recently Added` feed in [`src/components/AddCardsWorkspace.tsx`](src/components/AddCardsWorkspace.tsx) with a balanced 2-column split on desktop (`>= 1100px`: `minmax(0, 1.35fr) minmax(300px, 0.95fr); gap: 24px;`) whose sticky right column (`.workspace-deck-cards-panel`) always displays the live existing cards of the active deck (`Cards in <DeckName> (N)`), pinning newly created session cards at the very top with warm custard highlight (`.workspace-deck-card-row--new`) and a **`New`** micro-badge (`.card-new-badge`), compact search when `>= 6` cards, and Tier 3 ghost Edit (`InlineCardEditorModal`) & Delete buttons on every row.
2. **Complete Weekly Boss Round Removal (`src/components/BossRoundStage.tsx`, `src/ai/bossRoundGenerator.ts`, `src/ai/index.ts`, `src/App.tsx`, `src/components/StudyHub.tsx`, `src/assets/purin/NavIcons.tsx`, `src/assets/purin/index.ts`, `src/styles/primitives.css`):**
   * Deleted `src/components/BossRoundStage.tsx` and `src/ai/bossRoundGenerator.ts`, removed all Boss Round exports, imports, state, sidebar nav item, mobile `StudyHub` strip, unused `CrownIcon`, and unused `.boss-round-*` / `.boss-*` CSS rules.
   * Sidebar Primary Nav now contains 3 crisp items: **`Home`**, **`Daily Review`** (with live due count pill), and **`Stats`**.
3. **Scoped Daily Review Picker (`src/components/DailyReviewModal.tsx`, `src/App.tsx`, `src/styles/primitives.css`):**
   * Created [`src/components/DailyReviewModal.tsx`](src/components/DailyReviewModal.tsx) using the 3-part `.card-stationery.stationery-modal.stationery-modal--sheet` pattern (`max-width: 520px`), opened by Sidebar **`Daily Review`** or Home **`Review Due (N)`** whenever `>= 2` decks have due cards (launching directly in 1 click when only 1 deck has due cards).
   * Renders quick **Subject** toggle pills (`LWR (103 due)`, `Networking (6 due)`), individual **Deck** checkbox rows (`.daily-scope-deck-row`) with color accent dot, title, and live due count, Tier 3 ghost `Select All` / `Clear` actions, and a single Tier 1 **`Start Review (N)`** button that snapshots due concept IDs for the chosen decks and launches `ActiveRecallStage` with contextual session titles (`"Daily Review · <Subject>"` for 1 subject, `"Daily Review"` for multiple).
4. **Home Subject Filtering & Deck Detail Tag-Scoped Studying (`src/components/StudyHub.tsx`, `src/components/DeckDetailView.tsx`, `src/App.tsx`, `src/styles/primitives.css`):**
   * Added warm Home subject filter pills (`.filter-pill-row` / `.filter-pill`: `All`, `<Subject>`) in [`src/components/StudyHub.tsx`](src/components/StudyHub.tsx) strictly when `>= 2` distinct non-empty `Deck.subjectTag` values exist, instantaneously filtering `Your Decks` and scoping Home's **`Review Due (N)`** CTA strictly to the selected subject.
   * Added horizontally scrollable Deck Detail tag filter pills (`All (N)`, `<Tag> (M)`) in [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx) strictly when `>= 2` distinct non-empty tags exist across `concepts.flatMap((c) => c.tags)`, combining cleanly with live `Search cards...`, updating the Tier 1 CTA label to **`Study <Tag> (M)`** (ellipsis-clamped via `.deck-study-cta-label`), and passing strictly matching concepts into `ActiveRecallStage` with title `<DeckTitle> · <Tag>`.

## 3.34. Changes Made in Phase 6.7 (Study Mode Pool Isolation, PDF Truncation Fix, Tag Taxonomy Cleanup & Filter Bar Polish)

1. **P0 Fix — Boolean Distractor Pool Isolation Across All Study Modes (`src/engine/testModes.ts`, `src/components/ActiveRecallStage.tsx`):**
   * Exported `isBooleanConcept(concept)` (returning `true` when `concept.cardFormat === 'true_false'` OR `concept.idealAnswer.trim().toLowerCase()` is `'true'` or `'false'`) and `isBooleanAnswerText(value)` in [`src/engine/testModes.ts`](src/engine/testModes.ts).
   * Refactored `TrueFalseChallenge` (`{ proposedAnswer: string | null, expectedIsTrue: boolean, actualAnswer: string, isNativeStatement: boolean }`) and `buildTrueFalseChallenge(concept, deckConcepts, seedKey, allConcepts?)`:
     * Native boolean concepts return `isNativeStatement: true`, `proposedAnswer: null`, and `expectedIsTrue` derived from `concept.isTrueAnswer ?? (idealAnswer === 'true')`; [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx) never renders the `"Proposed Answer"` box when `isNativeStatement` is `true`.
     * Non-boolean Q&A/Identification cards strictly filter swapped false-pairing candidates with `!isBooleanConcept(other)` and `!isBooleanAnswerText(ans)` across same-deck siblings → cross-deck `allConcepts` → saved distractors → deterministic non-boolean fallback so `"True"`/`"False"` can never appear in `"Proposed Answer"`.
     * Updated the `true_false` Pudding Break miss drawer in [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx) to always render `Answer: {trueFalseChallenge.actualAnswer}` (`Answer: Father Damaso` for Q&A cards; `Answer: True` / `Answer: False` + `remediationNote` when present for native True/False cards).
   * Hardened `buildMcqChoices()` so non-boolean cards strictly exclude `isBooleanConcept(other)` and boolean literals across all distractor tiers, while native boolean cards render cleanly as a 2-option `True` / `False` choice; updated `resolveEffectiveTestMode()` so boolean cards in `mixed` mode always route cleanly to `'true_false'`.
   * Exported `filterMatchPairsEligibleConcepts()` and wired it into both `buildMatchPairsBoard()` and [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx) (`effectiveConcepts`, initial session, mode switcher, and scope updates) so mixed decks exclude boolean cards before batching while falling back safely on exclusively-boolean decks.
2. **P0 Fix — Mid-Sentence PDF Question Truncation & Two-Column Line Joining (`src/parsers/fileParsers.ts`, `src/parsers/reviewerParser.ts`):**
   * Rewrote `extractOrderedPdfPageLines()` in [`src/parsers/fileParsers.ts`](src/parsers/fileParsers.ts) to group text items on the same horizontal baseline (with running mean Y matching), trim leading/trailing whitespace bounds (`estimateItemBounds()`), tighten `segmentRowIntoRuns()` horizontal word-merging thresholds (`maxWordMergeGap` capped around normal inter-word spaces so `16px–28px` gutters never merge cross-column), dynamically detect narrow central column gutters (`detectTwoColumnGutter()` with `4px` fine scan and staggered-row band support), emit genuine full-width headers/banners intact, and emit the entire left column top-to-bottom before the right column.
   * Bumped `PDF_CACHE_VERSION_PREFIX` from `pdf-col-v2:` to **`pdf-col-v4:`** so re-importing existing reviewer PDFs automatically re-parses with the fixed extractor while keeping raw `sha256` on `ParsedDocumentResult` and `Concept.sourceDocHash`.
   * Hardened [`src/parsers/reviewerParser.ts`](src/parsers/reviewerParser.ts): tightened `QUESTION_LABEL_RE` / `ANSWER_LABEL_RE` (requiring colons after single-letter `Q:`/`A:` prefixes so wrapped name initials like `A. Bonifacio` or `A. Luna` never falsely end a question), guarded `parseChapterHeading()` and `parseSubsectionHeading()` against lowercase wrapped continuation lines or sentence-ending punctuation, and expanded `PAGE_NOISE_RE` for footer formats (`- 2 -`, `2 / 9`).
3. **P1 Fix — Clean Tag Taxonomy, Card Row Declutter & Filter Bar Polish (`src/engine/testModes.ts`, `src/parsers/reviewerParser.ts`, `src/components/FileImportTab.tsx`, `src/components/DeckDetailView.tsx`, `src/components/AddCardsWorkspace.tsx`, `src/styles/primitives.css`):**
   * Exported `isExamFormatNoiseTag(tag)` and `filterCleanStudyTags(tags)` in [`src/engine/testModes.ts`](src/engine/testModes.ts) matching generic exam-section headers (`Identification`, `Matching`, `Matching Type`, `True or False`, `True/False`, `Multiple Choice`, `Enumeration`, `Fill in the Blank(s)`, `Q&A`, `Essay`, `Short Answer`, case-insensitive).
   * Stopped persisting exam-section headers as `Concept.tags` in [`src/parsers/reviewerParser.ts`](src/parsers/reviewerParser.ts) and [`src/components/FileImportTab.tsx`](src/components/FileImportTab.tsx) (`deriveCleanImportTags()`), saving only clean study topic/chapter tags (e.g., `"Chapter 5"`, `"Chapter 6"`, `"Part 1"`).
   * Filtered out `isExamFormatNoiseTag(tag)` retroactively in [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx) and [`src/components/AddCardsWorkspace.tsx`](src/components/AddCardsWorkspace.tsx) so existing Dexie decks immediately show clean tag pills without re-import; hid `.card-format-badge` for standard `Q&A` cards (rendering only for non-default formats) and capped card rows to at most **1** clean topic tag pill.
   * Fixed `.filter-pill-row` left-edge clipping in [`src/styles/primitives.css`](src/styles/primitives.css) (`justify-content: flex-start; padding: 2px 0; width: 100%; min-width: 0;`), switched desktop (`>= 768px`) to `flex-wrap: wrap; overflow-x: visible;` (eliminating the clunky horizontal scrollbar track), and kept smooth hidden-scrollbar horizontal touch scrolling on mobile (`< 768px`, `scrollbar-width: none` + `::-webkit-scrollbar { display: none; }`).
   * Fixed [`src/components/AddCardsWorkspace.tsx`](src/components/AddCardsWorkspace.tsx) live deck card panel header (`.workspace-deck-cards-header`, `.workspace-deck-cards-header .workspace-card-search`, `.card-search-wrap`, `.card-search-input`) so `flex: 0 0 auto; width: 100%; box-sizing: border-box;` overrides `.card-search-wrap`'s `flex: 1 1 220px` vertical stretch in column layout, keeping `<SearchIcon />` centered inside the left padding of `Search deck cards...` with zero right-border clipping or vertical void.

## 3.35. Changes Made in Phase 6.8 (True AI Feynman Concept Tutor & Modal UX Redesign)

1. **Subject-Matter AI Professor Grader (`src/ai/feynmanGrader.ts`, `src/ai/index.ts`):**
   * Upgraded `gradeFeynmanTeachBack()` (routed via `executeWithFreeTierModel('gemini-3.5-flash', ...)` with structured JSON `responseSchema`, `ThinkingLevel.MINIMAL` fallback, and Zod `safeParse()` + 1 auto-repair retry) from a flashcard answer-key diff into an encouraging, authoritative university-professor concept tutor.
   * Updated `FeynmanGradeInput` to accept `mode?: 'concept' | 'topic'`, `topicTitle?`, `promptText?`, `deckTitle?`, and `subjectTag?`, passing flashcard `idealAnswer` / `remediationNote` strictly as optional background context while instructing Gemini to evaluate conceptual understanding, reasoning, cause-and-effect, and historical/technical significance using its own domain knowledge—never penalizing trivial phrasing or omitted middle names.
   * Updated `FeynmanGradeResult` and Zod validation schema to `{ score, nailed, missed, misstated, miniLesson }`, returning a 2–3 sentence `miniLesson` that teaches the core mechanism, significance, or missing nuance beyond the student's 1-line note.
   * Exported `prioritizeConceptualConcepts()` (scoring rich "why/how/mechanism/comparison/application" questions ahead of 1-line trivia and boolean True/False cards when opening Teach-Back) and `buildFeynmanTopicClusters()` (grouping deck concepts via `filterCleanStudyTags()` into clean Chapter / Topic teach-back prompts), re-exported through [`src/ai/index.ts`](src/ai/index.ts).
2. **3-Part Stationery Modal Redesign & UX Law Overhaul (`src/components/FeynmanTeachBackModal.tsx`, `src/components/DeckDetailView.tsx`, `src/styles/primitives.css`):**
   * Rebuilt [`src/components/FeynmanTeachBackModal.tsx`](src/components/FeynmanTeachBackModal.tsx) into a strict 3-part `.stationery-modal` (`.feynman-modal`) with fixed `.modal-header` (`Feynman Teach-Back · <DeckTitle>` + Tier 3 ghost `X`), scrollable `.modal-body`, and sticky `.modal-footer.feynman-modal-footer`:
     * **Drafting state:** Tier 3 ghost `Cancel` / `Clear` on left; Tier 1 primary **`Check Understanding`** (`Ctrl/Cmd + Enter`, desktop `.keycap`) on right.
     * **Graded state:** Tier 3 ghost **`Try Again`** + conditional Tier 2 **`Practice Card`** (strictly when `score < 80` and `onPracticeConcept` is provided) on left; Tier 1 primary **`Next Topic`** (or **`Done`** if single item) on right.
   * Eliminated duplicate `coreTerm` / `questionPrompt` headings (including truncated `q.slice(0, 60)` prefixes), flattened nested box-inside-box wrappers into a single clean `.feynman-prompt-header`, rendered the `X / N` counter + Tier 3 ghost `←` / `→` arrows strictly when `totalItems > 1` (never showing `Card 1 / 1`), and mounted a compact topic/concept selector pill row (`Concepts` + clean chapter tags) whenever `>= 2` clean chapter/topic tags exist; wired `initialTopicTag={activeTag ?? undefined}` from [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx).
   * Removed `Show Reference` / `Peek Reference` completely and replaced it with a unified `.feynman-tutor-summary` pairing `PeekingPurinHead` (`'celebrate'` for `>= 85`, `'happy'` for `65–84`, `'pudding-break'` for `< 65`), warm `Understanding: X%` score pill, and Gemini's professor `miniLesson`.
   * Rendered clean conditional feedback sections with zero empty alert boxes: **What you nailed** (`--matcha-soft`, when `nailed.length > 0`), **Concepts to deepen** (`--custard-tint`, when `missed.length > 0`), and **Factual slips to fix** (`--apricot-soft`, strictly when `misstated.length > 0`), replacing legacy Phase 4 `.feynman-*` styles in [`src/styles/primitives.css`](src/styles/primitives.css).

## 3.36. Changes Made in Phase 6.9 (Fast Feynman Grading, Unclipped Modal Layout & Smart Entity-Aware MCQ Distractors)

1. **Sub-2-Second Feynman Teach-Back Grading & Cancel Controls (`src/ai/modelRouter.ts`, `src/ai/feynmanGrader.ts`, `src/components/FeynmanTeachBackModal.tsx`):**
   * Hardened `executeWithFreeTierModel()` per-call `timeoutMs?: number` override in [`src/ai/modelRouter.ts`](src/ai/modelRouter.ts) (defaulting to `PER_ATTEMPT_TIMEOUT_MS = 45_000` for heavy file extraction while allowing interactive UI calls to pass `12_000`), and updated `formatGeminiError()` to report the actual `ModelAttemptTimeoutError.timeoutMs` duration.
   * Switched `gradeFeynmanTeachBack()` in [`src/ai/feynmanGrader.ts`](src/ai/feynmanGrader.ts) from `'gemini-3.5-flash'` (`250 RPD`) to **`'gemini-3.5-flash-lite'`** (`1000 RPD`) with `timeoutMs: 12_000`, `maxOutputTokens: 700`, model-aware fast thinking suppression (`thinkingBudget: 0` on Gemini 2.x, `ThinkingLevel.MINIMAL` on Gemini 3.x with safe fallback), and concise JSON caps (max 3 short bullets each for `nailed`/`missed`/`misstated` + 2–3 crisp sentences for `miniLesson`).
   * Upgraded [`src/components/FeynmanTeachBackModal.tsx`](src/components/FeynmanTeachBackModal.tsx) with a live 1-second elapsed timer (`Reviewing... 3s` on the disabled primary CTA) and an enabled Tier 3 ghost **`Stop`** button in `.modal-footer` that aborts the active `AbortController` immediately and restores the user's draft with zero uncaught errors.
2. **Proportional Feynman Modal Width & Unclipped Purin Mascot (`src/components/FeynmanTeachBackModal.tsx`, `src/styles/primitives.css`):**
   * Resolved the CSS cascade override where `.stationery-modal { max-width: 100%; }` overrode `.feynman-modal` on desktop by constraining `.stationery-modal.feynman-modal` (`width: min(680px, 94vw); max-width: 680px;` at `>= 768px`) in [`src/styles/primitives.css`](src/styles/primitives.css).
   * Kept `PeekingPurinHead` cleanly mounted inside `.feynman-tutor-summary` inside `.modal-body` with `overflow: visible` and top clearance (`padding-top: 8px`) on `.feynman-tutor-avatar` so Pompompurin's full face, ears, beret, and bounce animations remain 100% unclipped in both Day Custard and Night Roasted Caramel.
3. **Entity-Aware Offline Multiple Choice Distractors (`src/engine/testModes.ts`):**
   * Exported `AnswerEntityBucket` and `classifyAnswerBucket()` in [`src/engine/testModes.ts`](src/engine/testModes.ts) categorizing non-boolean answers into `person_name`, `titled_work`, `numeric_date`, `acronym_code`, and `general_term` (filtering out honorifics, particles, places, and institutional/event/literary nouns like `Project`, `Movement`, `Treaty`, `Law`, `Act`, `War`, `Battle`, `Poem`, `Novel`, `Chapter`).
   * Upgraded `buildMcqChoices()` Tier 2 sibling selection (`rankSiblingCandidates()`) to match structural bucket first, then word-count similarity and length proximity—so a person's full name (`Jose Protacio Rizal`) never competes against `"Borneo Colonization Project"` or `"Mi Ultimo Adios (My Last Farewell)"`.
   * Added `synthesizePersonNameDistractors()` so when a Person Name has fewer than 3 same-bucket distractors in the deck, it synthesizes credible look-alike name variations by recombining given/middle/surname tokens from other person names in the deck (or deterministic plausible name variants matching honorific/token shape).
4. **Batch AI Smart Distractor Enrichment in Deck `Manage ▾` (`src/ai/cardEnricher.ts`, `src/ai/index.ts`, `src/db/dexie.ts`, `src/components/DeckDetailView.tsx`, `src/styles/primitives.css`):**
   * Upgraded `enrichManualCard()` in [`src/ai/cardEnricher.ts`](src/ai/cardEnricher.ts) with optional `deckTitle`, `subjectTag`, `timeoutMs` (`12_000`), `signal`, `maxOutputTokens: 420`, fast thinking suppression, and non-boolean same-category distractor filtering.
   * Added `countSavedSmartDistractors()` and `enrichDeckDistractorsBatch(concepts, { deckTitle, subjectTag, onProgress, signal })` (re-exported via [`src/ai/index.ts`](src/ai/index.ts)), filtering to non-boolean cards with `< 3` saved distractors, executing via `runWorkerPool` (`CONCURRENCY = 3`), and persisting each card's `plausibleDistractors` (plus `remediationNote` when empty) directly to Dexie via `updateConceptContent()` (with trimmed distractor sanitization in [`src/db/dexie.ts`](src/db/dexie.ts)).
   * Surfaced **`Generate Smart Choices (AI)`** inside the **`Manage ▾`** menu of [`src/components/DeckDetailView.tsx`](src/components/DeckDetailView.tsx): opens `SettingsDrawerModal` on the `'ai'` tab if no BYOK API key is configured, or runs batch enrichment with an inline `.deck-enrich-status` progress bar (`Generating smart choices (12/61)...` + Tier 3 ghost `Stop` button) and clean `.deck-enrich-feedback` completion banner (`Updated 61 cards with smart choices`).

## 3.37. Changes Made in Phase 6.10 (Gizmo-Style Progressive Word-Slot Recall, Study Helper Strip & Pompompurin Highlighter Affordance)

1. **Progressive Word-by-Word Slot Engine (`src/engine/testModes.ts`):**
   * Exported `AnswerSlotToken`, `ProgressiveAnswerPlan`, `buildProgressiveAnswerPlan()`, `matchProgressiveInput()`, and `formatSlotHintMask()` in [`src/engine/testModes.ts`](src/engine/testModes.ts).
   * Parses explicit `{{c1::...}}` highlighted sentences into visible context tokens (`isBlankable: false`) and blankable target words (`isBlankable: true`, auto-skipping connector glue words `of, the, a, an, and, or, in, on, to, for, de, y, ng, sa` inside target phrases of `>= 3` words), or enables progressive slots automatically for unhighlighted `idealAnswer` strings with `1`–`6` blankable words (falling back to standard single-shot typed recall for unhighlighted answers with `> 6` blankable words).
   * `matchProgressiveInput()` matches typed single words or multi-word phrases order-independently against unsolved blankable slots with NFD diacritic-stripping, hyphenated/compound-token support, exact matching for pure numeric tokens, and fuzzy typo tolerance for words `>= 4` characters; `formatSlotHintMask()` produces Step-1 letter masks (`"Prescriptive"` → `"P___________"`, `"IP"` → `"I_"`).
2. **On-Demand Inline AI Explanation with Dexie Caching (`src/ai/cardEnricher.ts`, `src/ai/index.ts`):**
   * Exported `explainConceptInline()` (and `ExplainConceptInlineInput`) in [`src/ai/cardEnricher.ts`](src/ai/cardEnricher.ts) and re-exported from [`src/ai/index.ts`](src/ai/index.ts), routing strictly through `executeWithFreeTierModel('gemini-3.5-flash-lite', ...)` with `timeoutMs: 12_000`, `maxOutputTokens: 280`, model-aware zero/minimal thinking suppression, and `AbortController` forwarding to return crisp 2–3 sentence plain-language explanations with zero markdown headers or fluff.
3. **Custom `2.5px`-Stroke Study & Highlighter Icons (`src/assets/purin/NavIcons.tsx`, `src/assets/purin/index.ts`):**
   * Added and exported 5 unified rounded `2.5px`-stroke SVGs: `HintKeyIcon`, `RevealEyeIcon`, `ExplainFlameIcon`, `SendArrowIcon`, and `PurinHighlighterIcon` (tilted chisel-tip highlighter topped with a tiny Pompompurin beret silhouette).
4. **Gizmo-Style Typed Recall Stage, Inline Typing Bar & Slim 3-Pill Helper Strip (`src/components/ActiveRecallStage.tsx`, `src/styles/primitives.css`, `src/styles/animations.css`):**
   * Upgraded typed `qa` and `image_question` active recall in [`src/components/ActiveRecallStage.tsx`](src/components/ActiveRecallStage.tsx) (preserving classic 3D flip cards when `quizSettings.questionStyle === 'flashcards_only'`):
     * Renders `.study-slot-divider` + `.study-slot-row` inside the flashcard when `progressivePlan.enabled` is `true`, styling `.study-slot-pill--blank` (warm custard `_` or Step-1 letter mask), `.study-slot-pill--solved` (matcha `.anim-slot-pop`), `.study-slot-pill--hinted` (caramel tint), `.study-slot-pill--revealed` (apricot tint), and clean inline context text.
     * Mounted `.study-inline-input-wrap` directly beneath the card with `<input placeholder="Type your answer..." />` and an inline circular `SendArrowIcon` submit button: matching words lock slots, clear the input, play tactile feedback, and keep synchronous `inputRef.current?.focus({ preventScroll: true })` so iPhone 13 Safari's keyboard never drops; misses trigger a `220ms` `.anim-input-shake` + apricot border flash + `playPuddingBreakTap()`; full completion grades FSRS rating `3` (clean) or `2` (*Hard*, if `Hint` or `Explain` was used) and shows the single Tier 1 **`Got It — Next`** CTA.
     * Mounted `.study-helper-strip` (single compact 3-column row, `37px` height, Tier 2 pills) directly beneath the typing bar: **`Hint`** (2-step mask → whole-word reveal per unsolved slot, grading rating `2` on partial help or `1` if every slot was revealed via Hint; `remediationNote` or first 2 words in non-slot mode), **`Reveal`** (replaces `Don't Know` completely, revealing remaining slots/answer, logging rating `1`, and opening Pudding Break with **`Try Again Later`**), and **`Explain`** (toggles `.study-explain-drawer`, serving `remediationNote` `>= 20` chars offline at `$0`, otherwise calling `explainConceptInline()` with live elapsed timer + Tier 3 ghost `Stop` and caching the result into Dexie via `updateConceptContent()`, or offering a Tier 2 **`Add AI Key`** button wired to `onOpenAiSettings`).
     * Hid the bottom `.study-dock-inline` while actively typing a Q&A/Image card so the prompt, `_ _` slots, typing bar, and 3-pill strip stay comfortably visible above the iPhone 13 keyboard.
5. **Pompompurin Highlighter Affordance & Live Study Preview (`src/components/PolymorphicCardForm.tsx`, `src/components/HighlightNoteEditor.tsx`, `src/styles/primitives.css`):**
   * Added `.highlighter-header-row` above the Answer `HighlightNoteEditor` in [`src/components/PolymorphicCardForm.tsx`](src/components/PolymorphicCardForm.tsx) (for `qa` and `image` formats) with `PurinHighlighterIcon` inside `.highlighter-icon-pill`, dynamic `"Tap or drag words to blank"` / `"N word(s) blanked"` label, and a Tier 3 ghost **`Clear`** button strictly when `>= 1` word is highlighted.
   * Upgraded [`src/components/HighlightNoteEditor.tsx`](src/components/HighlightNoteEditor.tsx) (`'answer'` mode with `externalAnswerHeader` and `clearHighlightsSignal`) with warm dashed caramel underlines and custard hover tints on unhighlighted word tokens, plus a compact 1-line **Study preview** strip (`.study-preview-strip`) below the Answer editor rendering live `.study-slot-pill--blank` slots via `buildProgressiveAnswerPlan()`.

## 3.38. Changes Made in Phase 6.11 (Retry Helper-Strip Reset, Unified Fill-Blanks Slots, Custom Highlighter Cursor/Selection Bridge, Cloud-Delete Tombstones & Fast PWA SW Updates)

1. **Retry Helper-Strip Reset & Unified `Fill Blanks` Progressive Slots (`src/components/ActiveRecallStage.tsx`):**
   * Added a turn-change reset `useEffect` keyed on `[session.currentIndex, currentConcept?.id, testMode, quizSettings.questionStyle]` (alongside explicit `setFlippedEntryId(null)` and `clearCardDraftState()` inside `handleContinueAfterBreak` right before `dismissPuddingBreak`) so every retry turn—even in 1-card decks where `currentConcept.id` repeats—cleanly resets to unsolved `_ _` slots, an empty `"Type your answer..."` input, and visible `Hint` / `Reveal` / `Explain` pills.
   * Unified `renderedMode === 'fill_blanks'` (whether selected via `Mode: Fill the blanks ▾` or authored with `cardFormat === 'cloze'` / Highlight Notes) with the progressive `_ _` word-slot UI, inline `"Type your answer..."` + `SendArrowIcon` typing bar, and 3-pill `Hint` / `Reveal` / `Explain` helper strip whenever `progressivePlan.enabled` is `true` (`isUnifiedFillBlanks` / `isInlineTypedMode`), hiding `.study-dock-inline` while actively typing and omitting duplicate `questionPrompt` / dividers on native `'cloze'` cards while preserving the legacy `fillChallenge` form as fallback when progressive slots are disabled.
2. **Custom Pompompurin Highlighter Cursor & Direct Textarea Selection-to-Blank Bridge (`src/styles/primitives.css`, `src/components/HighlightNoteEditor.tsx`, `src/components/PolymorphicCardForm.tsx`):**
   * Styled `.highlight-token-canvas` / `.highlight-editor-surface` and `.highlight-word` / `.highlight-token` in [`src/styles/primitives.css`](src/styles/primitives.css) with a crisp inline SVG data-URI cursor (`2 22` hotspot) depicting a tilted custard-yellow (`#F6C445`) chisel-tip marker wearing a beret-brown (`#5C3A21`) cap, and upgraded unhighlighted answer tokens to unmistakable tactile chips (`rgba(246, 196, 69, 0.12)` + `2px dashed var(--caramel-accent)` + `2px 6px` padding) transitioning smoothly into `#FDECC8` / `#F6C445` highlighter pills.
   * Added `onSelect` / `onMouseUp` / `onKeyUp` selection tracking (`TextareaSelectionRange`) and an imperative `HighlightNoteEditorHandle` (`toggleSelectionRange`) in [`src/components/HighlightNoteEditor.tsx`](src/components/HighlightNoteEditor.tsx), bridged to an instant Tier 2 `.btn-stationery` **`Blank "<trimmedSelection>"`** (`PurinHighlighterIcon`) pill button inside `.highlighter-header-row` of [`src/components/PolymorphicCardForm.tsx`](src/components/PolymorphicCardForm.tsx) that toggles `{{c1::...}}` highlighting on the selected word(s), collapses the textarea selection, and keeps the live 1-line **Study preview** strip synced.
3. **Permanent Cloud Deletion Tombstones (`src/db/dexie.ts`, `src/platform/backupSync.ts`, `src/platform/index.ts`):**
   * Added `localStorage`-persisted deletion tombstones under `DELETED_DECK_TOMBSTONES_KEY = 'purin_deleted_deck_ids_v1'` (`getDeletedDeckTombstones()`, `addDeletedDeckTombstone()`, `removeDeletedDeckTombstone()`) in [`src/db/dexie.ts`](src/db/dexie.ts).
   * Updated `deleteDeckCascade(deckId)` to record `deckId` in `purin_deleted_deck_ids_v1` and trigger a non-blocking `deleteDeckFromCloud(deckId)` purge of `users/{uid}/decks/{deckId}` and matching `users/{uid}/concepts` (`where('deckId', '==', deckId)`).
   * Updated `syncLibraryWithFirestore()` in [`src/platform/backupSync.ts`](src/platform/backupSync.ts) to skip pulling remote decks/concepts whose deck ID is tombstoned and batch-delete those remote docs from Firestore; cleared tombstones automatically on explicit `createDeck()`, `importLibraryFromJson()`, and `cloneSharedDeckToDexie()`.
4. **Fast PWA Service Worker Update Activation (`src/main.tsx`, `vite.config.ts`):**
   * Enabled `cleanupOutdatedCaches: true`, `clientsClaim: true`, and `skipWaiting: true` in `vite.config.ts`'s Workbox config, and added `setupFastServiceWorkerUpdates()` in [`src/main.tsx`](src/main.tsx) to invoke `registration.update()` on `visibilitychange` (throttled to 30s) and reload cleanly on `controllerchange` when a newer Service Worker takes over.

## 3.39. Changes Made in Phase 6.12 (Single Unified Answer Box & Multi-Word Drag-to-Highlight Fix)

1. **Single Unified Answer Section (`src/components/PolymorphicCardForm.tsx`, `src/components/HighlightNoteEditor.tsx`, `src/styles/primitives.css`):**
   * Eliminated the duplicate second Answer box inside `.unified-card-box` for `qa` and `image` cards (covering both `AddCardsWorkspace` and `InlineCardEditorModal`) by introducing `canvasOnly` mode in [`src/components/HighlightNoteEditor.tsx`](src/components/HighlightNoteEditor.tsx) and rendering either the Answer `<textarea>` (Mode A) or the inline word-chip `HighlightNoteEditor` (Mode B) in place inside one unified Answer container.
   * Preserved `.highlighter-header-row` at the top with `PurinHighlighterIcon`, dynamic `"Drag across words to blank"` / `"N word(s) blanked"` status, a Tier 3 ghost mode toggle (`Highlight Words` / `Edit Text`, `.btn-ghost.highlighter-mode-btn`) when answer text is non-empty, a conditional Tier 3 ghost `Clear` button (`>= 1` word highlighted), and the compact 1-line **Study preview** strip (`_ _`) directly below.
2. **Direct Textarea Drag-to-Blank & Bug-Free Multi-Word Pointer Sweep (`src/engine/clozeHighlighter.ts`, `src/components/HighlightNoteEditor.tsx`, `src/components/PolymorphicCardForm.tsx`, `src/styles/primitives.css`):**
   * Added `.unified-card-textarea--highlighter` applying the custom Pompompurin chisel-tip highlighter SVG cursor (`2 22` hotspot) whenever `idealAnswer.trim().length > 0`, and extracted the pure tokenization and cloze range helpers (`applyTextareaRangeToCloze()`, `tokenizeHighlightText()`, `parseInitialCloze()`, `buildHighlightedPhrases()`, `buildCombinedClozeSentence()`) into [`src/engine/clozeHighlighter.ts`](src/engine/clozeHighlighter.ts) so dragging across text inside the Answer `<textarea>` (`onMouseUp` / `onTouchEnd`) immediately expands the selection to whole-word boundaries, converts it into `{{c1::...}}` target phrase(s), collapses the OS blue selection, and switches into the inline highlighted Answer surface without an extra button click (with 1-click `Edit Text` or canvas double-click switching back).
   * Fixed multi-word drag stopping at word 1 in [`src/components/HighlightNoteEditor.tsx`](src/components/HighlightNoteEditor.tsx): rendered word tokens as `<span role="button" tabIndex={0} data-token-idx={wordIdx}>` with `user-select: none; -webkit-user-select: none; touch-action: none;`, tracked pointer sweep refs (`dragStartIdxRef`, `dragCurrentIdxRef`, `dragTargetStateRef`, `didDragRangeRef`, `dragBaseSetRef`, `handledPointerToggleRef`), handled parent `.highlight-token-canvas` `onPointerMove` via `document.elementFromPoint(e.clientX, e.clientY)` to apply `dragTargetStateRef` across the entire contiguous range `[Math.min(start, hoverIdx) .. Math.max(start, hoverIdx)]` on both mouse and touch screens, and guarded `onClick` on `window` `pointerup`/`pointercancel` so multi-word drags never reset on release while single-word taps toggle cleanly.

### Exact Exported Interfaces & Types (`src/db/schema.ts`)

```typescript
import type { State as FSRSState } from 'ts-fsrs'

export type CognitiveLevel = 'recall' | 'application' | 'comparison'

export type ExtractionLens =
  | 'exam_prep'
  | 'deep_mechanism'
  | 'syntax_procedures'

export type ReviewRating = 1 | 2 | 3 | 4

export type TestMode =
  | 'qa'
  | 'mcq'
  | 'fill_blanks'
  | 'match_pairs'
  | 'true_false'
  | 'order_items'
  | 'image_question'

export type CardFormat =
  | 'qa'
  | 'mcq'
  | 'cloze'
  | 'order'
  | 'match'
  | 'true_false'
  | 'image'

export type RenderMode = TestMode | 'cloze' | 'typed'

export interface Deck {
  id: string
  title: string
  subjectTag: string
  colorAccent: string
  createdAt: number
  updatedAt: number
}

export interface Concept {
  id: string
  deckId: string
  sourceDocHash?: string
  coreTerm: string
  questionPrompt: string
  idealAnswer: string
  imageDataUrl?: string
  cardFormat?: CardFormat
  orderedItems?: string[]
  matchPairs?: Array<{ left: string; right: string }>
  isTrueAnswer?: boolean
  clozeSentence: string
  plausibleDistractors: string[]
  remediationNote: string
  cognitiveLevel: CognitiveLevel
  tags: string[]
  due: number
  stability: number
  difficulty: number
  elapsed_days: number
  scheduled_days: number
  learning_steps?: number
  reps: number
  lapses: number
  state: FSRSState
  last_review?: number
  createdAt: number
  updatedAt: number
}

export interface ReviewLog {
  id: string
  conceptId: string
  deckId: string
  rating: ReviewRating
  renderMode: RenderMode
  responseTimeMs: number
  reviewedAt: number
}

export interface CachedDocument {
  sha256: string
  fileName: string
  mimeType: string
  extractedSections: Array<{
    sectionLabel: string
    text: string
  }>
  cachedAt: number
}
```

### Exact Concept Builder Signatures (`src/db/dexie.ts`)

```typescript
export interface NewConceptDraft {
  deckId: string
  coreTerm: string
  questionPrompt: string
  idealAnswer: string
  imageDataUrl?: string
  cardFormat?: CardFormat
  orderedItems?: string[]
  matchPairs?: Array<{ left: string; right: string }>
  isTrueAnswer?: boolean
  clozeSentence?: string
  plausibleDistractors?: string[]
  remediationNote?: string
  cognitiveLevel?: CognitiveLevel
  tags?: string[]
  sourceDocHash?: string
}

export function buildNewConcept(draft: NewConceptDraft, now = Date.now()): Concept
```

---

## 4. Architecture & Alignment Notes for Planner

* **Directory Path Alignment:** In `purinstudy_implementation_plan.md` (Section 8), parsers and UI components were sketched under `src/ingestion/parsers/` and `src/ui/components/`. Per Phase 0 instructions, the active canonical paths in the repo are **`src/parsers/`** and **`src/components/`** directly under `src/`. Subsequent phases should target these created directories.
* **App Icons:** Custom Pompompurin vector (`public/favicon.svg`) and raster PNG icons (`public/apple-touch-icon.png` 180×180, `public/pwa-192x192.png`, `public/pwa-512x512.png`, generated via `node scripts/generate-icons.mjs`) replaced the Vite template placeholders in Phase 5.
* **Non-Negotiable Design Rules (`purinstudy_design_system.md`):**
  * No `bg-white`, `text-gray-*`, blurry shadows (`shadow-sm`/`shadow-md`), or raw Unicode emojis in core UI chrome.
  * Preserve `tokens.css` variables, `2px solid var(--border-ink-color)` outlines, hard-offset shadows, `prefers-reduced-motion` degradation, and zero layout shift (`CLS = 0`) bands.
* **Non-Negotiable $0 Cost AI Guardrails (`purinstudy_implementation_plan.md`):**
  * Strict `FreeTierModel` union (`"gemini-3.5-flash" | "gemini-3.5-flash-lite"`) with automatic `404` fallback to `"gemini-2.5-flash"` / `"gemini-3.5-flash-lite"` and 0-RPD key validation via `GET /v1beta/models`.
  * BYOK API key stored only in `localStorage` / Capacitor Preferences; never commit keys to Git or enable paid tools like Google Search Grounding.
* **Active Phase 6 Specification:** [`purinstudy_ui_overhaul_plan.md`](purinstudy_ui_overhaul_plan.md) is the canonical Phase 6 UI/UX overhaul and QA roadmap (Phases 6.0–6.4), built strictly on top of Phases 0–5 without breaking existing Dexie schemas, `ts-fsrs` scheduling, verbatim parsing, free-tier AI routing, Firebase Cloud Sync, Share Codes, or Capacitor native bridges.
* **Global Modal & Touch Hint Primitives (`src/styles/primitives.css`):**
  * All stationery modals use the 3-part flex pattern (`.card-stationery.stationery-modal` outer `overflow: hidden` container + fixed `.modal-header` + scrollable `.modal-body` + optional fixed `.modal-footer`) so scrollbars never clip rounded ink borders. Mobile sheet modals also carry `.stationery-modal--sheet` for `< 768px` `22px 22px 0 0` corners, centered `36px × 4px` drag handles, and `purin-sheet-up` entrance.
  * Desktop-only shortcut copy uses `.desktop-only-hint` / `.touch-only-hint` (`@media (hover: none), (pointer: coarse)`).
* **Phase 6.1 Pompompurin World Tokens & Components (`src/styles/tokens.css`, `src/components/`, `src/assets/purin/`):**
  * Unified warm semantic palette tokens (`--purin-gold`, `--custard-tint`, `--caramel-accent`, `--caramel-soft`, `--caramel-border`, `--matcha-soft`/`--matcha-ink`, `--apricot-soft`/`--apricot-ink`) replace all cold slate-blue badges (`--state-sky` / `.pill-sky` now map to warm Caramel Amber).
  * Cold-launch intro lives in `src/components/PurinIntroSplash.tsx` (`sessionStorage` key `purin_intro_shown_v1`, autoplay-safe `playIntroChime()`), ambient watermark canvas in `src/components/StationeryBackdrop.tsx` (`z-index: 0`, hidden under reduced motion), header emblem in `src/assets/purin/PurinBrandMark.tsx`, and interactive 7-expression mascot in `src/assets/purin/PeekingPurin.tsx`.
* **Phase 6.2 Layout Rhythm, Unified Settings & Deck Primitives (`src/styles/primitives.css`, `src/components/`):**
  * Wide desktop shell (`.purin-top-chrome`, `.purin-stage--wide`) is constrained to `max-width: 1080px` (`width: min(1080px, 94vw)`) with a 3-zone desktop header (`.purin-top-chrome--main`), while active study stays focused at `720px` (`.study-overlay-shell`).
  * `SettingsDrawerModal` (`src/components/SettingsDrawerModal.tsx`) consolidates Theme, Sound, Share Codes, JSON Backup, Google Cloud Sync, and BYOK AI Key under a single top-right Settings trigger with matcha status dot; `NewDeckModal` (`src/components/NewDeckModal.tsx`) handles deck creation with 6 warm accent swatches; `DeckDetailView` pairs a proportional `44px` `.deck-action-toolbar` with live `.card-search-input` filtering (`concepts.length >= 6`).
* **Phase 6.3 Study Stage, Boss Round, Stats & Workspace Primitives (`src/styles/primitives.css`, `src/styles/animations.css`, `src/assets/purin/PeekingPurin.tsx`):**
  * `PeekingPurinHead` accepts `reactionKey?: number` to replay live study reactions (`.anim-purin-cheer`, `.anim-purin-comfort`, `.anim-purin-celebrate`) driven by session events in both `ActiveRecallStage` and `BossRoundStage`.
  * `BossRoundStage` uses a dedicated `100dvh` single-viewport shell (`.boss-round-shell`, `.boss-progress-strip`, `.boss-quiz-card`, `.boss-mcq-option`, `.boss-feedback-inline`, `.purin-bottom-dock--boss`) with safe-area top/bottom clearance.
  * `StatsView` uses left-aligned `.stat-kpi-card` / `38px` `.stat-kpi-badge` clusters and semantic tier fills (`data-tier="learning" | "familiar" | "mastered"` mapped to `--purin-gold`, `--caramel-accent`, `--matcha-ink`); `AddCardsWorkspace` aligns to `max-width: 1080px` with a `>= 960px` `1.45fr 1fr` split and unified `120ms` tactile press physics.
* **Phase 6.5 Desktop Sidebar Workspace, 3-Tier Button Hierarchy & Single-Bar Study (`src/styles/primitives.css`, `src/App.tsx`, `src/assets/purin/PuddingMeter.tsx`):**
  * Desktop (`>= 1024px`) renders a full-viewport 2-column grid (`.purin-shell--workspace`: `256px` sticky `.purin-sidebar` + fluid `.purin-main-canvas`) while `< 1024px` preserves the top bar and `< 768px` fixed bottom nav for iPhone 13.
  * Strict 3-tier buttons: Tier 1 `.btn-pudding` (gold + hard shadow, max 1 per screen/modal), Tier 2 `.btn-stationery` / `.mode-switcher-pill` (`1.5px solid var(--border-caramel)`, no shadow), Tier 3 `.btn-ghost` / `.btn-icon--ghost` (no border/shadow, soft custard hover).
  * `PuddingMeterTrack` (`src/assets/purin/PuddingMeter.tsx`) enforces genuine zero-state empty tracks (`data-empty="true"` -> `width: 0; opacity: 0;`). `ActiveRecallStage` uses a single unified `760px` `.study-unified-topbar` + vertically centered `.study-focus-column`, and `StatsView` pairs **Card Mastery Breakdown** (with interactive Peeking Purin) and **Deck Mastery Overview** in a 2-column `.stats-panels-grid` (`>= 1100px`).
* **Phase 6.6 In-Canvas Add Cards Studio, Scoped Daily Review & Subject/Tag Filters (`src/App.tsx`, `src/components/AddCardsWorkspace.tsx`, `src/components/DailyReviewModal.tsx`, `src/components/StudyHub.tsx`, `src/components/DeckDetailView.tsx`, `src/styles/primitives.css`):**
  * `AddCardsWorkspace` mounts directly inside `.purin-main-canvas` on desktop (`>= 1024px`, eliminating sidebar clipping) and uses `.purin-main-canvas--sheet-open` + fixed `.workspace-shell` on `< 1024px`; its right column (`.workspace-deck-cards-panel`) always displays live deck cards with session-new custard highlights, search (`>= 6` cards), and inline edit/delete; `PolymorphicCardForm` integrates `+ Save Card (Ctrl+↵)` directly inside `.unified-card-footer`.
  * Weekly Boss Round (`BossRoundStage.tsx`, `bossRoundGenerator.ts`, `CrownIcon`, `.boss-*` CSS) is fully removed; Sidebar Primary Nav contains 3 items (`Home`, `Daily Review`, `Stats`).
  * `DailyReviewModal` scopes multi-deck Daily Review by Subject pills and Deck checkboxes (launching directly in 1 click when only 1 deck is due) using snapshotted due concept IDs; shared `.filter-pill-row` / `.filter-pill` primitives power Home Subject filtering (`>= 2` subjects) and Deck Detail tag filtering + tag-scoped `Study <Tag> (M)` (`>= 2` tags).
* **Phase 6.7 Pool Isolation, PDF Gutter Extraction (`pdf-col-v4:`) & Clean Tag Taxonomy (`src/engine/testModes.ts`, `src/parsers/fileParsers.ts`, `src/parsers/reviewerParser.ts`, `src/styles/primitives.css`):**
  * `isBooleanConcept()`, `isBooleanAnswerText()`, and `filterMatchPairsEligibleConcepts()` isolate native True/False cards from non-boolean MCQ distractors, True/False swapped proposed answers, and mixed-deck Match Pairs boards.
  * `extractOrderedPdfPageLines()` trims whitespace bounds, splits `RowRun`s cleanly across narrow `16px–28px` gutters (`pdf-col-v4:`), and detects vertical column gutters dynamically; `isExamFormatNoiseTag()` and `filterCleanStudyTags()` purge exam-section formatting headers at both import time and render time, while `.filter-pill-row` wraps cleanly on desktop (`>= 768px`) and scrolls smoothly without scrollbars on mobile (`< 768px`). `.workspace-deck-cards-header .workspace-card-search` enforces `flex: 0 0 auto; box-sizing: border-box;` to keep the search icon centered and pill borders unclipped.
* **Phase 6.8 True AI Feynman Concept Tutor (`src/ai/feynmanGrader.ts`, `src/components/FeynmanTeachBackModal.tsx`, `src/styles/primitives.css`):**
  * `gradeFeynmanTeachBack()` grades conceptual understanding with Gemini's own domain knowledge (passing `deckTitle`, `subjectTag`, `mode: 'concept' | 'topic'`, `topicTitle`, `promptText`, and treating flashcard notes as optional context) and returns `{ score, nailed, missed, misstated, miniLesson }`; `prioritizeConceptualConcepts()` ranks conceptual/mechanism prompts before 1-line trivia and `buildFeynmanTopicClusters()` builds chapter-level teach-back clusters from `filterCleanStudyTags()`.
  * `FeynmanTeachBackModal` uses the 3-part `.stationery-modal` layout with sticky `.modal-footer.feynman-modal-footer`, unified `.feynman-tutor-summary` (`PeekingPurinHead` + `Understanding: X%` + `miniLesson`), zero `Show Reference` button, zero duplicate prompt headings or `Card 1 / 1` counters, and strictly conditional feedback cards (`What you nailed`, `Concepts to deepen`, `Factual slips to fix`).
* **Phase 6.9 Fast Feynman Grading, Unclipped Modal & Smart Entity-Aware Distractors (`src/ai/modelRouter.ts`, `src/ai/feynmanGrader.ts`, `src/ai/cardEnricher.ts`, `src/engine/testModes.ts`, `src/components/FeynmanTeachBackModal.tsx`, `src/components/DeckDetailView.tsx`, `src/styles/primitives.css`):**
  * Interactive AI calls (`gradeFeynmanTeachBack()`, `enrichManualCard()`, `enrichDeckDistractorsBatch()`) route to `'gemini-3.5-flash-lite'` (`1000 RPD`) with `timeoutMs: 12_000`, compact `maxOutputTokens` (`700` / `420`), and model-appropriate zero/minimal thinking; `.stationery-modal.feynman-modal` constrains desktop width to `min(680px, 94vw)` (`max-width: 680px`) with unclipped `.feynman-tutor-avatar` clearance and live elapsed timer + Tier 3 ghost `Stop` cancel.
  * `buildMcqChoices()` uses `classifyAnswerBucket()` (`person_name`, `titled_work`, `numeric_date`, `acronym_code`, `general_term`), similarity-scored sibling ranking, and `synthesizePersonNameDistractors()` offline; `DeckDetailView` `Manage ▾` offers `Generate Smart Choices (AI)` with `CONCURRENCY = 3` Dexie persistence, inline `.deck-enrich-status` progress + `Stop`, and `.deck-enrich-feedback` completion status.
* **Phase 6.10 Progressive Word-Slot Recall, Study Helper Strip & Highlighter Affordance (`src/engine/testModes.ts`, `src/ai/cardEnricher.ts`, `src/assets/purin/NavIcons.tsx`, `src/components/ActiveRecallStage.tsx`, `src/components/PolymorphicCardForm.tsx`, `src/components/HighlightNoteEditor.tsx`, `src/styles/primitives.css`, `src/styles/animations.css`):**
  * `buildProgressiveAnswerPlan()`, `matchProgressiveInput()`, and `formatSlotHintMask()` power word-by-word typed recall slots (`.study-slot-row`, `.study-slot-pill--blank/solved/hinted/revealed`, `.anim-slot-pop`) for highlighted answers and unhighlighted `1–6` word answers, while unhighlighted `> 6` word paragraphs stay on standard single-shot typed recall.
  * Active typed Q&A/Image cards hide `.study-dock-inline` while typing and render `.study-inline-input-wrap` (`.anim-input-shake` on miss + synchronous focus lock for iOS Safari keyboard stability) plus a compact 3-column `.study-helper-strip` (`Hint`, `Reveal` replacing `Don't Know`, `Explain` calling `explainConceptInline()` on `'gemini-3.5-flash-lite'` with Dexie `remediationNote` caching); `PolymorphicCardForm` surfaces `PurinHighlighterIcon` + live `.study-preview-strip` slots for `qa`/`image` authoring.
* **Phase 6.11 Retry Reset, Unified Fill-Blanks, Highlighter Cursor/Selection, Cloud Tombstones & Fast SW Updates (`src/components/ActiveRecallStage.tsx`, `src/components/HighlightNoteEditor.tsx`, `src/components/PolymorphicCardForm.tsx`, `src/styles/primitives.css`, `src/db/dexie.ts`, `src/platform/backupSync.ts`, `src/main.tsx`, `vite.config.ts`):**
  * `ActiveRecallStage` unifies progressive `fill_blanks` / `'cloze'` cards with typed Q&A (`isInlineTypedMode`) and resets all per-card draft state on `[session.currentIndex, currentConcept?.id, testMode, quizSettings.questionStyle]` and inside `handleContinueAfterBreak`.
  * `HighlightNoteEditor` + `PolymorphicCardForm` apply a custom inline SVG Pompompurin chisel-tip highlighter cursor (`2 22` hotspot), tactile unhighlighted word chips, and an imperative `toggleSelectionRange()` bridge surfacing **`Blank "<selection>"`** in `.highlighter-header-row`.
  * Local deletion tombstones (`purin_deleted_deck_ids_v1`) + non-blocking `deleteDeckFromCloud()` + `syncLibraryWithFirestore()` tombstone pruning prevent deleted decks from resurrecting across deploys; `setupFastServiceWorkerUpdates()` (`visibilitychange` `update()` + `controllerchange` reload) + Workbox `skipWaiting`/`clientsClaim`/`cleanupOutdatedCaches` prevent stale cached bundles.
* **Phase 6.12 Single Unified Answer Box & Multi-Word Drag-to-Highlight Fix (`src/components/PolymorphicCardForm.tsx`, `src/components/HighlightNoteEditor.tsx`, `src/styles/primitives.css`):**
  * `PolymorphicCardForm` (shared with `InlineCardEditorModal`) renders a single unified Answer box for `qa`/`image` cards switching cleanly between Mode A (`.unified-card-textarea--highlighter` with instant `onMouseUp`/`onTouchEnd` whole-word `applyTextareaRangeToCloze()` conversion + selection collapse) and Mode B (`HighlightNoteEditor` `canvasOnly` with `Edit Text` / `Highlight Words` Tier 3 ghost toggle and double-click to edit).
  * `HighlightNoteEditor` uses parent `onPointerMove` + `document.elementFromPoint()` over `[data-token-idx]` `<span role="button">` tokens (`touch-action: none; user-select: none;`) and `pointerup`/`pointercancel` click guards so multi-word sweeps across mouse and touch highlight contiguous ranges smoothly without resetting on release.
* **Deterministic Sample Deck & Test-Mode Guardrails (`src/db/dexie.ts`, `src/engine/testModes.ts`):**
  * Seeded sample deck uses static IDs (`sample-deck-networking-2`, `sample-concept-ospf-1`..`6`) with `localStorage` flag `purin_sample_deck_seeded_v1` and boot/post-sync `deduplicateSampleDeckIfNeeded()`.
  * All study entry points and `resolveEffectiveTestMode()` pass through `sanitizeTestMode()`, and `ActiveRecallStage` guarantees a valid `renderedMode` fallback to typed `qa` (or flip card in `flashcards_only`).
* **TypeScript Coding Constraints (`erasableSyntaxOnly` & `verbatimModuleSyntax`):**
  * Because `tsconfig.app.json` enables `erasableSyntaxOnly` and `verbatimModuleSyntax` (on TypeScript `~6.0.3`), `enum` declarations, `namespace`s with runtime code, and constructor parameter properties (e.g. `constructor(private db: Dexie)`) will fail `tsc -b`.
  * Always use string union types or `as const` objects instead of `enum`, declare class fields explicitly, and use `import type` for type-only imports.

---

## 5. Planned Upcoming Phases (Roadmap)

### Phase 1 — "Soul Anchor" UI, Core State Machine & Manual Studio *(Completed)*
* **Assets & CSS:** Added `src/styles/primitives.css`, `src/styles/animations.css`, and custom SVG kit in `src/assets/purin/` (`PeekingPurin.tsx`, `PuddingMeter.tsx`, `SleepingPurinMuffin.tsx`, `BeretStamp.tsx`, `NavIcons.tsx`).
* **Soul Anchor First:** Built `ActiveRecallStage.tsx` (Peeking Purin paws overlapping the top `2px` border, 260ms 3D Y-axis card flip, inline Pudding Break drawer, fixed-height 96px bottom thumb-zone rating dock, `Space`/`1–4`/`E` shortcuts).
* **Database & Engine:** Wired `src/db/schema.ts`, `src/db/dexie.ts` (including first-run seed `"Networking 2 — OSPF & VLANs"`), `src/engine/fsrsScheduler.ts`, `src/engine/sessionQueue.ts`, and `src/engine/bulkParser.ts`.
* **Manual Deck Studio:** Built `ManualDeckStudio.tsx` and `InlineCardEditorModal.tsx` (Quick Card form with `Ctrl/Cmd + Enter` and `{{c1::word}}` wrapper, Bulk Paste parser, and mid-session inline editor).

### Phase 2 — Full Pompompurin Shell, Recall Ladder & Tactile Polish *(Completed)*
* **Study Hub & Navigation:** Tabbed custard folder decks, due-card badges, wobbling caramel `pudding-meter` progress bar, and 4-tab bottom/rail navigation (`Study`, `Decks`, `Studio`, `Stats`).
* **Progressive Recall Ladder (`src/engine/recallLadder.ts`):**
  * Level 1 (`New` / `stability < 2d`): Multiple Choice (`plausibleDistractors`).
  * Level 2 (`Familiar` / `2d <= stability < 10d`): Cloze Deletion (`clozeSentence` with `.pill-cloze`).
  * Level 3 (`Strong` / `stability >= 10d`): Cold Typed Recall with normalized fuzzy matching.
* **Sensory & Ergonomics (`src/platform/`):** Web Audio API synthesized chimes (`audio.ts`) with mute toggle, `haptics.ts` fallback, `storagePersist.ts` (`navigator.storage.persist()`), persistent Day/Night theme preference, and full desktop keyboard shortcuts (`Space`, `1–4`, `E`).

### Phase 3 — Any-File Ingestion & Mandatory Free-Tier AI Pipeline *(Completed)*
* **Client Parsers (`src/parsers/`):** Install `pdfjs-dist`, `mammoth`, `jszip`; implement PDF, DOCX, PPTX (`DOMParser`), TXT/MD/CSV, and multimodal image ingestion, plus Web Crypto `SHA-256` `CachedDocument` deduplication and semantic chunker (1,500–2,500 tokens with 2-line context headers).
* **AI Pipeline (`src/ai/`):** `modelRouter.ts`, `workerPool.ts` (`CONCURRENCY = 3` + `429` exponential backoff), `conceptExtractor.ts` (`@google/genai` `responseSchema` + Zod `safeParse()` validation + 1 auto-repair retry), live-streaming **Staging Drawer** with per-section retry, **Extraction Lens** selector (`exam_prep`, `deep_mechanism`, `syntax_procedures`), manual **"Enrich Card"** (`gemini-3.5-flash-lite`), and **Settings → AI Engine** (BYOK key + daily RPD quota tracker).

### Phase 4 — Mastery Modes & Background Cloud Sync *(Completed)*
* **Feynman "Teach-Back" Mode (`src/ai/feynmanGrader.ts` & `src/components/FeynmanTeachBackModal.tsx`):** Open plain-language explanation graded on **What you nailed**, **What you missed**, and **What you misstated**, with 1-click **Practice Missed Card**.
* **Weekly "Boss Rounds" (`src/ai/bossRoundGenerator.ts` & `src/components/BossRoundStage.tsx`):** Cross-topic scenario quiz targeting up to 10 highest-`lapses` / lowest-`stability` concepts with AI scenarios + 100% offline fallback and FSRS logging.
* **Backup & Sync (`src/db/dexie.ts`, `src/platform/backupSync.ts`, `src/components/BackupSyncModal.tsx`):** Portable `.json` deck/library export & Zod-validated import with safe ID remapping, plus optional modular Firebase Auth + Firestore `updatedAt` last-write-wins background sync.

### Phase 5 — Native App Packaging (Capacitor) *(Completed)*
* Replaced Vite placeholder assets with custom Pompompurin SVG & raster PNG icons (`180×180`, `192×192`, `512×512`) generated via zero-dependency `scripts/generate-icons.mjs` and wired into `vite.config.ts` & `index.html`.
* Installed `@capacitor/core`, `@capacitor/ios`, `@capacitor/android`, `@capacitor/haptics`, and `@capacitor/cli`; configured `capacitor.config.ts`, `package.json` (`cap:sync`, `cap:android`, `cap:ios`), native Taptic Engine haptics (`src/platform/haptics.ts`), Capacitor WebView OAuth guards (`src/platform/backupSync.ts`), and GitHub Actions `.apk` & unsigned `.ipa` workflows (`.github/workflows/build-android.yml` & `build-ios.yml`).

### Phase 6 — Massive UI/UX Overhaul & QA (`purinstudy_ui_overhaul_plan.md`)
* **Phase 6.0 — Critical QA Fixes & Copy Purge *(Completed)*:** Fixed P0 blank flashcard bug on Daily Review (`sanitizeTestMode()` + `renderedMode` fallback), stopped 3×–4× sample deck duplication across devices/syncs (static IDs + `purin_sample_deck_seeded_v1` + Dexie/Firestore `deduplicateSampleDeckIfNeeded()`), fixed Stats contradictory empty state on synced devices, refactored all stationery modals into 3-part `.stationery-modal` flex containers with equal-height backup buttons and mobile touch/safe-area fixes, and purged verbose developer prose app-wide.
* **Phase 6.1 — Pompompurin World, Intro Animation & Tactile Component System *(Completed)*:** Added cold-launch `PurinIntroSplash` (`purin_intro_shown_v1`, autoplay-safe `playIntroChime()`), living stationery dot-grid + `StationeryBackdrop` ambient watermarks, `PurinBrandMark` header emblem + 7-expression interactive `PeekingPurinHead` (`.anim-purin-boop`), warm palette harmonization + Night Roasted Caramel contrast upgrades, `120ms` tactile button press physics, elevated segmented tabs, and drag-handle mobile bottom sheets.
* **Phase 6.2 — Header Consolidation, Above-the-Fold Home Hub & Deck Detail Redesign *(Completed)*:** Consolidated top chrome into a balanced 3-zone `1080px` header + unified tabbed `SettingsDrawerModal`, redesigned Home Hub above the fold with compact daily strip, interactive Purin companion, elevated deck folder cards, `NewDeckModal`, and subordinate Weekly Boss Round below decks, and upgraded `DeckDetailView` with a proportional `44px` action toolbar, live card search (`concepts.length >= 6`), format badges, and 2-line answer clamping.
* **Phase 6.3 — Expressive Study Stage, Single-Viewport Boss Round, Stats & Add Cards Polish *(Completed)*:** Wired live `PeekingPurinHead` study reactions (`.anim-purin-cheer`, `.anim-purin-comfort`, `.anim-purin-celebrate`) and refined `720px` study stage rhythm & non-duplicate warm feedback banners, refactored Weekly Boss Round into a `100dvh` single-viewport layout with reactive Purin picks, redesigned Stats KPI cards (`38px` tinted icon badges) and warm semantic mastery bars with 1-tap deck navigation, and aligned `AddCardsWorkspace` (`1080px`, `1.45fr 1fr` at `>= 960px`) + `FileImportTab` with unified `120ms` tactile press physics.
* **Phase 6.4 — Full-App QA & Stress-Testing Pass *(Next Up)*:** Cross-device verification across Desktop Chrome and iPhone 13 Safari + Standalone PWA.
* **Phase 6.5 — Desktop Full-Screen Sidebar Workspace, 3-Tier Button Hierarchy & UX Law Overhaul *(Completed)*:** Replaced centered `1080px` desktop container with a full-viewport `256px` sticky left sidebar + fluid canvas (`>= 1024px`, preserving `< 1024px` mobile/tablet chrome & bottom nav), enforced strict 3-tier buttons (`.btn-pudding` / `.btn-stationery` / `.btn-ghost` + `.btn-icon--ghost`), fixed zero-state `PuddingMeterTrack` empty bars, added Gizmo-style empty-deck Quick Card + Drop File instant actions, conditionally hid empty `Recently Added` panel, harmonized `SettingsDrawerModal` Quick Preferences pills & stripped filler subtitles, collapsed `ActiveRecallStage` into a single `760px` top bar with tightened vertical centering, and balanced `StatsView` into `1.85rem` KPIs + a 2-column `>= 1100px` grid with interactive Peeking Purin.
* **Phase 6.6 — Add Cards Workspace Redesign, Boss Round Removal, Scoped Daily Review & Subject/Tag Filtering *(Completed)*:** Mounted `AddCardsWorkspace` directly inside `.purin-main-canvas` on desktop (`>= 1024px`) with single left alignment axis, integrated `+ Save Card (Ctrl+↵)` into `.unified-card-footer`, and added a sticky live `Cards in <DeckName> (N)` right column with session-new highlights, search, and inline edit/delete; removed Weekly Boss Round completely (`BossRoundStage`, `bossRoundGenerator`, `CrownIcon`, `.boss-*` CSS); built `DailyReviewModal` for subject/deck-scoped Daily Review (1-click launch when 1 deck is due); added Home subject filter pills (`>= 2` subjects) scoping `Review Due (N)` and Deck Detail tag filter pills (`>= 2` tags) with tag-scoped `Study <Tag> (M)`.
* **Phase 6.7 — Study Mode Pool Isolation, PDF Truncation Fix, Tag Taxonomy Cleanup & Filter Bar Polish *(Completed)*:** Isolated boolean True/False concepts from MCQ, True/False swapped proposed answers, and mixed-deck Match Pairs pools (`isBooleanConcept()`, `filterMatchPairsEligibleConcepts()`, native statement rendering without `"Proposed Answer"`, and clean Pudding Break answer display); hardened two-column PDF gutter detection (`pdf-col-v4:` with whitespace-trimmed bounds, tightened `maxWordMergeGap` splitting narrow `16px–28px` gutters, and staggered-column support) and verbatim `Question:` line accumulation; stripped exam-section formatting noise tags (`isExamFormatNoiseTag()`, `filterCleanStudyTags()`) at import and render time, hid default `Q&A` card-row badges with max 1 topic pill per row, fixed `.filter-pill-row` left-edge clipping + desktop wrapping with zero scrollbar, and fixed `AddCardsWorkspace` search icon alignment and input right-border clipping.
* **Phase 6.8 — True AI Feynman Concept Tutor & Modal UX Redesign *(Completed)*:** Upgraded `feynmanGrader.ts` into a subject-matter university-professor tutor (`{ score, nailed, missed, misstated, miniLesson }`) evaluating domain understanding over literal card strings, added `prioritizeConceptualConcepts()` and `buildFeynmanTopicClusters()` for chapter/topic teach-back, and rebuilt `FeynmanTeachBackModal.tsx` + `.feynman-*` CSS into a 3-part `.stationery-modal` with sticky `.modal-footer`, topic/concept selector pills (`>= 2` clean tags), flat non-duplicate prompts, unified `PeekingPurinHead` + `miniLesson` tutor summary (removing `Show Reference`), strictly conditional feedback sections (zero empty alert boxes), and 3-tier button hierarchy.
* **Phase 6.9 — Fast Feynman Grading, Unclipped Modal Layout & Smart Entity-Aware MCQ Distractors *(Completed)*:** Routed `gradeFeynmanTeachBack()` to `'gemini-3.5-flash-lite'` (`1000 RPD`, `timeoutMs: 12_000`, `maxOutputTokens: 700`) with live `Reviewing... Ns` timer and Tier 3 ghost `Stop` abort control; fixed `.stationery-modal.feynman-modal` desktop width (`min(680px, 94vw)`, `max-width: 680px`) and unclipped `PeekingPurinHead` clearance; upgraded offline `buildMcqChoices()` with structural entity-bucket classification (`person_name`, `titled_work`, `numeric_date`, `acronym_code`, `general_term`), word-count/length similarity scoring, and person-name look-alike synthesis; added `enrichDeckDistractorsBatch()` (`CONCURRENCY = 3`, Dexie persistence) surfaced as **`Generate Smart Choices (AI)`** in `DeckDetailView`'s `Manage ▾` menu with inline progress bar, `Stop` button, and completion banner.
* **Phase 6.10 — Gizmo-Style Progressive Word-Slot Recall, Study Helper Strip (`Hint` / `Reveal` / `Explain`) & Pompompurin Highlighter Affordance *(Completed)*:** Added progressive word-by-word slot engine (`buildProgressiveAnswerPlan()`, `matchProgressiveInput()`, `formatSlotHintMask()`) in `src/engine/testModes.ts`; added on-demand `explainConceptInline()` (`'gemini-3.5-flash-lite'`, `timeoutMs: 12_000`, `maxOutputTokens: 280`, `AbortController`) in `src/ai/cardEnricher.ts`; added 5 custom `2.5px`-stroke Purin icons (`HintKeyIcon`, `RevealEyeIcon`, `ExplainFlameIcon`, `SendArrowIcon`, `PurinHighlighterIcon`); upgraded typed `qa` / `image_question` active recall with inline `_ _` answer slot pills, compact `.study-inline-input-wrap` + `SendArrowIcon` (iOS keyboard focus retention + `220ms` `.anim-input-shake` on miss), slim 3-pill `.study-helper-strip` (`Hint`, `Reveal` replacing `Don't Know`, `Explain` with Dexie `remediationNote` caching and `Add AI Key` handoff), and hidden bottom dock while typing; upgraded `PolymorphicCardForm` + `HighlightNoteEditor` with the Pompompurin highlighter header row, hover/underline word affordance, Tier 3 ghost `Clear`, and live 1-line **Study preview** strip.
* **Phase 6.11 — Retry Helper-Strip Reset, Unified Fill-Blanks Slots, Custom Highlighter Cursor/Selection Bridge, Cloud-Delete Tombstones & Fast PWA SW Updates *(Completed)*:** Keyed per-card state resets in `ActiveRecallStage.tsx` on `[session.currentIndex, currentConcept?.id, testMode, quizSettings.questionStyle]` alongside explicit resets in `handleContinueAfterBreak` so retry turns (including 1-card decks) always restore `_ _` slots and `Hint`/`Reveal`/`Explain`; unified `renderedMode === 'fill_blanks'` / `'cloze'` with progressive word slots, inline typing bar, and helper strip when `progressivePlan.enabled`; upgraded `HighlightNoteEditor` + `PolymorphicCardForm` + `primitives.css` with a custom inline SVG Pompompurin chisel-tip highlighter cursor, tactile unhighlighted answer word chips, and direct textarea selection-to-blank **`Blank "<selection>"`** pill button; added `purin_deleted_deck_ids_v1` cloud-deletion tombstones + non-blocking `deleteDeckFromCloud()` + `syncLibraryWithFirestore()` pruning; added `visibilitychange` `registration.update()` + `controllerchange` auto-reload in `src/main.tsx` and Workbox `skipWaiting`/`clientsClaim`/`cleanupOutdatedCaches` in `vite.config.ts`.
* **Phase 6.12 — Single Unified Answer Box & Multi-Word Drag-to-Highlight Fix *(Completed)*:** Removed the duplicate second Answer box in `PolymorphicCardForm.tsx` (and `InlineCardEditorModal.tsx`) by replacing it with a single unified Answer container switching seamlessly between Mode A (`.unified-card-textarea--highlighter` with Pompompurin SVG cursor and instant `onMouseUp`/`onTouchEnd` whole-word `applyTextareaRangeToCloze()` conversion + selection collapse) and Mode B (`HighlightNoteEditor` `canvasOnly` with Tier 3 ghost `Highlight Words` / `Edit Text` toggle, canvas double-click to edit, conditional `Clear`, and 1-line **Study preview** strip); fixed multi-word drag stopping at word 1 in `HighlightNoteEditor.tsx` using `<span role="button" data-token-idx>` (`touch-action: none; user-select: none;`), parent `onPointerMove` + `document.elementFromPoint()` contiguous range updates, and `pointerup`/`pointercancel` `onClick` guards for smooth mouse and touch sweeping.
