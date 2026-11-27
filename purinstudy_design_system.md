# PurinStudy — Design System & Anti-AI Visual Specification

> **Design Philosophy:** **Tactile Japanese Stationery.**
> PurinStudy should feel like a cozy café study desk—a Hobonichi Techo planner paired with thick custard index cards and a chubby Pompompurin companion. Every pixel must feel warm, elastic, and handcrafted, never like a generic yellow-tinted SaaS dashboard.

---

## 1. Strict Anti-AI / Anti-Template Guardrails

When building components (or instructing AI coding assistants in VS Code), these rules are **non-negotiable**:

| Rule | Strictly Banned (Generic AI Look) | Mandatory Standard (PurinStudy Soul) |
| :--- | :--- | :--- |
| **Backgrounds & Surfaces** | `bg-white`, `#FFFFFF`, `#F9FAFB`, flat solid screens | `var(--bg-canvas)` with `.bg-paper-grain` overlay; cards use `var(--surface-card)` |
| **Borders & Elevation** | Blurry gray shadows (`shadow-sm`, `shadow-md`, `rgba(0,0,0,0.1)`) | Crisp `2px solid var(--border-ink-color)` + hard offset shadows (`var(--shadow-hard-md)`) |
| **Typography** | `Inter`, `Roboto`, system sans-serif, `text-gray-*`, `#000000` | `Nunito` (display), `Plus Jakarta Sans` (body), `JetBrains Mono` (code), `var(--ink-primary)` |
| **Icons & Mascots** | Raw Unicode emojis (`🔥`, `✨`, `🍮`, `📚`) in core UI chrome; unstyled stock icons | Custom 5-piece SVG kit (`src/assets/purin/`) with unified `2.5px` rounded `#5C3A21` strokes |
| **Box Model** | Isolated rectangular cards floating in rigid grids | **"Paws Over the Border"**: Peeking Purin overlaps the top rim of the active flashcard |
| **Motion** | Linear or robotic `ease-in-out` fades | **"Pudding Physics"**: spring overshoot (`var(--ease-pudding)`) & tap squash-and-stretch |

### Visual Boundary: Warm Chrome vs. Clean Study Canvas
* **App Shell (Warm & Expressive):** Navigation bar, deck folders, caramel pudding meter, and Peeking Purin carry the playful character personality.
* **Flashcard Reading Face (Pure Focus):** Inside `.card-stationery`, keep the canvas completely clean (`var(--surface-card)`), zero background patterns, zero floating stickers, and high-contrast ink (`9.4:1` WCAG AAA in Day Mode).

---

## 2. Dual-Theme Palette System

PurinStudy ships with two first-class themes controlled via `data-theme="light"` (default) and `data-theme="dark"` on `<html>`.

### Day Mode: Custard Cream (Default)
Designed for bright daytime study with zero harsh white glare.
* **Canvas (`--bg-canvas`):** `#FFF9E6` (Warm Custard) + 2.5% warm paper grain overlay
* **Card Surface (`--surface-card`):** `#FFFDF7` (Crisp Vanilla Cardstock)
* **Primary Ink (`--ink-primary`):** `#5C3A21` (Beret Brown — softer than black, AAA contrast)
* **Tactile Outline (`--border-ink-color`):** `#5C3A21`
* **Hard Shadow (`--accent-chestnut`):** `#7B4B2A`
* **Primary Action (`--accent-purin`):** `#F6C445` (Golden Purin Yellow)

### Night Mode: Roasted Caramel
Designed for late-night cramming with minimal blue light while preserving cozy café warmth.
* **Canvas (`--bg-canvas`):** `#221812` (Dark Espresso Wood)
* **Card Surface (`--surface-card`):** `#2E2119` (Roasted Caramel)
* **Primary Ink (`--ink-primary`):** `#F4E8D1` (Warm Whipped Cream)
* **Tactile Outline (`--border-ink-color`):** `#6D4E3A` (Toasted Caramel — avoids harsh neon outlines)
* **Hard Shadow (`--accent-chestnut`):** `#140D09` (Deep Roast)
* **Primary Action (`--accent-purin`):** `#F6C445` (retains signature gold pop with `#3B2314` dark ink text)

### Semantic Feedback States (No Punitive Red)
* **Correct / Mastered (`--state-matcha`):** `#4E9A67` (Day) / `#63B57E` (Night)
* **Remediation / Pudding Break (`--state-apricot`):** `#D97724` (Day) / `#E88D3F` (Night) — replaces stressful red hearts with a calm, warm correction state.

---

## 3. Typography System

