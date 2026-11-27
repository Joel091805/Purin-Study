# PurinStudy — Master Implementation Plan

> **Vision:** A local-first, active-recall and spaced-repetition study application inspired by Gizmo—upgraded with **unlimited hearts**, a **mandatory AI file-to-concept compiler**, a handcrafted **Pompompurin Tactile Japanese Stationery** aesthetic, and **dual-target Web/PWA + Native App** delivery at **$0 recurring cost**.

---

## 1. Product Philosophy & Core Differentiators

1. **Spaced-Repetition State Machine, Not Static Flashcards:** Every study item is stored as an atomic `Concept` object and dynamically rendered into Multiple Choice, Cloze Deletion, or Cold Typed Recall based on the learner's current mastery level.
2. **Unlimited Hearts → Flow-State Remediation ("Pudding Break"):** Mistakes never lock out or punish the user. Missing a card surfaces an intuitive mnemonic (`remediationNote`), re-queues the card 3–4 slots later in the active session as a scaffolded prompt, and requires one clean, unassisted recall before session completion.
3. **Mandatory AI Quality Gate for Files:** Raw PDF/slide heuristics produce shallow trivia. All uploaded files flow through a semantic chunker and a strict Zod-validated Gemini pipeline to guarantee exam-grade questions, plausible distractors, and remediation hints.
4. **Handcrafted Soul Over Generic UI:** Built around a strict **Tactile Japanese Stationery** design system (`tokens.css` + custom SVGs + "Pudding Physics" motion) with explicit rules preventing generic AI/SaaS template bloat.
5. **One Codebase, Every Device:** Ships on Day 1 as a **Web App & Installable PWA** (`vite-plugin-pwa`) and wraps cleanly into a **Native iOS/Android App** via **Capacitor** (`@capacitor/core`) without rewriting UI code.

---

## 2. System Architecture & Tech Stack

### High-Level Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    PurinStudy Client (TypeScript + Vite)                │
├──────────────────────────────┬──────────────────────────────────────────┤
│   Pompompurin UI Layer       │   Platform Abstraction (src/platform/)   │
│   - Tactile Stationery CSS   │   - Web/PWA: Dexie + Web Audio + Persist │
│   - 390×844 Mobile-First     │   - Native: Capacitor Haptics + SQLite   │
│   - 640px Desktop Stage      │   - Safe-Area Viewport Insets (100dvh)   │
├──────────────────────────────┼──────────────────────────────────────────┤
│   Core Learning Engine       │   Unified Ingestion & AI Pipeline        │
│   - ts-fsrs Scheduler        │   - Manual Form / Bulk Paste (Offline)   │
│   - Progressive Recall Ladder│   - Client Parsers (PDF/DOCX/PPTX/Img)   │
│   - Remediation Queue        │   - SHA-256 Cache + Semantic Chunker     │
│   - Feynman & Boss Modes     │   - 3-Worker @google/genai + Zod Pool    │
├──────────────────────────────┴──────────────────────────────────────────┤
│   Local-First Persistence: IndexedDB (Dexie.js)                         │
│   Async Background Cloud Sync: Firebase Auth + Firestore                │
└─────────────────────────────────────────────────────────────────────────┘
```

### Technology Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Framework & Build** | TypeScript + Preact (or React) + Vite | Fast HMR, strict type safety, lightweight bundle for mobile PWAs. |
| **Spaced Repetition** | `ts-fsrs` | Modern Free Spaced Repetition Scheduler (Stability, Difficulty, Retrievability) outperforming legacy SM-2. |
| **Local Database** | Dexie.js (IndexedDB) | `<5ms` offline reads/writes; zero spinner fatigue during active recall. |
| **Cloud Sync** | Firebase (Auth + Firestore) | Asynchronous cross-device sync (Desktop ↔ iPhone) without blocking local sessions. |
| **AI SDK & Validation** | `@google/genai` + `zod` | Official Gemini SDK with token-level `responseSchema` + runtime Zod domain checks. |
| **Client File Parsers** | `pdfjs-dist`, `mammoth`, `jszip` | 100% browser-side extraction for PDF, DOCX, PPTX, MD, TXT, CSV ($0 server compute). |
| **Web / Mobile Packaging** | `vite-plugin-pwa` + `@capacitor/core` | Instant PWA deployment + seamless upgrade path to native `.ipa` / `.apk`. |

---

## 3. Core Learning Engine & Data Schemas

### 3.1 Progressive Recall Ladder
As a concept's FSRS `stability` score increases, the card renderer automatically escalates cognitive demand:
* **Level 1 — New (`state: New` / `stability < 2d`):** Recognition (**Multiple Choice** using `plausibleDistractors`).
* **Level 2 — Familiar (`2d <= stability < 10d`):** Guided Recall (**Cloze Deletion** using `clozeSentence`).
* **Level 3 — Strong (`stability >= 10d`):** Cold Recall (**Typed Short Answer** with normalized fuzzy/semantic matching).

### 3.2 Beyond-Gizmo Mastery Modes
* **Session Remediation Queue ("Pudding Break"):** Missed cards increment `sessionLapses`, expand the `remediationNote`, and re-insert at `currentIndex + 3` in the active queue.
* **Feynman "Teach-Back" Mode:** Post-deck prompt asking the user to explain a core concept in their own words. Graded by `gemini-3.8-flash` against a strict 3-part rubric: **What you nailed**, **What you missed**, and **What you misstated**.
* **Mistake-Driven "Boss Rounds":** Weekly or end-of-module synthesis quiz pulling the user's top 10 highest-`lapses` concepts and weaving them into cross-topic scenario questions.

### 3.3 TypeScript & Dexie Schemas (`src/db/schema.ts`)

```typescript
import type { State as FSRSState } from "ts-fsrs";

