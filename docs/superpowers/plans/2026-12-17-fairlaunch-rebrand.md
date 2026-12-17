# Black-and-red rebrand implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move PeopleNIT SMS from the orange brand to ink black and red (`#0a0a0a` / `#e5241d`), FairLaunch style, across the whole app and a rebuilt front page.

**Architecture:**
- The app recolours mostly through central tokens in `theme.css`. `primary-*` becomes an ink scale, `accent-*` becomes neutral, and a new `brand-*` scale holds the red.
- Shared button and card styles in `index.css` get the new shapes and hover behaviour.
- A guard script fails the build check whenever an old orange value is left in PeopleNIT chrome.
- The front page is restyled through its kit tokens, then its sections are rebuilt.

**Tech Stack:** React, Vite, Tailwind v4 (`@theme` in CSS), framer-motion, lucide-react, Fontshare fonts by CSS `@import`.

**Spec:** `docs/superpowers/specs/2026-12-17-fairlaunch-rebrand-design.md`

## Global Constraints

- **Ink scale:** primary 600 = `#0a0a0a`, 700 = `#262626`.
- **Red:** brand 500 = `#e5241d`, 600 = `#d11f18`.
- **Front-page palette:** surface `#f3f3f3`, secondary text `#5c5c5c`.
- **Danger** keeps `#dc2626` and always comes with an icon or label.
- **Red is rare:** logo, sidebar active marker, chart series 1, and the single main call to action on the front page.
- **School colours untouched:** `site/modules/fieldControls.tsx` fallback, print-design defaults and their test, ID-card `primaryColor`.
- **Fonts:**
  - Clash Display (headings) and General Sans (body), loaded via `@import url('https://api.fontshare.com/v2/css?f[]=clash-display@500,600&f[]=general-sans@400,500,600&display=swap')`.
  - Bangla stays on Hind Siliguri (app) and Anek Bangla / Hind Siliguri (front page).
- **Buttons:**
  - Pill shape, 200ms transition of `background-color, border-color, color, transform, box-shadow`.
  - Press scales to 0.97.
  - Focus ring: 2px ink with offset.
  - No glow, no bounce. Reduced motion turns movement off.
- **No invented facts.** Big numbers from the demo school carry the caption "From the demo school".
- **Language:** every new UI string is in English and Bangla (`frontend/src/i18n/bn.landing.ts` or `bn.ts`).
- **Checks for each task:**
  - `cd frontend && npx tsc --noEmit` exits 0.
  - `npx vite build` succeeds.
- **Git:** never push.

## Review Focus

1. **Dark mode primary buttons.** Ink buttons on a dark canvas must turn off-white with ink text. Check the dashboard in dark mode.
2. **Bangla glyphs under the new fonts.** Clash Display and General Sans have no Bangla glyphs, so Bangla text must fall through to the Bangla font. Check the front page and the sidebar in Bangla.
3. **Danger vs brand red side by side.** A Delete button next to a brand element must still read as danger (it has an icon or label). Check the fees approvals list.
4. **Selected and active states that used `primary-50` tints** (chips, tabs, selected rows) must still be visibly selected once they turn grey. Check the students filters and settings tabs.
5. **390px front page.** The bigger display headline must not cause sideways scroll in English or Bangla.

Each of these is checked in Task 6's visual pass. Item 2 is also checked in Task 4.

---

### Task 1: Brand guard script (the failing test)

**Files:**
- Create: `scripts/check-brand.cjs`

**Interfaces:**
- Produces: `node scripts/check-brand.cjs`. It exits 1 and lists `file:line` for each hit; it exits 0 when clean.

