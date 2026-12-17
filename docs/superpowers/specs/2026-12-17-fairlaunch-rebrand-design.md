# Rebrand: black and red, FairLaunch-style (design)

Date: 2026-12-17. Owner approved approach B ("black and red") in chat.

## Intent

The owner wants PeopleNIT SMS to look as sharp and confident as a modern startup site. The reference is https://fairlaunch.israfill.dev/. Two things should change:

- the public front page;
- the whole signed-in app (CRM).

They should change in colour, type, shapes and front-page sections. No feature is removed.

## Goals

- Retire the brand orange (`#f57722` / `#c2550a`). The new brand is:
  - ink `#0a0a0a` on white;
  - light grey surfaces `#f3f3f3`;
  - secondary text `#5c5c5c`;
  - one bright red accent `#e5241d` (hover `#d11f18`).
- Shapes: pill buttons, bigger and softer rounded cards, wide bold display headings, quiet grey borders.
- Front page: rebuilt with FairLaunch's kinds of sections, using our own real screenshots and facts.
- The app recolours through the central theme tokens, so about 1,000 class uses change at once. The roughly 70 hard-coded orange values get fixed by hand.

## Non-goals

- No new features, no data changes, no backend changes.
- No page-by-page re-layout of the app's screens. The app gets the new tokens, buttons, cards, sidebar and fonts, not new layouts.
- No change to each school's own colour (ID cards and the school website builder use the school's `primaryColor`).

## Anti-goals (a failure even if it "works")

- **Copying FairLaunch's content.** Its logo, wording, creators, numbers or images must not appear. Only the palette and the style are borrowed.
- **Red everywhere.** Then Save looks like Delete and overdue warnings stop standing out. Red stays rare.
- **Losing Bangla.** Every new string goes in English and Bangla, and Bangla text must still render in a Bangla font.
- **Contrast failures.** Text must reach AA, 4.5:1.

## Approaches considered

- **A. Red replaces orange everywhere.** Simplest, but it clashes with the meaning red already carries for errors, overdue fees, absences and Delete buttons. Rejected.
- **B. Black and red (chosen).** Primary buttons, links and selection are ink black. Red is the brand accent: the logo, the active nav marker, the one hero call to action on the front page, key highlights and the main chart series. Danger stays the existing red `#dc2626` but always comes with an icon or label. This is how FairLaunch itself works.
- **C. Red on the front page only, black and grey inside the app.** Safe, but the app would not feel like the same brand. Rejected.

## Decided design

### Tokens (`frontend/src/styles/theme.css`)

**`primary-*` becomes an ink (neutral) scale.** Every existing `bg-primary-600 text-white` becomes black with white text.

| Step | Value |
|---|---|
| 50 | `#f6f6f6` |
| 100 | `#ededed` |
| 200 | `#dcdcdc` |
| 300 | `#bdbdbd` |
| 400 | `#8a8a8a` |
| 500 | `#3a3a3a` |
| 600 | `#0a0a0a` |
| 700 | `#262626` (hover reads lighter on black) |
| 800 | `#171717` |
| 900 | `#0a0a0a` |
| 950 | `#050505` |

**A new `brand-*` scale holds the red**, with 500 = `#e5241d` and 600 = `#d11f18`. Set `--color-brand: #e5241d`. `accent-*` becomes neutral (see "Calls made" below).

**Other tokens**
- `--ring`: `#0a0a0a`.
- Selection and glow use red at low alpha.
- `--chart-1`: `#e5241d`; the other chart colours become neutral steps plus the existing info blue and success green.
- Sidebar:
  - background near-black `#0a0a0a`;
  - active item: white text, a red 3px marker, and a subtle white/8 surface;
  - `--fg-sidebar-active`: white.

**Dark mode.** Black buttons disappear on dark backgrounds. So in `.dark`, `.btn-primary` is an off-white surface (`#f3f3f3`) with ink text, and the primary scale lifts so `dark:text-primary-400` and similar stay readable.

**Contrast** (checked by hand)
- `#e5241d` with white text, and as text on white: 4.57.
- Ink on white: 19.8.

### Components (`frontend/src/styles/index.css`)

- **Buttons:** `.btn-base` uses `rounded-full`. `.btn-primary` is ink. A new `.btn-brand` is red with white text, for the rare main call to action.
- **Button styles (owner asked 2026-12-17: "make different, with hover effect and transition, good design").** Each kind of button looks clearly different from the others:

  | Button | Look | Hover |
  |---|---|---|
  | Primary | Ink pill | Lifts to `#262626` |
  | Brand | Red pill | Darkens to `#d11f18` |
  | Secondary | White pill with a hairline border | Border goes ink and the background goes `#f6f6f6` |
  | Ghost | Text only | Grey pill background fades in |
  | Danger | Red outline or soft red, always with an icon | Fills |

  On every button:
  - **Press:** shrinks to 0.97.
  - **Keyboard focus:** a visible 2px ink ring with offset.
  - **Front-page call-to-action pills:** a trailing arrow inside a small round chip. On hover the arrow slides 3px and the chip inverts colour.
  - **Transitions:** `transition-[background-color,border-color,color,transform,box-shadow]`, 200ms, one ease curve. No glow, no bounce, and reduced motion turns movement off.