export type CognitiveLevel = "recall" | "application" | "comparison";
export type ExtractionLens = "exam_prep" | "deep_mechanism" | "syntax_procedures";

export interface Deck {
  id: string;
  title: string;
  subjectTag: string;
  colorAccent: string;
  createdAt: number;
  updatedAt: number;
}

export interface Concept {
  id: string;
  deckId: string;
  sourceDocHash?: string; // Links back to CachedDocument if AI-extracted

  // Atomic Learning Content
  coreTerm: string;
  questionPrompt: string;
  idealAnswer: string;
  clozeSentence: string;           // Must contain {{c1::target}}
  plausibleDistractors: string[];  // 3 realistic misconceptions for MCQ
  remediationNote: string;         // 1-2 sentence hint shown on miss
  cognitiveLevel: CognitiveLevel;
  tags: string[];

  // ts-fsrs Scheduling State
  due: number;                     // Unix timestamp (ms)
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: FSRSState;                // 0: New, 1: Learning, 2: Review, 3: Relearning
  last_review?: number;

  createdAt: number;
  updatedAt: number;
}

export interface ReviewLog {
  id: string;
  conceptId: string;
  deckId: string;
  rating: 1 | 2 | 3 | 4;           // 1: Again, 2: Hard, 3: Good, 4: Easy
  renderMode: "mcq" | "cloze" | "typed";
  responseTimeMs: number;
  reviewedAt: number;
}

export interface CachedDocument {
  sha256: string;                  // Primary key from crypto.subtle.digest
  fileName: string;
  mimeType: string;
  extractedSections: Array<{
    sectionLabel: string;
    text: string;
  }>;
  cachedAt: number;
}
```

---

## 4. Unified Ingestion Pipeline (Manual + Mandatory AI)

All inputs normalize into `Concept[]` and pass through a **Staging Drawer** for user review before committing to Dexie.

```text
[Manual Form / Bulk Paste] ─────────────────────────────▶ Staging Drawer ─▶ Dexie
                                                                ▲
[PDF / DOCX / PPTX / Image] ─▶ Client Parser ─▶ SHA-256 Cache ──┤
                                                     │          │
                                             Semantic Chunker   │
                                                     │          │
                                          3-Worker Gemini + Zod ┘