- [ ] **Step 1: Write the script.**
  - It walks `frontend/src` (`.ts`, `.tsx`, `.css`).
  - It matches, case-insensitively, `#f57722|#c2550a|#a3460b|#fb8d45|#ffb27a|#ff9d2a|245 119 34|orange-\d`.
  - It skips this allow-list:
    - `site/modules/fieldControls.tsx`
    - `pages/settings/print/`
    - `pages/hifz/__tests__/`
    - `pages/fees/dues/dues.logic.ts` (comment only; update the comment's wording in Task 3)
    - `pages/idcards/`
- [ ] **Step 2:** Run `node scripts/check-brand.cjs`. Expected: FAIL, listing about 30 files.
- [ ] **Step 3: Commit:** `chore(brand): guard script for old orange values`.

### Task 2: Tokens, fonts, buttons, cards and logo (whole app)

**Files:**
- Modify:
  - `frontend/src/styles/theme.css`
  - `frontend/src/styles/index.css`
  - `frontend/src/components/common/LogoMark.tsx`
  - `frontend/src/components/ui/Button.tsx`
  - `frontend/src/lib/chartTheme.ts`

**Interfaces:**
- Produces:
  - Tailwind classes `brand-50…950` and `bg-brand`.
  - CSS classes `.btn-brand` and `.font-display` (Clash Display stack).
  - Updated `--chart-1…6`.
  - `<Button variant="brand">` in `Button.tsx`.

- [ ] **Step 1: `theme.css` scales.**
  - `primary-*` uses the ink scale from the spec: 50 `#f6f6f6` … 600 `#0a0a0a`, 700 `#262626`, 950 `#050505`.
  - `accent-*` uses the same neutral values.
  - Add `brand-*`:
    - 50 `#fef2f2`, 100 `#fde3e2`, 200 `#fbcbc9`, 300 `#f6a3a0`, 400 `#ee6a65`
    - 500 `#e5241d`, 600 `#d11f18`, 700 `#ae1a14`, 800 `#8f1915`, 900 `#771a17`, 950 `#410906`
  - `--color-brand: #e5241d`.
  - Rewrite the header comment for the new rules.
- [ ] **Step 2: `theme.css` other tokens.**
  - Fonts:
    - `--font-sans: 'General Sans','Hind Siliguri',ui-sans-serif,system-ui,sans-serif`
    - `--font-display: 'Clash Display','Hind Siliguri',…`
  - Light theme:
    - `--bg-sidebar: #0a0a0a`
    - `--bg-sidebar-active: rgb(255 255 255 / 0.08)`
    - `--fg-sidebar-active: #ffffff`
    - `--fg-link: #0a0a0a`
    - `--ring: #0a0a0a`
  - Charts: `--chart-1: #e5241d`, `--chart-2: #67ADED`, `--chart-3: #3a3a3a`, `--chart-4: #0E9F6E`, `--chart-5: #8a8a8a`, `--chart-6: #ae1a14`.
  - Dark theme (`.dark`):
    - `--ring: #f3f3f3`
    - lift `--color-primary-300`/`400`/`500` to `#d4d4d4`/`#bdbdbd`/`#a3a3a3`
  - `pulse-glow` keyframes use `229 36 29`.
- [ ] **Step 3: `index.css` fonts.** Replace the Inter part of the Google Fonts import (keep Hind Siliguri) and add the Fontshare `@import` above `@import "tailwindcss"`. Apply `font-family: var(--font-display)` to `h1` and `.font-display`.
- [ ] **Step 4: `index.css` buttons.**
  - `.btn-base`:
    - `rounded-full`
    - `transition-[background-color,border-color,color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]`
    - `active:scale-[0.97]`
    - `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600`
    - `motion-reduce:active:scale-100`
    - Remove `active:translate-y-px`.
  - `.btn-primary`: `bg-primary-600 hover:bg-primary-700 text-white`.
  - `.dark .btn-primary`: `bg-[#f3f3f3] text-[#0a0a0a] hover:bg-white`.
  - New `.btn-brand`: `bg-brand-500 hover:bg-brand-600 text-white`.
  - `.btn-secondary`: white, `border-slate-200`, with `hover:border-primary-600 hover:bg-primary-50`.
  - `.btn-ghost`: transparent, with `hover:bg-slate-100`.
  - `.btn-danger` and `.btn-danger-soft` keep `red-*` colours with the pill shape.
- [ ] **Step 5: `index.css` other classes.**
  - `.card` and `.card-hover`: `rounded-xl` becomes `rounded-2xl`.
  - `.badge-primary`: neutral.
  - `.link`: `text-primary-600 hover:text-brand-600`.
  - `::selection` and `.glow-primary`: use `229 36 29`.
- [ ] **Step 6: Sidebar.** Find its active marker in `frontend/src/components/Layout/Sidebar.tsx` and make it `bg-brand-500` (a 3px bar). Replace its other orange values with tokens.
- [ ] **Step 7: Logo and Button.**
  - `LogoMark.tsx`: flat `#e5241d` rect, white bars, remove the gradient and `useId`.
  - `Button.tsx`: add the `brand` variant mapping to `.btn-brand` and fix its doc comment.
  - `chartTheme.ts`: set the fallback to the Step 2 chart values.
- [ ] **Step 8: Checks.** `npx tsc --noEmit` and `npx vite build` pass.
- [ ] **Step 9: Commit:** `feat(brand): ink + red tokens, pill buttons, new fonts, red logo`.

### Task 3: Hand-fix hard-coded orange in app chrome

**Files:**
- Modify the files `node scripts/check-brand.cjs` lists outside `pages/public/landing/`, including:
  - `components/common/{DocumentsPanel,FileUpload,FileUrlField,SupportBanner}.tsx`
  - `components/datatools/*`
  - `components/properties/*`
  - `pages/admissions/EnquiriesPage.tsx`
  - `pages/character/tabs/SetupTab.tsx`
  - `pages/design-system/DesignSystem.tsx`
  - `pages/events/*`
  - `pages/fees/dues/FeeRestrictedNotice.tsx`
  - `pages/inventory/StockMovementModal.tsx`
  - `pages/legal/LegalLinks.tsx`
  - `pages/settings/permissions/PermissionsTab.tsx`
  - `pages/students/StudentPortalView.tsx`
  - `pages/superadmin/billing/PlatformDashboardTab.tsx`
  - `pages/today/TodayCard.tsx`

- [ ] **Step 1: Map each hit by role.**

  | Role | Becomes |
  |---|---|
  | Button background | `primary-600` |
  | Text or link | `primary-600`/`700` |
  | Tint or background | `slate-50`/`100` or `primary-50` |
  | Brand marker or highlight | `brand-500` |
  | `orange-*` warning meaning | `amber-*` |

  Update the comment in `dues.logic.ts` to name the ink and red rule.
- [ ] **Step 2:** Run `node scripts/check-brand.cjs`. Expected: only `pages/public/landing/*` remain.
- [ ] **Step 3: Checks.** tsc and vite build pass.
- [ ] **Step 4: Commit:** `feat(brand): replace hard-coded orange in app screens`.

### Task 4: Front page kit and fonts

**Files:**
- Modify: `frontend/src/pages/public/landing/kit.tsx`, `frontend/src/pages/public/Landing.tsx`

**Interfaces:**
- Produces:
  - `C` gains `brand: '#e5241d'` and `brandHover: '#d11f18'`, with the spec's palette values.
  - `FONT_HEAD` is the Clash Display stack; `FONT_BODY` is the General Sans stack; both keep the Bangla fallbacks.
  - `PrimaryButton({ tone?: 'ink' | 'brand', withArrow?: boolean })`.
  - `SecondaryButton` is a white pill with a hairline border.
  - `ArrowChip`: a round chip with an arrow. On hover of the parent `group`, the arrow moves 3px and the chip inverts colour.
  - `Eyebrow`: grey sentence-case text with a 6px red dot; bilingual as now.

- [ ] **Step 1:** Swap the font loading in `kit.tsx`. Drop Geist and Geist Mono and add the Fontshare import. Remove the `FONT_MONO` uses on the front page.
- [ ] **Step 2:** Restyle the buttons per the Interfaces block, with `transition-[background-color,border-color,color,transform] duration-200`, `active:scale-[0.97]` and a focus ring.
- [ ] **Step 3: Nav in `Landing.tsx`.**
  - "Sign in" is a quiet text link; "Book a demo" is an ink pill.
  - The active-section pill uses `#f3f3f3`.
  - The scroll progress bar uses `C.brand`.
- [ ] **Step 4:** Run `node scripts/check-brand.cjs`. It should still list only the landing files not yet rebuilt. Then run tsc and vite build. Check in Chrome that Bangla mode shows Bangla glyphs in headings.
- [ ] **Step 5: Commit:** `feat(site): front page kit on ink + red, Clash Display / General Sans`.

### Task 5: Front page sections rebuilt

**Files:**
- Modify:
  - `frontend/src/pages/public/landing/{Hero,Showcase,Platform,Sections}.tsx`
  - `frontend/src/pages/public/Landing.tsx`
  - `frontend/src/i18n/bn.landing.ts`
- Create: `frontend/src/pages/public/landing/Steps.tsx` (section 9)

**Interfaces:**
- Consumes: the Task 4 kit.
- Produces: `export function GetStarted()` in `Steps.tsx`, rendered after `ParentsAndMadrasa` and before `AllModules`.

- [ ] **Step 1: Hero.** Centred display headline at `text-[44px] sm:text-[60px] lg:text-[80px]`, weight 600, `tracking-[-0.02em]`, `leading-[1]`. Lead. A brand `PrimaryButton withArrow` ("Book a demo") and a `SecondaryButton` ("Sign in"). The dashboard screenshot below. Drop the float cards.
- [ ] **Step 2: Big numbers strip.** 66 features, 9 module groups and 2 languages, in display type, on white with hairline dividers.
- [ ] **Step 3: Showcase and Finance.**
  - Showcase: switcher items sit on `#f3f3f3` cards with `rounded-[24px]`.
  - Finance: a black panel (`#0a0a0a`, `rounded-[28px]`) with the fees screenshot. A list of payment facts with thin red bars and big numbers read from the demo screenshot, captioned "From the demo school".
- [ ] **Step 4: AI, Platform, Parents and madrasa, All features.**
  - AI: a bento of grey cards (9 AI features), with the risk screenshot in one wide card.
  - Platform: grey cards; chips as pills.
  - Parents and madrasa: kept, on grey cards; the madrasa switch uses ink.
  - All features: search input and category chips as pills.
- [ ] **Step 5: Get started, FAQ and closing.**
  - `GetStarted`: the 4 numbered red steps and the key/value table, with exact copy from the spec's "Calls made" item 3.
  - FAQ: two columns (heading left), with a red `+` that rotates to `×` (transform only).
  - Closing CTA: a black panel with a brand pill.
- [ ] **Step 6:** Add every new string to `bn.landing.ts`. Check for duplicate keys across `bn*.ts` before adding.
- [ ] **Step 7:** Run `node scripts/check-brand.cjs` (expected exit 0), then tsc and vite build.
- [ ] **Step 8: Commit:** `feat(site): FairLaunch-style front page sections on ink + red`.

### Task 6: Visual verification, rules and docs

**Files:**
- Modify:
  - `CLAUDE.md` ("Brand colours" line)
  - `CHANGELOG.md`
  - `docs/STATUS.md`
  - `docs/CODEMAP.md` (Steps.tsx, check-brand script)
  - memory `ui-redesign-status.md`

- [ ] **Step 1: Chrome checks** at http://localhost:5173:
  - Front page in English and Bangla at 1440px and 390px, with no sideways scroll.
  - Signed in as the local seed admin: dashboard, students, fees approvals, settings, in light and dark mode.
  - Each Review Focus item. No console errors.
- [ ] **Step 2: Rules.** The CLAUDE.md brand line becomes: "Brand is ink `#0a0a0a` + red `#e5241d`. Buttons are ink (red only for the single main call to action); danger keeps `#dc2626` with icon or label."
- [ ] **Step 3:** Update the CHANGELOG, STATUS and CODEMAP entries.
- [ ] **Step 4: Commit:** `docs: black-and-red rebrand rules and status`.