Load fonts via Google Fonts (or bundle `.woff2` locally in `public/fonts/` for 100% offline PWA rendering):

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Nunito:wght@700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
```

* **Display & Headings (`--font-display`):** `Nunito` — rounded letterforms mirror Pompompurin's soft silhouette. Used for deck titles, streak counters, buttons, and modal headers.
* **Study Prompts & Body (`--font-body`):** `Plus Jakarta Sans` — open counters and clean legibility for rapid reading of multi-line definitions and MCQ options.
* **Code, Syntax & Formulas (`--font-mono`):** `JetBrains Mono` — always rendered inside `var(--surface-code)` pill/block containers with `1px solid var(--border-subtle)`.

---

## 4. Geometry, Hard-Offset Shadows & "Paws Over the Border"

### Tactile Button & Card Physics
Every interactive button and primary card uses a **physical stamp press** model:
* **Resting:** `border: 2px solid var(--border-ink-color); box-shadow: var(--shadow-hard-md);`
* **Active / Pressed:** `transform: translateY(3px); box-shadow: var(--shadow-hard-pressed);`
* **Focus Visible (Keyboard):** `outline: 3px solid var(--accent-purin); outline-offset: 2px;`

### Peeking Purin Anchoring Rule
Never trap the mascot inside a circular avatar box. On the Active Recall Stage:
1. Give the flashcard wrapper `position: relative; margin-top: 38px;`.
2. Mount `peeking-purin.svg` at `position: absolute; top: -36px; left: 50%; transform: translateX(-50%); z-index: 10; pointer-events: none;`.
3. Split the SVG into two layers if animating: Purin's head/beret sits cleanly behind or flush with the top rim (`z-index: 5`), while his **two front paws overlap the card's `2px` top border** (`z-index: 12`).

---

## 5. "Pudding Physics" Motion Language

All animations reinforce spatial memory and tactile delight without delaying fast study sessions (`180ms–320ms` max).

| Interaction | Keyframe / Curve | Duration | Purpose |
| :--- | :--- | :--- | :--- |
| **Card Flip (Reveal)** | 3D `rotateY(180deg)` with `var(--ease-card-flip)` | `260ms` | Mimics flipping a physical index card |
| **Button / Pill Tap** | `@keyframes purin-squish` (`scale(1.03, 0.95)`) | `200ms` | Rubber-stamp / pudding bounce feel |
| **Card Entrance / Modal** | `@keyframes purin-pop-in` with `var(--ease-pudding)` | `280ms` | Gentle elastic settle |
| **Pudding Break (Miss)** | `@keyframes purin-shake-apricot` (`±6px`) | `300ms` | Calm tactile cue before expanding mnemonic |
| **Mastery Stamp (21d+)** | `@keyframes purin-beret-stamp` (`scale(1.35)` → `1`) | `320ms` | Celebrates FSRS stability milestone |

> **Accessibility:** When `@media (prefers-reduced-motion: reduce)` is active, all 3D flips, wobbles, and shakes automatically degrade to clean `150ms` opacity transitions.

---

## 6. Custom 5-Piece SVG Asset Specification (`src/assets/purin/`)

All custom illustrations must share identical line weight and styling so the app feels illustrated by one artist:
* **Stroke:** `2.5px`, `stroke="#5C3A21"` (or `currentColor` mapped to `--ink-stroke`), `stroke-linecap="round"`, `stroke-linejoin="round"`.
* **Fills:** Warm pastel custard (`#FDE49B`), beret chestnut (`#7B4B2A`), blush apricot (`#F4A28C`), matcha leaf (`#63B57E`).

1. **`peeking-purin.svg`** — 4 expression variants swapped by session state:
   * `focused` (holding mini pencil)
   * `streak` (beret lifted slightly + subtle sparkle lines for 5+ combo)
   * `pudding-break` (cozy teacup / gentle nod during remediation)
   * `celebrate` (holding caramel pudding cup on deck completion)
2. **`pudding-meter.svg`** — Caramel pudding cup icon anchored to the right end of the session progress bar; wobbles via `purin-wobble` on each correct recall.
3. **`sleeping-purin-muffin.svg`** — Purin napping beside Muffin the hamster; displayed on empty decks and when daily due reviews reach `0`.
4. **`beret-stamp.svg`** — Circular stationery ink stamp featuring Purin's beret; applied to concepts once FSRS `stability >= 21` days.
5. **`nav-icons/`** — 4 chubby `24×24` custom icons (`study.svg`, `decks.svg`, `studio.svg`, `stats.svg`).

---

## 7. Cross-Device Ergonomics & Zero Layout Shift (CLS = 0)

* **Mobile-First Baseline (`390×844` iPhone 13):**
  * App shell uses `min-height: 100dvh;` with `padding-top: env(safe-area-inset-top)` and `padding-bottom: env(safe-area-inset-bottom)`.
  * Rating dock (`Again`, `Hard`, `Good`, `Easy`) is pinned to the bottom thumb zone with minimum `48px` tap targets.
* **Desktop Study Stage (`>= 768px`):**
  * Centers the Active Recall Stage at `max-width: 640px` while displaying subtle keyboard keycap hints (`Space`, `1`–`4`, `E`) in `--font-mono`.
* **Zero Layout Shift Guarantee:**
  * Reserve fixed vertical height bands for the **Top Chrome (`56px`)**, **Card Stage (`flex: 1`, `min-height: 360px`)**, and **Bottom Action Dock (`96px`)** so rating buttons never jump underneath the user's thumb when flipping a card or opening a Pudding Break drawer.

---

## 8. Cozy Microcopy Voice Guide

Keep all system labels short, encouraging, and warm—never robotic:

* **Empty Deck:** *"Purin & Muffin are waiting! Drop your notes to cook up a study deck."*
* **AI Extracting PDF:** *"Purin is nibbling through pages 1–4 and taking notes..."*
* **Missed Card (Remediation):** *"Pudding break! Let's see why this works—we'll try again in 3 cards."*
* **All Daily Reviews Cleared:** *"Nap time! You cleared today's stack. Streak +1."*
* **API Rate Limit (`429`):** *"Purin needs a quick 15-second breather before reading the next pages..."*