```

### 4.1 Manual Authoring (Instant & Offline)
1. **Quick Card Form:** Fields for Front/Prompt, Ideal Answer, optional Cloze, and Remediation Hint. Supports `Ctrl/Cmd + Enter` to save and focus the next card, plus a text-selection shortcut to wrap highlighted words in `{{c1::word}}`. Includes an optional **"Enrich Card"** button (`gemini-3.5-flash-lite`) to auto-generate 3 distractors and a mnemonic.
2. **Bulk Text / Markdown Paste:** Parses line-by-line pairs (`Term :: Definition`, `Q: ... A: ...`, or tab-separated rows).
3. **Inline Mid-Session Editor:** Pressing `E` (or tapping the pencil icon) during review edits a card in place without breaking the active queue.

### 4.2 Client-Side Multi-Format File Parsers
| Format | Library / Method | Extraction Strategy |
| :--- | :--- | :--- |
| **PDF (`.pdf`)** | `pdfjs-dist` | Page-by-page extraction; groups every 3–4 pages into a semantic chunk. |
| **Word (`.docx`)** | `mammoth` | Converts to clean semantic HTML/Markdown preserving headings (`#`/`##`) and bold terms. |
| **PowerPoint (`.pptx`)** | `jszip` + `DOMParser` | Unzips `ppt/slides/slide*.xml`, extracts `<a:t>` nodes, batches every 5 slides. |
| **Text / Notes (`.txt`, `.md`, `.csv`)** | Native `FileReader` | Splits on top-level Markdown headings or structured delimiters. |
| **Images / Slide Photos (`.png`, `.jpg`, `.webp`)** | Native Multimodal (`inlineData`) | Sent directly to `gemini-3.8-flash` to read diagrams, ERDs, tables, and formulas without brittle client OCR. |

### 4.3 Mandatory AI Concept Extractor (5 Stages)
1. **Local Extraction & `SHA-256` Cache:** Hash extracted text via `crypto.subtle.digest("SHA-256")` and store in `CachedDocument`. Re-running extraction with a different **Extraction Lens** skips re-parsing.
2. **Semantic Chunking + Context Header:** Keep chunks between **1,500–2,500 tokens**. Prepend a 2-line context header (`Document: <fileName> | Section: <sectionLabel>`) so every generated question is standalone and unambiguous.
3. **Pre-Upload Extraction Lens:**
   * `exam_prep`: High-yield definitions, edge cases, comparisons, and testable rules.
   * `deep_mechanism`: Cause-and-effect, system interactions, and failure modes.
   * `syntax_procedures`: Exact commands, step sequences, syntax rules, and formulas.
4. **3-Worker Concurrency Pool:** Runs up to `CONCURRENCY = 3` chunk requests in parallel.
5. **Two-Layer Schema Validation & Fault Isolation:**
   * **Layer 1 (Token-Level):** Gemini `responseMimeType: "application/json"` with a flat `responseSchema`.
   * **Layer 2 (Domain-Level):** Zod `safeParse()` verifying `{{c1::...}}` presence in `clozeSentence` and ensuring 3 distinct, non-duplicate `plausibleDistractors`.
   * **Live Streaming & Retry:** Validated chunks stream immediately into the Staging Drawer. Failed chunks get 1 automatic repair retry; if still invalid, other chunks remain intact with a single-section **"Retry Section"** button.

---

## 5. $0 Cost Guarantee & Free-Tier AI Guardrails

### 5.1 Free-Tier Model Router (`src/ai/modelRouter.ts`)
Paid-only models (such as `gemini-4-argon`) are **strictly excluded** from the default model union type:

```typescript
export type FreeTierModel =
  | "gemini-3.8-flash"
  | "gemini-3.5-flash-lite"
  | "gemini-4-hydrogen";

export const TASK_MODEL_MAP = {
  fileExtraction: "gemini-3.8-flash",
  feynmanGrading: "gemini-3.8-flash",
  bossRoundSynthesis: "gemini-3.8-flash", // Alternative: "gemini-4-hydrogen"
  manualCardEnrich: "gemini-3.5-flash-lite",
} as const satisfies Record<string, FreeTierModel>;
```

