# Purin Study — Project Context (Builder ↔ Planner Sync)

> **Purpose:** Shared source of truth between the **Builder** (Antigravity) and the **Planner** (Google Gemini). Updated at the end of each phase so architectural decisions, folder paths, installed packages, and upcoming milestones stay 100% aligned.

---

## 1. Current Project Status

* **Completed:**
  * **Phase 0 — Project Scaffolding & PWA Setup**
  * **Phase 1 — "Soul Anchor" UI, Core State Machine & Manual Studio**
  * **Phase 2 — Full Pompompurin Shell, Recall Ladder & Tactile Polish**
  * **Phase 2.5 — Visual & Mobile Polish**
* **Next Up:** **Phase 3 — Any-File Ingestion & Mandatory Free-Tier AI Pipeline** (not started yet)
* **Build & Lint Status:** `npm run build` (`tsc -b && vite build`) and `npm run lint` (`eslint .`) verified passing after final Phase 2.5 edits.

---

## 2. Tech Stack & Installed Packages (`package.json`)

| Category | Package | Installed Version | Notes |
| :--- | :--- | :--- | :--- |
| **UI Runtime** | `react`, `react-dom` | `^19.3.1` | React 19 with `react-jsx` transform |
| **Build & Tooling** | `vite`, `typescript` | `^8.4.0`, `~6.0.3` | Strict TS (`noUnusedLocals`, `erasableSyntaxOnly`, `verbatimModuleSyntax`) |
| **PWA** | `vite-plugin-pwa` | `^2.0.0` | Workbox SW generation (`registerSW.js`, `manifest.webmanifest`) |
| **Local Database** | `dexie`, `dexie-react-hooks` | `^4.4.7`, `^4.4.0` | Wired in Phase 1 (`src/db/schema.ts`, `src/db/dexie.ts`, `useLiveQuery`) |
| **Spaced Repetition** | `ts-fsrs` | `^6.0.1` | Wired in Phase 1 (`src/engine/fsrsScheduler.ts` + interval previews) |
| **AI & Validation** | `@google/genai`, `zod` | `^3.6.1`, `^4.6.7` | Installed; extraction pipeline to be wired in Phase 3 |

### Deferred Dependencies (Not Installed Yet)
* **Phase 3 (File Parsers):** `pdfjs-dist`, `mammoth`, `jszip`
* **Phase 4 (Cloud Sync):** `firebase`
* **Phase 5 (Native App):** `@capacitor/core`, `@capacitor/ios`, `@capacitor/android`, `@capacitor/haptics`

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

### Exact Exported Interfaces & Types (`src/db/schema.ts`)

```typescript
import type { State as FSRSState } from 'ts-fsrs'

export type CognitiveLevel = 'recall' | 'application' | 'comparison'

export type ExtractionLens =
  | 'exam_prep'
  | 'deep_mechanism'
  | 'syntax_procedures'

export type ReviewRating = 1 | 2 | 3 | 4

export type RenderMode = 'mcq' | 'cloze' | 'typed'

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

---

## 4. Architecture & Alignment Notes for Planner

* **Directory Path Alignment:** In `purinstudy_implementation_plan.md` (Section 8), parsers and UI components were sketched under `src/ingestion/parsers/` and `src/ui/components/`. Per Phase 0 instructions, the active canonical paths in the repo are **`src/parsers/`** and **`src/components/`** directly under `src/`. Subsequent phases should target these created directories.
* **Placeholder Assets:** `public/favicon.svg` and `src/assets/{hero.png,react.svg,vite.svg}` from the initial Vite template are still present on disk (unreferenced by `App.tsx`). Replace `public/favicon.svg` and add proper `192×192` / `512×512` PNG PWA icons alongside the 5-piece Purin SVG kit in `src/assets/purin/` during Phases 1–2.
* **Non-Negotiable Design Rules (`purinstudy_design_system.md`):**
  * No `bg-white`, `text-gray-*`, blurry shadows (`shadow-sm`/`shadow-md`), or raw Unicode emojis in core UI chrome.
  * Preserve `tokens.css` variables, `2px solid var(--border-ink-color)` outlines, hard-offset shadows, `prefers-reduced-motion` degradation, and zero layout shift (`CLS = 0`) bands.
* **Non-Negotiable $0 Cost AI Guardrails (`purinstudy_implementation_plan.md`):**
  * Strict `FreeTierModel` union (`"gemini-3.8-flash" | "gemini-3.5-flash-lite" | "gemini-4-hydrogen"`).
  * BYOK API key stored only in `localStorage` / Capacitor Preferences; never commit keys to Git or enable paid tools like Google Search Grounding.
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

### Phase 3 — Any-File Ingestion & Mandatory Free-Tier AI Pipeline
* **Client Parsers (`src/parsers/`):** Install `pdfjs-dist`, `mammoth`, `jszip`; implement PDF, DOCX, PPTX (`DOMParser`), TXT/MD/CSV, and multimodal image ingestion, plus Web Crypto `SHA-256` `CachedDocument` deduplication and semantic chunker (1,500–2,500 tokens with 2-line context headers).
* **AI Pipeline (`src/ai/`):** `modelRouter.ts`, `workerPool.ts` (`CONCURRENCY = 3` + `429` exponential backoff), `conceptExtractor.ts` (`@google/genai` `responseSchema` + Zod `safeParse()` validation + 1 auto-repair retry), live-streaming **Staging Drawer** with per-section retry, **Extraction Lens** selector (`exam_prep`, `deep_mechanism`, `syntax_procedures`), manual **"Enrich Card"** (`gemini-3.5-flash-lite`), and **Settings → AI Engine** (BYOK key + daily RPD quota tracker).

### Phase 4 — Mastery Modes & Background Cloud Sync
* **Feynman "Teach-Back" Mode (`src/ai/feynmanGrader.ts`):** Post-deck open explanation graded on **What you nailed**, **What you missed**, and **What you misstated**.
* **Weekly "Boss Rounds" (`src/ai/bossRoundGenerator.ts`):** Cross-topic scenario quiz synthesizing top 10 highest-`lapses` concepts.
* **Backup & Sync:** Optional Firebase Auth + Firestore non-blocking background sync and JSON deck export/import.

### Phase 5 — Native App Packaging (Capacitor)
* Wrap Vite `dist/` with `@capacitor/core`, `@capacitor/ios`, `@capacitor/android`, and `@capacitor/haptics`.
* Wire native Taptic Engine feedback, persistent native storage, iOS Share Sheet imports, and GitHub Actions workflows for `.ipa` / `.apk` builds.