- **Cards:** radius goes from `rounded-xl` to `rounded-2xl`, with hairline borders and the softest shadow.
- **Inputs:** keep `rounded-lg` (they are dense), with an ink focus ring.
- **Badges:** `.badge-primary` becomes neutral grey.

### Type

- **Display headings:** Clash Display (Fontshare, free licence), loaded by a CSS `@import` from `api.fontshare.com` the same way Google Fonts is loaded. Nothing is downloaded into the repo. Used on front-page headings and app page titles (h1).
- **Body:** General Sans (Fontshare) replaces Inter as `--font-sans`.
- **Bangla:** Hind Siliguri stays for the app, and the front page keeps its current Bangla fonts. Both stay in the font stacks so Bangla glyphs fall through to them.

### Logo (`LogoMark.tsx`)

Same three-bar mark, on a flat red `#e5241d` tile with white bars. The gradient is removed.

### Hard-coded colours

Every `#f57722`, `#c2550a`, `#a3460b`, `rgb(245 119 34 …)`, `orange-*` class and similar value in `frontend/src` is mapped as follows:

| Where it is used | Becomes |
|---|---|
| A button | ink |
| A brand highlight or marker | red |
| A tint or background | neutral grey |

### Front page (`frontend/src/pages/public/Landing.tsx` + `landing/*`)

The kit tokens `C` change to:

| Token | Value |
|---|---|
| page | `#ffffff` |
| alt | `#f3f3f3` |
| line | `#e8e8e8` |
| text | `#0a0a0a` |
| text2 | `#5c5c5c` |
| muted | `#8a8a8a` |
| button (ink) | `#0a0a0a` |
| brand (red) | `#e5241d` |
| dark | `#0a0a0a` |
| darkCard | `#161616` |

Sections, top to bottom, all content our own:

1. **Nav:** logo, centred links, a quiet "Sign in" text link and a black pill "Book a demo".
2. **Hero:** centred, very large display headline (about 80px on desktop) and the lead. A red pill primary call to action plus a white bordered pill secondary. The real dashboard screenshot sits below.
3. **Big numbers strip:** 66 features, 9 module groups, 2 languages, plus facts already on the page. No invented customer counts.
4. **School showcase:** grey rounded cards, with the existing sticky switcher of real screenshots.
5. **Finance:** a black panel ("case card" style) holding the fees screenshot, and a list of payment facts with red bars and big numbers taken from the demo school's screenshots.
6. **AI:** a bento of grey cards (the 9 AI features), with the risk screenshot in one wide card.
7. **Platform** (CRM, website, chat): kept, restyled to grey cards and pills.
8. **Parents and madrasa:** kept, restyled.
9. **"From sign-up to first fee collected":** numbered red steps with check chips, plus a small key/value table on the left (setup time, languages, payment methods).
10. **All 66 features:** search and chips as pills.
11. **FAQ:** big heading on the left, questions on the right, with a red × / + toggle.
12. **Closing panel:** black, with a red pill call to action.
13. **Footer.**

**Motion:** motion stays and still honours reduced motion.

**Signature:** the bilingual section label stays. It is restyled as small grey text with a red dot.

### Rules to update

- CLAUDE.md "Brand colours" line: the new rule becomes "Brand is ink `#0a0a0a` + red `#e5241d`. Buttons are ink (red only for the single main call to action); danger keeps `#dc2626` with icon or label."
- The theme.css header comment.
- Memory.

## Constraints

- Frontend only. Per CLAUDE.md this is not a money, schema or permission change, so it can run on `Habib` with small commits per phase.
- Checks for each phase: `npx tsc --noEmit`, `vite build`, a visual check in Chrome of the front page (English, Bangla, 390px) and key app screens (dashboard, students, fees, light and dark).
- All UI text in English and Bangla (`bn.landing.ts`).
- Never push.

## Calls made after the builder check (owner can overrule)

1. **Red scale is a new `brand-*` scale.** The `accent-*` scale becomes neutral (the same as the ink steps), so about 25 existing `accent` uses turn grey instead of red. Red appears only where `brand-*` is deliberately added. The fallbacks in `lib/chartTheme.ts` follow the chart tokens.
2. **School colours stay as they are.** Orange defaults that belong to a school's own output keep `#f57722`. That covers the site-builder colour picker fallback (`site/modules/fieldControls.tsx`) and the print design defaults and their test. Everything else in the PeopleNIT chrome moves to ink and red.
3. **Section 9 uses real steps only:**
   1. Book a demo.
   2. We set up your classes and fee heads.
   3. Import or add your students.
   4. Parents pay to your own bKash or Nagad and you approve.

   The key/value table lists languages (Bangla, English), payment methods (bKash, Nagad, Rocket, cash) and "Payment gateway: none needed". There is no setup-time row, because we have no verified figure.
4. **Finance big numbers come from the demo school's screenshot** and carry a visible "From the demo school" caption, so they never read as customer results.
5. **Front-page fonts:** General Sans replaces Geist for body text and Clash Display is used for headings. Geist Mono is dropped. The bilingual section label becomes small grey sentence-case text with a red dot. Anek Bangla and Hind Siliguri stay for Bangla.

## Left to the builder

- Exact sizes, spacing and breakpoints within the type and token rules above.
- Which few spots in the app earn the red accent beyond the logo, the sidebar marker and chart series 1.
- How each hard-coded orange value maps, using the role rule above.