### 5.2 Hard $0 Account & Code Safeguards
* **Dedicated Unbilled Google AI Studio Project:** Generate the API key in a standalone Google AI Studio project with **no Cloud Billing account linked** (Tier must read **Free**). Exceeding limits returns `429 RESOURCE_EXHAUSTED` rather than incurring charges.
* **BYOK Local Storage Only:** Users enter their own API key in **Settings → AI Engine**, stored only in browser `localStorage` / Capacitor Preferences. Never commit `VITE_GEMINI_API_KEY` to Git or bake keys into public builds.
* **No Paid Tools:** Omit the `tools` array completely (never enable Google Search Grounding).
* **Token & Quota Guardrails:** Cap `maxOutputTokens: 2048` per chunk, track daily request counts (RPD resets midnight Pacific Time) in `localStorage`, and handle `429` responses with exponential backoff (e.g., 15s wait + jitter).

---

## 6. Pompompurin Design System ("Tactile Japanese Stationery")

### 6.1 Color Tokens (`src/styles/tokens.css`)

| Semantic Token | Day Mode (Custard) | Night Mode (Roasted Caramel) | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#FFF9E6` | `#221812` | Primary app background (+ 2–3% subtle paper grain overlay) |
| `--surface-card` | `#FFFDF7` | `#2E2119` | Active flashcard face, modals, input containers |
| `--border-subtle` | `#E6CFA8` | `#4A3528` | Secondary dividers and deck folder tabs |
| `--ink-primary` | `#5C3A21` | `#F4E8D1` | Primary text, headings, and `2px` tactile outlines |
| `--accent-purin` | `#F6C445` | `#F6C445` | Primary CTA buttons, progress fill, active indicators |
| `--accent-chestnut` | `#7B4B2A` | `#140D09` | Hard offset button/card shadows (`0 4px 0 var(--accent-chestnut)`) |
| `--state-matcha` | `#4E9A67` | `#63B57E` | Correct recall feedback & mastered FSRS stability |
| `--state-apricot` | `#D97724` | `#E88D3F` | Pudding Break remediation state (replaces punitive red) |

### 6.2 Typography
* **Display & Headings:** `Nunito` or `Quicksand` (soft rounded terminals echoing Purin's silhouette).
* **Body & Flashcard Prompts:** `Plus Jakarta Sans` (crisp legibility for dense study prompts).
* **Code & Formulas:** `JetBrains Mono` inside toasted-cream (`#F5EDD6` / `#3A2A20`) blocks.

### 6.3 Anti-AI / "Soul" Rules (Mandatory for All UI Code)
1. **Break the Box Model:** Anchor a custom SVG of **Peeking Purin** overlapping the top rim of the active flashcard (`position: absolute; top: -34px`) with paws resting over the card border.
2. **Tactile Ink Borders & Hard Shadows:** Replace generic blurry drop-shadows with crisp `2px solid var(--ink-primary)` outlines and hard offset shadows (`box-shadow: 0 4px 0 var(--accent-chestnut)`). On press: `transform: translateY(3px); box-shadow: 0 1px 0 var(--accent-chestnut)`.
3. **Banned Generic Utilities:** Never use `bg-white`, `text-gray-*`, `shadow-sm`, `shadow-md`, or raw Unicode emojis (`🔥`, `✨`, `🍮`) in core UI chrome.
4. **"Pudding Physics" Motion:** Use spring overshoot (`cubic-bezier(0.34, 1.56, 0.64, 1)`) for entrances and tap squash-and-stretch (`scale(1.03, 0.95)` → `scale(1, 1)`). Card flips run in `260ms` (3D Y-axis). Respect `prefers-reduced-motion`.
5. **Zero Layout Shift (CLS = 0):** Reserve fixed height regions for prompts, answers, and the bottom rating dock so buttons never jump under the user's thumb.
6. **5-Piece Custom SVG Asset Kit (`src/assets/purin/`):** Unified `2.5px` `#5C3A21` strokes with `stroke-linecap="round"`:
   * `peeking-purin.svg` (flashcard top rim)
   * `pudding-meter.svg` (caramel progress indicator)
   * `sleeping-purin-muffin.svg` (empty decks & daily completion)
   * `beret-stamp.svg` (mastered concept badge when `stability >= 21d`)
   * `nav-icons/` (4 chubby custom icons: Study, Decks, Studio, Stats)

### 6.4 Cozy Microcopy Standard
* **Empty Deck:** *"Purin & Muffin are waiting! Drop your notes to cook up a study deck."*
* **AI Processing:** *"Purin is nibbling through pages 1–4 and taking notes..."*
* **Missed Card:** *"Pudding break! Let's look at why this works—we'll try again in 3 cards."*
* **Session Complete:** *"Nap time! You cleared today's stack. Streak +1."*

### 6.5 Cross-Device Ergonomics & Audio/Haptics
* **Mobile (`390×844` baseline):** `min-height: 100dvh`, `env(safe-area-inset-top/bottom)` padding, and bottom thumb-zone rating dock (`Again`, `Hard`, `Good`, `Easy`).
* **Desktop (`max-width: 640px` centered stage):** Full keyboard navigation (`Space` to reveal, `1–4` to rate, `E` to quick-edit, `Ctrl+Enter` to save card).
* **Sensory Feedback:** Synthesized Web Audio API chimes (soft paper slide, warm marimba interval, muted wooden tap) with a global mute toggle; upgraded to native iPhone Taptic Engine via `@capacitor/haptics` on native builds.

---

## 7. Dual-Target Distribution (Web/PWA + Native App)

| Target | Implementation | Key Guardrails |
| :--- | :--- | :--- |
| **Web & Desktop PWA** | `vite-plugin-pwa` (Workbox precaching, `display: standalone`) hosted on GitHub Pages / Cloudflare Pages | Call `navigator.storage.persist()` on startup + async Firestore sync to prevent iOS Safari 7-day IndexedDB eviction. |
| **Native iOS / Android** | `@capacitor/core` wrapping Vite `dist/` (`npx cap sync`) | Isolate OS APIs inside `src/platform/` (`haptics.ts`, `storage.ts`, `shareTarget.ts`). Build `.ipa` from Windows via GitHub Actions macOS runners (sideload via SideStore/AltStore for $0). |

---

## 8. Repository Folder Structure

```text
purin-study/
├── docs/
│   ├── IMPLEMENTATION_PLAN.md      # This master specification
│   └── DESIGN_SYSTEM.md            # Anti-AI rules, tokens, SVG specs
├── public/
│   └── icons/                      # PWA & Capacitor app icons
├── src/
│   ├── assets/
│   │   └── purin/                  # Custom 5-piece SVG kit + paper grain
│   ├── styles/
│   │   ├── tokens.css              # Day Custard & Night Roasted Caramel vars
│   │   ├── primitives.css          # .card-stationery, .btn-pudding, .pill-caramel
│   │   └── animations.css          # Pudding physics & 3D flip keyframes
│   ├── db/
│   │   ├── schema.ts               # Deck, Concept, ReviewLog, CachedDocument
│   │   └── dexie.ts                # IndexedDB setup & queries
│   ├── engine/
│   │   ├── fsrsScheduler.ts        # ts-fsrs wrapper & interval previews
│   │   ├── sessionQueue.ts         # Active queue + Pudding Break remediation
│   │   └── recallLadder.ts         # Stability -> MCQ / Cloze / Typed router
│   ├── ingestion/
│   │   ├── parsers/                # pdfParser.ts, docxParser.ts, pptxParser.ts, textParser.ts
│   │   ├── documentCache.ts        # Web Crypto SHA-256 caching
│   │   └── semanticChunker.ts      # Page/slide/heading chunker + headers
│   ├── ai/
│   │   ├── modelRouter.ts          # FreeTierModel strict allowlist
│   │   ├── conceptExtractor.ts     # @google/genai + responseSchema + Zod
│   │   ├── workerPool.ts           # 3-worker async queue + 429 backoff
│   │   ├── feynmanGrader.ts        # 3-part Teach-Back rubric evaluator
│   │   └── bossRoundGenerator.ts   # Cross-topic lapse synthesis quiz
│   ├── platform/
│   │   ├── haptics.ts              # Capacitor Haptics <-> Web Audio fallback
│   │   ├── audio.ts                # Synthesized Web Audio API chimes
│   │   └── storagePersist.ts       # navigator.storage.persist() / native bridge
│   ├── sync/
│   │   └── firebaseSync.ts         # Background Auth + Firestore sync
│   └── ui/
│       ├── components/             # ActiveCard, PeekingPurin, RatingDock, StagingDrawer
│       └── screens/                # StudyHub, ReviewStage, DeckStudio, Settings
├── capacitor.config.ts
├── vite.config.ts
└── package.json
```

---

## 9. Phased Execution Roadmap

### Phase 0 — Foundation & Design Tokens
* Initialize Vite + TypeScript + `vite-plugin-pwa` project and repository structure.
* Author `DESIGN_SYSTEM.md`, `tokens.css` (Day Custard + Night Roasted Caramel), `primitives.css`, and `animations.css`.
* Place custom SVG assets inside `src/assets/purin/`.
* **Exit Criteria:** Clean local dev build serving the themed shell with verified typography, paper grain, and safe-area viewport framing.

### Phase 1 — "Soul Anchor" UI, Core State Machine & Manual Studio
* **Build the Soul Anchor First:** Implement the Active Recall Card component at 100% visual fidelity (Peeking Purin SVG over top border, 3D flip, squishy hard-shadow rating dock) before building any other screen.
* Wire up Dexie (`src/db/dexie.ts`), `ts-fsrs` (`fsrsScheduler.ts`), and the infinite-hearts **Remediation Queue** (`sessionQueue.ts`).
* Build **Deck Studio (Manual Modes):** Quick Card Form (`Ctrl+Enter`, `{{c1::cloze}}` wrapper), Bulk Paste parser, and inline mid-session editor (`E`).
* **Exit Criteria:** Can manually create a deck, study it with 3D flips and Pudding Break remediation, and persist FSRS intervals offline in IndexedDB.

### Phase 2 — Full Pompompurin Shell, Recall Ladder & Tactile Polish
* Build the **Study Hub** with tabbed custard folder decks, due-card badges, and the wobbling caramel pudding progress bar.
* Implement the **Progressive Recall Ladder** renderers: MCQ choice pills, Cloze amber-pill blanks, and Typed Recall with fuzzy matching.
* Add Day/Night theme toggle, Web Audio API synthesized chimes (with mute toggle), and full desktop keyboard bindings (`Space`, `1–4`, `E`).
* **Exit Criteria:** End-to-end manual study experience feels cohesive, responsive, and zero-CLS on both iPhone 13 Safari and Desktop Chrome.

### Phase 3 — Any-File Ingestion & Mandatory Free-Tier AI Pipeline
* Implement client-side parsers (`pdfjs-dist`, `mammoth`, `jszip` PPTX, `FileReader`, multimodal image handler) and `SHA-256` caching.
* Build the **Semantic Chunker**, **Extraction Lens** selector (`exam_prep`, `deep_mechanism`, `syntax_procedures`), and **3-Worker Concurrency Pool**.
* Wire `@google/genai` (`gemini-3.8-flash` & `gemini-3.5-flash-lite`) with `responseSchema` + Zod validation, `429` exponential backoff, and live streaming into the **Staging Drawer**.
* Add **Settings → AI Engine** (BYOK `localStorage` key input + daily quota tracker) and the manual **"Enrich Card"** button.
* **Exit Criteria:** Dropping a 20-page PDF or PPTX streams exam-grade MCQ/Cloze/Remediation cards into the Staging Drawer on a $0 free-tier API key with isolated chunk retries.

### Phase 4 — Mastery Modes & Background Cloud Sync
* Implement **Feynman "Teach-Back" Mode** (3-part AI rubric grading after deck sessions).
* Implement **Weekly "Boss Rounds"** synthesizing the top 10 highest-lapse concepts into scenario questions.
* Add optional **Firebase Auth + Firestore** background sync and JSON deck export/import backups.
* **Exit Criteria:** Seamless cross-device sync between Desktop and iPhone with full active-generation mastery modes.

### Phase 5 — Native App Packaging (Capacitor)
* Initialize `@capacitor/core`, `@capacitor/ios`, `@capacitor/android`, and `@capacitor/haptics`.
* Connect `src/platform/haptics.ts` to native Taptic Engine feedback and wire native storage + iOS Share Sheet file imports.
* Configure GitHub Actions workflow to build `.apk` and `.ipa` artifacts directly from the Vite `dist/` output.
* **Exit Criteria:** Installable native app running the exact same codebase with native haptics and permanent offline storage.