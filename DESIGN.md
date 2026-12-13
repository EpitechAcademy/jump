---
version: alpha
name: Jump
description: Visual identity contract for Jump, the Epitech Academy platform. Derived from the official Epitech charte graphique, adapted to a four-space production web app.
colors:
  # ---- Brand, straight from the charte. Fills and large display only. ----
  epiBlue: '#013afb'
  epiTech: '#00ff97'
  epiTogether: '#ff5f3a'
  epiTomorrow: '#ff1ef7'
  epiDark: '#181818'
  epiLavender: '#b8c0e8'
  # ---- Chart series: each accent at 70 % over white, then the charte's mid
  #      grey. Fills only, see § Chart series. ----
  epiBlueTint: '#4d75fc'
  epiTomorrowTint: '#ff62f9'
  epiTechTint: '#4dffb6'
  epiTogetherTint: '#ff8f75'
  epiGreyMid: '#6b7189'
  # ---- Ink variants: same hues, legible as small text on light surfaces ----
  epiTechInk: '#007a46'
  epiTogetherInk: '#b5361a'
  epiTomorrowInk: '#9b0b93'
  epiWarningInk: '#8a5a00'
  # ---- Semantic, light theme (names match the CSS vars in layout.css).
  #      Derived roles reference their brand hue rather than repeating a hex,
  #      so the derivation is machine-readable and cannot drift. ----
  primary: '{colors.epiBlue}'
  primaryForeground: '#ffffff'
  background: '#f6f7fb'
  card: '#ffffff'
  foreground: '{colors.epiDark}'
  foregroundSecondary: '#3a3f55'
  mutedForeground: '#555b71'
  muted: '#eceef5'
  border: '#d9dce8'
  ring: '{colors.epiBlue}'
  destructive: '{colors.epiTogetherInk}'
  success: '{colors.epiTechInk}'
  warning: '{colors.epiWarningInk}'
  statusForeground: '#ffffff'
  chrome: '#0b0e1a'
  chromeForeground: '#ffffff'
  # ---- Semantic, dark theme ----
  darkBackground: '#0c0e13'
  darkCard: '#12151d'
  darkMuted: '#1b1f29'
  darkBorder: '#262b38'
  darkForeground: '#f1f2f6'
  darkForegroundSecondary: '#a1a6b7'
  darkMutedForeground: '#8b90a3'
  darkPrimary: '#809dfd'
  # The status roles name an ink variant, so they invert with it, and the text
  # painted on a status fill inverts the other way. Both halves are declared so
  # the contrast test can hold the dark pair to the same floor as the light one.
  darkDestructive: '{colors.epiTogether}'
  darkSuccess: '#00ff97'
  darkWarning: '#ffd15c'
  darkStatusForeground: '{colors.epiDark}'
typography:
  displayS:
    fontFamily: Anton
    fontSize: 1.25rem
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: '0.02em'
  displayM:
    fontFamily: Anton
    fontSize: 1.5rem
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: '0em'
  displayL:
    fontFamily: Anton
    fontSize: 1.875rem
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: '0em'
  displayXl:
    fontFamily: Anton
    fontSize: 2.5rem
    fontWeight: 400
    lineHeight: 1
    letterSpacing: '-0.01em'
  display2xl:
    fontFamily: Anton
    fontSize: 3.5rem
    fontWeight: 400
    lineHeight: 0.95
    letterSpacing: '-0.01em'
  display3xl:
    fontFamily: Anton
    fontSize: 6rem
    fontWeight: 400
    lineHeight: 0.92
    letterSpacing: '-0.015em'
  titleM:
    fontFamily: IBM Plex Sans
    fontSize: 1.125rem
    fontWeight: 600
    lineHeight: 1.3
  bodyM:
    fontFamily: IBM Plex Sans
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
  bodyS:
    fontFamily: IBM Plex Sans
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
  caption:
    fontFamily: IBM Plex Sans
    fontSize: 0.75rem
    fontWeight: 400
    lineHeight: 1.4
  overline:
    fontFamily: Space Mono
    fontSize: 0.6875rem
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: '0.14em'
  data:
    fontFamily: Space Mono
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.4
  numericLive:
    fontFamily: IBM Plex Sans
    fontSize: 2rem
    fontWeight: 700
    lineHeight: 1
rounded:
  none: 0px
  sm: 2px
  md: 4px
  lg: 12px
  xl: 16px
  pill: 999px
spacing:
  1: 4px
  2: 8px
  3: 12px
  4: 16px
  5: 24px
  6: 32px
  7: 48px
  8: 64px
  9: 96px
  10: 128px
components:
  button:
    backgroundColor: '{colors.primary}'
    textColor: '{colors.primaryForeground}'
    typography: '{typography.bodyS}'
    rounded: '{rounded.sm}'
    height: 36px
    padding: 16px
  buttonNeon:
    backgroundColor: '{colors.epiTech}'
    textColor: '{colors.epiBlue}'
    rounded: '{rounded.sm}'
    height: 36px
  buttonInverse:
    backgroundColor: '{colors.primaryForeground}'
    textColor: '{colors.primary}'
    rounded: '{rounded.sm}'
    height: 36px
  buttonDestructive:
    backgroundColor: '{colors.destructive}'
    textColor: '{colors.statusForeground}'
    rounded: '{rounded.sm}'
    height: 36px
  card:
    backgroundColor: '{colors.card}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.sm}'
    padding: 24px
  cardBrand:
    backgroundColor: '{colors.epiBlue}'
    textColor: '{colors.primaryForeground}'
    rounded: '{rounded.sm}'
    padding: 24px
  cardTalent:
    backgroundColor: '{colors.card}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.xl}'
    padding: 24px
  input:
    backgroundColor: '{colors.card}'
    textColor: '{colors.foreground}'
    typography: '{typography.bodyS}'
    rounded: '{rounded.sm}'
    height: 36px
    padding: 12px
  badge:
    backgroundColor: '{colors.muted}'
    textColor: '{colors.foregroundSecondary}'
    typography: '{typography.overline}'
    rounded: '{rounded.sm}'
    padding: 6px
  badgeSuccess:
    backgroundColor: '{colors.card}'
    textColor: '{colors.success}'
    typography: '{typography.overline}'
    rounded: '{rounded.sm}'
    padding: 6px
  badgeWarning:
    backgroundColor: '{colors.card}'
    textColor: '{colors.warning}'
    typography: '{typography.overline}'
    rounded: '{rounded.sm}'
    padding: 6px
  badgeDanger:
    backgroundColor: '{colors.card}'
    textColor: '{colors.epiTogetherInk}'
    typography: '{typography.overline}'
    rounded: '{rounded.sm}'
    padding: 6px
  badgeVision:
    backgroundColor: '{colors.card}'
    textColor: '{colors.epiTomorrowInk}'
    typography: '{typography.overline}'
    rounded: '{rounded.sm}'
    padding: 6px
  chip:
    backgroundColor: '{colors.muted}'
    textColor: '{colors.foregroundSecondary}'
    typography: '{typography.caption}'
    rounded: '{rounded.pill}'
    padding: 8px
  tableHeader:
    backgroundColor: '{colors.card}'
    textColor: '{colors.mutedForeground}'
    typography: '{typography.overline}'
    rounded: '{rounded.none}'
    padding: 12px
  kpiTile:
    backgroundColor: '{colors.card}'
    textColor: '{colors.foreground}'
    typography: '{typography.displayXl}'
    rounded: '{rounded.sm}'
    padding: 20px
  sidebar:
    backgroundColor: '{colors.chrome}'
    textColor: '{colors.chromeForeground}'
    rounded: '{rounded.none}'
    width: 250px
  dialog:
    backgroundColor: '{colors.card}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.sm}'
    padding: 24px
  focusRing:
    backgroundColor: '{colors.ring}'
    rounded: '{rounded.sm}'
    size: 3px
  celebration:
    backgroundColor: '{colors.epiBlue}'
    textColor: '{colors.epiTech}'
    typography: '{typography.display2xl}'
    rounded: '{rounded.none}'
    padding: 48px
  inverseSurface:
    backgroundColor: '{colors.epiDark}'
    textColor: '{colors.primaryForeground}'
    rounded: '{rounded.sm}'
    padding: 24px
  decorativeBlock:
    backgroundColor: '{colors.epiLavender}'
    rounded: '{rounded.none}'
---

## Overview

Jump is an internal Epitech Academy platform. Its visual identity comes from the
official **charte graphique Epitech** (`~/Downloads/Epitech Design System`,
`uploads/Charte graphique_Final_compressed.pdf` is the source of truth).

**This file is the target, not a description of the current code.** Where
`frontend/src/routes/layout.css` or a component disagrees with a value here, the
code is wrong. `layout.css` is the single implementation of these tokens: nothing
below should be re-declared in a component.

### Sources, and how much authority each one has

| Source | Authority |
| --- | --- |
| `Charte graphique_Final_compressed.pdf` | **Brand law.** Logo, palette, the three fonts, signature punctuation. |
| `colors_and_type.css`, `README.md`, `preview/*.html` in the DS folder | **Faithful transcription** of the charte into CSS. Trust the values. |
| `sales/`, `eso/` in the DS folder | **One designer's app mockup, not law.** Useful for tone, and its light-mode block is genuinely valuable (see Colors). It also breaks the charte in places: gradient text, neon glow shadows, a space-and-astronaut 404. Do not copy those. |
| This file | **The app's contract.** Where the charte is silent (success states, dark mode, data density), this file decides. |

### Validating this file

It follows the [DESIGN.md format](https://github.com/google-labs-code/design.md)
(YAML tokens for machines, prose for judgement calls), so it lints:

```bash
npx @google/design.md lint DESIGN.md
```

Expect **0 errors** and a handful of `orphaned-tokens` warnings. Those are
correct, not debt: the format has no notion of a second theme, so the eight
`dark*` values look unused, and `epiTogether` / `epiTomorrow` / `border` are
governed by prose rules (fills, display text, elevation) rather than by a
component property the format allows. Do not delete a token to silence a warning.

Two repo-local guards do the work the format cannot:

```bash
cd frontend
bun run test         # src/lib/design/contract.test.ts
bun run lint:design  # scripts/lint-design.ts
```

The **contract test** is numeric: it parses this file's front matter and
`frontend/src/routes/layout.css` and fails when they disagree, so the tokens
above cannot quietly become a second source of truth. It also asserts every pair
in the Colors tables against its floor, which is the check that
`--muted-foreground` at 3.15:1 needed and did not have.

The **design lint** is lexical: an off-palette colour family, an arbitrary pixel
font size, a forbidden effect, a focus indicator removed without a replacement.
An exception is declared on the spot, above the element, and has to carry its
reason; there is no exemptions file, because a central list becomes a debt nobody
re-reads while a written reason next to the code can be judged. Its rule table is
in `frontend/scripts/LINT-DESIGN.md`.

The charte is a **print and campaign** charte. It was written for posters and
roll-ups, not for a table of 200 students that staff read for eight hours. Every
deviation recorded here exists because a print rule failed a screen job, and each
one names the job.

### The Epitech identity, in one paragraph

Code as a language: the logo is `{EPITECH}`, titles end in a terminal cursor `_`,
taglines are wrapped in `< />`. Blueprint grids and half-opacity pixel squares are
the texture. Square geometry, flat surfaces, one dominant blue. Confident and
collective, warm rather than cold. Never cyberpunk.

### Four spaces, one token layer

The spaces look different on purpose. They differ in **radius, elevation, accent
and density only**. They never differ in palette family, font, or spacing scale.

| Space | Path | Radius | Elevation | Accent | Density |
| --- | --- | --- | --- | --- | --- |
| **Dev** (recruitment) | `/staff/dev/` | `sm` (2px) | flat, 1px border | `epiBlue` | dense: 36px controls, 8px row padding |
| **Admin** | `/staff/admin/` | `sm` (2px) | flat, 1px border | `epiTomorrow` | dense, same as dev |
| **Talent** (students) | `(talent)/` | `lg` / `xl` | raised | `epiBlue` + `epiTech` | comfortable: 44px targets, 24px card padding |
| **Parent** | `(parent)/` | `lg` / `xl` | raised | `epiBlue` | generous, single column, `max-w-lg` |

Public surfaces (`/login`, `/welcome`, `/f/[slug]` feedback forms) follow the
**talent** skin: they are read once, on a phone, by someone who is not staff.

A space is implemented as an override of the semantic tokens on its root element,
the way `.camper-layout` already overrides `--radius`. It is never implemented by
switching to a different Tailwind color family.

## Colors

### The brand palette, and why every accent has two values

The charte gives one dominant blue plus four vivid accents. Measured against
white, only the blue is legible as text:

| Token | Hex | On white | Verdict |
| --- | --- | --- | --- |
| `epiBlue` | `#013afb` | 7.00:1 | text, fills, focus rings |
| `epiTech` | `#00ff97` | 1.33:1 | **fills on dark or blue only**, never text on light |
| `epiTogether` | `#ff5f3a` | 3.02:1 | display text 24px+ and fills only |
| `epiTomorrow` | `#ff1ef7` | 3.10:1 | display text 24px+ and fills only |
| `epiLavender` | `#b8c0e8` | 1.79:1 | decorative blocks, strong borders |

So each accent carries an **ink variant**: the same hue, darkened until small text
passes WCAG AA. These are not invented, they are the values the design system's
own light-mode block already worked out:

| Ink token | Hex | On white | Replaces |
| --- | --- | --- | --- |
| `epiTechInk` | `#007a46` | 5.42:1 | every `emerald-*`, `green-*`, and the `_` cursor on light |
| `epiTogetherInk` | `#b5361a` | 5.99:1 | every `red-*`, `rose-*`, and the old `--destructive` |
| `epiTomorrowInk` | `#9b0b93` | 7.34:1 | magenta labels and links in the admin space |
| `epiWarningInk` | `#8a5a00` | 5.93:1 | every `amber-*` |

**The rule: raw for fills and display, ink for anything smaller than 24px.**

### Semantic status colors

The charte has no success or warning state, and `preview/form-fields.html` uses
blue for success and orange for error. That is fine for a form on a poster and
wrong for an app where green means "synced" in six different tables. So Jump
defines four status colors, all traced back to a brand hue:

- `success` = `epiTechInk`. Green stays the tech green, just legible.
- `warning` = `epiWarningInk`. The one value with no brand ancestor, taken from the DS light-mode block.
- `destructive` = `epiTogetherInk`. The charte already assigns orange to alerts.
- info = `primary`.

There is **no fifth status color**. A hue that is not in this list does not
appear in the product.

One hue comes from data rather than from this file, and it is the exception
this rule allows: an **event category's colour**, which the team authors over the
admin API like a certificate design. The calendar needs one colour per kind of
event, more than the four accents, so the colour is the team's choice and
outside this contract on purpose. What a component owes it is legibility: a
swatch carries a border, a calendar band an edge shaded from its own fill toward
`foreground` (so a white category still shows on a white card, a near-black one
on a dark one), and text on a category fill takes its colour from the
fill (`inkOn` in `lib/design/color.ts`: white or `epiDark`, whichever contrasts
more). Everything else stays on the tokens: on the campus calendar an event
without a category is a `mutedForeground` fill, and a day without school is a
`muted` ground, so neither can pass for a category.

### Chart series

A chart's parts take their colours in the charte's order, never a palette of
their own: `epiBlue`, `epiTomorrow`, `epiTech`, `epiTogether`, then the same
four at 70 % (`epiBlueTint`, `epiTomorrowTint`, `epiTechTint`,
`epiTogetherTint`, each accent mixed 70 % with white), then `epiGreyMid`. The
first part is the largest or the first in its own order, so blue carries the
most. The PO set that order on 29/10/2026 so the staff read Jump's charts as
the house's: an « Autres » in lavender and an orange that never appeared read
as somebody else's tool. The order lives in `CHART_SERIES`
(`lib/domain/chartSeries.ts`); a chart picks a rank, never a colour.

The tints are fills, like the accents they come from, and never text. Two tones
stay outside the series because they mean something rather than rank: the
closing verdict « Indécis », and what is missing (« Non renseigné »), painted in
`epiGreyMid`. Every part is painted: a part left blank read as a hole in the
chart.

### Neutrals: one ramp, and it is blue-tinted

The charte neutrals are lavender-tinted, not grey: `#f6f7fb`, `#eceef5`,
`#d9dce8`, `#b8c0e8`, `#6b7189`, `#0b0e1a`. That is the ramp, for all four spaces. Warm or
pure greys read as a different product next to the brand blue.

| Role | Light | Dark | On its own surface |
| --- | --- | --- | --- |
| `background` (page) | `#f6f7fb` | `#0c0e13` | |
| `card` (surface) | `#ffffff` | `#12151d` | |
| `muted` (raised, hover) | `#eceef5` | `#1b1f29` | |
| `border` | `#d9dce8` | `#262b38` | |
| `foreground` | `#181818` | `#f1f2f6` | 17.8:1 / 16.3:1 |
| `foregroundSecondary` | `#3a3f55` | `#a1a6b7` | 10.4:1 / 7.5:1 |
| `mutedForeground` | `#555b71` | `#8b90a3` | 6.7:1 / 5.8:1 |

`foreground` is `#181818`, never `#000000`: the charte says so explicitly.

**`mutedForeground` is the most load-bearing value in this file.** It carries
every label, every table caption, every "12 inscrits" under a figure. It must
clear 4.5:1 against both `background` and `card`, which is why it is `#555b71`
and not a mid grey.

### Dark theme

The charte has no dark mode. Jump has one in all four spaces, and it stays: staff
use this tool all day, and the design system's own app mockup is dark-first, so
dark is arguably more Epitech than light. Five rules make it cheap:

1. **Dark is a token swap, never a per-utility `dark:` variant.** A space that
   reads its colors from semantic tokens gets dark mode for free.
2. **`epiBlue` never changes value.** It is the logo. Dark surfaces use a
   separate `darkPrimary` (`#809dfd`, 7.1:1 on `darkCard`) for UI text and
   borders. Redefining `epiBlue` per theme puts a non-brand blue in the wordmark.
3. **The ink variants invert on dark.** They exist only to survive a light
   background; on a dark surface the raw brand hues are the legible ones
   (on `darkCard`: `epiTech` 13.7:1, `epiTogether` 6.0:1, `epiTomorrow` 5.9:1,
   all past AA). So each ink resolves to its own raw hue there, the charte's
   orange and magenta included, rather than to a lighter tint no charte has; only
   the warning, which is Jump's and has no brand hue, lifts to `#ffd15c`. A
   component therefore names the ink token once and is correct in both themes.
   The swap also runs on a brand-blue `.on-dark` surface, where the raw orange
   is 2.3:1: text on blue is white, never an ink.

   **Which is why an ink token is a text colour and never a fill.** The swap is
   what makes text legible; used as a background it inverts the meaning, and a
   dark green panel with white on it becomes a neon one with white on it at
   1.3:1. That is not a hypothetical: it took out the XP medallion on the talent
   fiche and every avatar ground on the same hero. A fill on a dark surface is a
   translucent white panel (`bg-white/10`, the charte's overlay language), a
   raw brand accent carrying `epiBlue` or `epiDark` text, or, on a brand-blue
   surface only, plain white carrying `epiBlue` (`buttonInverse`, below).

   The status roles are the one place a fill legitimately names an ink, because
   an error bar has to be red in both themes. They get away with it only in
   company: `statusForeground` is the text painted on such a fill and inverts
   the opposite way, white on the light ink and `epiDark` on the lifted one. So
   the pair is `bg-destructive text-status-foreground`, never `text-white`:
   white does not invert, so it rides the fill up to 1.3:1 the moment the theme
   flips. `lint:design` refuses the `text-white` spelling.

4. **A role that names an ink is re-declared wherever that ink is.** A custom
   property holding `var(--other)` is substituted on the element that
   *declares* it, not on the element that reads it. `--destructive:
   var(--epi-together-ink)` on `:root` therefore freezes to the light ink, and a
   descendant re-pointing `--epi-together-ink` never reaches it. `.dark` is
   exempt by accident (it lands on `:root` itself) and `.on-dark` is not, so the
   swap block repeats every derived role and the admin skin repeats itself on
   its own chrome. Skipping that is how the admin sidebar's active entry sat at
   2.4:1 while the title cursor beside it inverted correctly.
5. **A drop shadow is invisible on dark**, so `raised` collapses to nothing there
   and the 1px border carries the separation. Only `overlay` survives, deepened.

### Chrome

`chrome` (`#0b0e1a`) is the near-black for always-dark furniture: the sidebar and
the admin top bar. There is exactly **one** near-black for chrome. `epiDark`
(`#181818`) is for inverse content surfaces (a dark card, a dark badge), which is
a different job. No third value, and never a raw `slate-950`.

Full-bleed `epiBlue` is reserved for hero and celebration surfaces (login panel,
countdown card, diploma ceremony). It is not chrome: a 250px column of pure brand
blue in front of someone for eight hours is fatiguing, which is why the sidebar is
`chrome` and not blue.

## Typography

Three families, no fourth, ever: **Anton** (display), **IBM Plex Sans** (body and
UI), **Space Mono** (labels, data, code). All three are self-hosted through
`@fontsource`. Never add a Google Fonts `@import` in a component.

### Anton

- **Uppercase only.** Enforced globally: `.font-heading` applies `uppercase`.
- **Never below `display-s`.** It is condensed; small Anton stops being readable before it stops being brand.
- **Tracking follows size, and it is not a separate choice.** The charte's `-0.01em` is for 64px to 160px poster titles; a condensed face needs the opposite at label sizes. So tracking travels with the size token and a call site cannot pick one without the other:

  | Token | Size | Letter spacing |
  | --- | --- | --- |
  | `display-s` | 20px | `+0.02em` |
  | `display-m` | 24px | `0` |
  | `display-l` | 30px | `0` |
  | `display-xl` | 40px | `-0.01em` |
  | `display-2xl` | 56px | `-0.01em` |
  | `display-3xl` | 96px | `-0.015em` |

  Six steps, and every one has real call sites: the scale was cut to match what the product sets, not the other way round. A bare Tailwind size on `font-heading` is a bug, because it brings no tracking with it.

- **Never for running text**, never for a paragraph, never for a form label.
- **Never for a number that changes.** See below.

### Numbers

This is the one place where picking on brand and picking on function pull apart,
so it is a rule and not a preference. Measured at 40px:

- **Anton has no tabular figures.** `111` is 39.7px wide, `000` is 59.3px. A `font-variant-numeric: tabular-nums` declaration on Anton does nothing: the font has no `tnum` feature.
- **IBM Plex Sans figures are already tabular.** `111`, `198` and `000` all measure exactly 72px. `tabular-nums` on Plex is a no-op too, because it is already the default.

Therefore:

| Kind of figure | Font |
| --- | --- |
| Static hero figure, KPI tile total, a count that changes on navigation | **Anton.** On brand, and nothing reflows. |
| Figure that changes in place: countdown, live poll, XP counter, timer | **IBM Plex Sans bold.** Anton would jitter by up to 20px per three digits every tick. |
| Denominators, ids, codes, durations, table timestamps | **Space Mono.** |

`tabular-nums` is a no-op with both our fonts. Do not add it, and do not read an
existing one as protection.

**A custom size token has to be registered with `cn()`.** tailwind-merge resolves
conflicts from a built-in list, so it reads `text-display-2xl` as an unknown
`text-*` and treats it as conflicting with a text colour:
`cn('text-display-2xl', 'text-muted-foreground')` silently dropped the size and
every KPI figure rendered at the inherited 16px. The font-size group is extended
in `src/lib/utils.ts`, and `utils.test.ts` fails when a new `--text-*` key is not
added there.

**Never `font-black` or `font-extrabold`.** `@fontsource-variable/ibm-plex-sans`
declares `font-weight: 100 700`. A 900 request clamps to 700, so the class states
a weight the app cannot render. `font-bold` is the top.

### The overline layer

Small uppercase mono labels are what make a dense screen read as Epitech rather
than as generic admin software. They are also where the type scale drifts hardest:
the code currently spells them as arbitrary values roughly 210 times
(`text-[10px]`, `text-[11px]`, `text-[9px]`, and one `text-[8px]`).

- One `overline` token: **Space Mono 700, 11px, `0.14em`, uppercase**, as the `epi-overline` utility.
- **11px is the floor.** Nothing in the product is 8, 9 or 10px. A 9px label in `mutedForeground` is decoration pretending to be information.
- Overlines use `mutedForeground`, or an ink accent when the section carries a brand meaning.

**An overline names a region. It is not a chip, and it is not a control.** This is
the distinction that decides whether a screen reads as Epitech or as a wall of
mono, and getting it wrong once turned a cohort table into 279 mono nodes:

| Kind | Face | Utility | Because |
| --- | --- | --- | --- |
| Label of a region, once per region: a section title, a column header, a KPI label, a field label | **Space Mono**, `0.14em` | `epi-overline` | It appears a handful of times and it frames what follows. The mono is what makes a dense screen brand-specific. |
| A value that repeats per row: a status chip, a badge, a tier, a count | **IBM Plex Sans**, `0.04em` | `epi-chip` | Two hundred of them is data, not labelling. At `0.14em` mono they stop being scannable and the page reads as one texture. |
| A control's label, however small and uppercase: a button, a segment, a toggle, a tab | **IBM Plex Sans** | the component's own class | A control says what it does; the brand voice is not worth a millisecond of reading it. |

- **A figure is never an overline.** A quantity the reader compares down a column takes the body face, whose figures are already tabular. Mono is for a code, an id, a duration, a denominator: something read, not compared.

## Layout

- **Base unit 4px**, scale `4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96 / 128`. No arbitrary pixel spacing.
- **Grid-first.** The blueprint grid (thin lines at 48px cells, `epiBlue` at 6% on light, white at 4.5% on dark) is a real brand asset and belongs in a utility class, not copied into `style=` attributes.
- Content column: `max-w-5xl` for talent, `max-w-lg` for the parent flow, full width for staff tables.
- **Staff chrome is one structure across both staff spaces.** Today admin uses a full-width top bar over a sidebar and dev uses a full-height sidebar beside a content-width bar. Pick the dev shape (full-height sidebar, so the brand block and the campus context sit together) and use it in both.
- Layout reference for staff list pages: `/staff/dev/events/[id]/inscrits`. Its filter row, table and empty states are the canon.

## Elevation & Depth

Flat-first. Depth comes from a 1px border and a surface change, not from a shadow.

| Level | Value | When |
| --- | --- | --- |
| `flat` | 1px `border`, no shadow | **Default.** Every staff card, panel, table and tile. |
| `raised` | `0 1px 2px rgba(0,0,0,0.08)` | Talent and parent cards, and anything floating over an image. |
| `overlay` | `0 4px 16px rgba(0,0,0,0.10)` | Dialogs, popovers, dropdowns. Only these. |

- A space picks its card elevation once, through `shadow-card`: `none` for staff, `raised` for talent and parent. A component never branches on the space to decide whether it has a shadow.
- **No `shadow-lg`, `shadow-xl`, `shadow-2xl`.** Three levels is the whole scale.
- **No colored shadows.** `shadow-epi-blue/20` and `shadow-slate-200/50` are glows; the charte handles glow photographically, not with `box-shadow`.
- **No `backdrop-blur`, anywhere.** The brand prefers hard edges. A sticky header over scrolling content gets an opaque `card` surface and a 1px bottom border, which is what the staff spaces already do and it works.
- **No gradient backgrounds and no blurred color blobs.** Where a surface needs texture, the charte's own answer is better and cheaper to paint: the blueprint grid plus a few half-opacity pixel squares in `epiBlue` or white (`BrandBackdrop` composes both).

  A gradient that fades content to reveal truncation, or a scrim behind a modal, is not a background: it is a mask doing a job no solid colour can. Those stay, and they fade to a token rather than to `white`.

## Shapes

Square and pixel-rigid. The charte allows 0 to 4px and nothing else.

| Token | Value | Used by |
| --- | --- | --- |
| `none` | 0px | Table cells, dividers, full-bleed bands, images. |
| `sm` | 2px | **Staff default.** Buttons, inputs, cards, tiles, dialogs. |
| `md` | 4px | Charte maximum. Nested inner elements inside an `sm` card. |
| `lg` | 12px | Talent and parent controls, inputs, small cards. |
| `xl` | 16px | Talent and parent cards. **The ceiling.** |
| `pill` | 999px | Chips and tags carrying short meta only, plus avatars. |

`lg` and `xl` are a deliberate deviation, argued in Deviations below. `rounded-3xl`
(24px) is not: it reads as a consumer app that happens to use Epitech blue.

Photography and images are rectangles: no rounded corners, no drop shadow.

## Components

Values are in the front matter. The rules that are not values:

**Button.** Uppercase, `font-bold`, `sm` radius, 36px default height. The charte's
own button is Space Mono at `0.08em`; Jump uses IBM Plex Sans bold at `0.025em`
instead, because mono uppercase French labels ("Générer les badges") get wide
enough to break a dense toolbar. The mono voice is carried by the overline layer
instead, which is where it costs nothing.

Primary is `primary` filled. `buttonNeon` (`epiTech` fill, `epiBlue` text) is the
charte's celebration CTA: use it for the one hopeful action on a talent or login
surface, never in a staff toolbar. `buttonInverse` is the primary pair swapped,
white with `epiBlue` text (7.0:1), and it is THE action of a brand-blue surface,
staff or talent: the catalogue card's « Accéder au sujet », the talent hero's
« Fiche Salesforce ». The charte is blue and white, so this is the brand's own
pair, not an accent pressed into service; it stays white in either theme because
the surface stays blue. Any other action on that surface takes the translucent
`overlay`, which reads as secondary next to it, and which is what made the
catalogue's main action look disabled until the 2027 mockup's white button was
restored (#459). Destructive is `destructive` filled. Every variant presses 1px
down, from the `Button` base, and none changes scale (see Motion).

**A raw accent is never a button fill.** `epiTomorrow` with white text is 3.10:1
and `epiTogether` is 3.02:1, so a magenta "Ajouter" button fails AA on its own
label. Magenta is the admin space's identity (page titles, active nav, tile
accents), and identity is not the same thing as a call to action: the action is
`primary`. The single exception is `buttonNeon`, and it is one because its text is
`epiBlue` rather than white.

**Actions on a talent screen: one heavy, the rest light, two shapes in all.**
The PO's rule (13/10/2026): only the most important action of a screen is
heavy, and every secondary one looks the same, so it reads as clickable without
competing. Concretely:

- the screen's heavy action is `buttonNeon` in the hero, in the button's shape
  (`sm` radius, which the talent skin resolves to 12px). Several subjects
  offered at once each carry one, because none may outrank another;
- any other action on the blue hero is `overlay`, in the same shape. One kept
  for a minority of talents (the subjects en autonomie, for whoever already did
  the day's subject) takes the `sm` size, with an invisible hit area back to
  44px, so it never weighs as much as the way into the day's subject;
- an action on a card (Mon parcours, the training, the news, the feedback
  banner) is `CardAction`: the 2027 mockup's tinted pill, `primary` at 10% under
  Plex semibold `primary` text and its arrow, fully rounded. The mockup draws
  every card action this way, the tint says « clickable » better than bare
  text, and a link or button grows an invisible hit area to the talent space's
  44px target while the pill keeps the mockup's size. A count rides along as a
  small badge inside the pill, and a state's colour goes on the state's words,
  not on the action.

A filled, outlined or bare-text action on a card is the drift this replaced:
four cards had four shapes.

**Segmented control** (`SegmentedFilter`). The 2027 mockup's: a `card` ground
with a 1px `border`, 36px tall like a button so it sits level with a toolbar's
fields, and the chosen segment an inverse fill (`foreground` ground, `background`
ink). Not the lifted white tab on a grey track it replaced: that state needed a
second look to tell which segment was on, and it spent a `raised` shadow on a
staff control. The labels are the button's (IBM Plex Sans bold, uppercase), not
the mockup's Space Mono, for the button's reason.

**Card.** `card` surface, 1px `border`, `sm` radius, 24px padding, no shadow.
`cardBrand` is the inverse: `epiBlue` fill, white text, optionally one pixel-square
decoration. `cardTalent` is the same card at `xl` radius with `raised` elevation.

**Section header.** Mono overline, then an Anton title ending in the `_` cursor,
then optional right-aligned meta. This exists as `EpiSection`. Use it instead of
hand-rolling a header, and use `AdminPageHeader` for admin page titles: roughly
half the admin pages hand-roll an `<h1>` today, which is why the same page title
is two-tone on one screen and fully magenta on the next.

**Table header.** Overline typography, `mutedForeground`, left aligned, 1px bottom
border, no fill. Sentence-case headers are a drift, not a variant.

**KPI tile.** Overline label, then the figure per the Numbers rules, 3px left
border in the tone accent, optional progress bar. When a tile doubles as a filter,
the active state is a full `primary` fill with white text and `aria-pressed`.

**Focus.** Exactly one focus treatment, set once on `:focus-visible` in the base
layer: **2px solid `ring`, 2px offset**, at full opacity. Not 2px in one place and
4px in another, and not per-component.

This deviates from the charte, which specifies a 3px halo at 32% alpha. At that
opacity the indicator is about 1.9:1 against white and fails WCAG 2.2 SC 1.4.11,
so the charte's own focus ring is not usable. A solid `outline` also survives an
`overflow-hidden` ancestor, which a `box-shadow` ring does not, so it removes a
whole class of "the focus ring is clipped" bug.

A control may replace the outline with a drawn border (a seamless inline editor
does), but it has to actually draw one: `focus-visible:ring-0` with nothing in its
place is invisible to a keyboard.

**Icon-only controls need a name.** Lucide glyphs are `aria-hidden`, so a button
with only an icon and no `aria-label` announces as "button". In the admin roster,
impersonate and delete are currently indistinguishable to a screen reader.

**Avatars.** A monogram drawn locally, never fetched: a third-party avatar URL
sends a talent id and initials to an external host on every row, for a platform
whose users are minors.

Seven grounds, all from the charte palette and none of them an ink token, and
deliberately **split between dark grounds with a white glyph and light grounds
with a dark one**. The split is what carries the variety across a two-hundred-row
column; a set of dark grounds alone reads as one colour from a distance, which is
a fair thing to lose against a generated gradient. Every pair is measured in
`talentAvatar.test.ts`, so a ground cannot be added on looks alone.

The monogram is sized as a fraction of its box with a container query, not with a
font size per named size. A consumer legitimately overrides the box for a
responsive hero, and a fixed font size then leaves a 16px monogram floating in a
112px square. **Any component whose box a caller can override has the same
problem**: size the contents against the box, not against a prop.

**Logo.** One master SVG per tone, shipped as an asset. Never recolored with
`brightness-0 invert`: the charte forbids adding effects to the logo, and a filter
breaks the moment the wordmark stops being single color. Clear space around the
logo equals the height of its `{`.

## Do's and Don'ts

**Do**

- Read colors, radii, spacing and type from tokens. A new hex in a component is a bug.
- Give an accent its ink variant as soon as the text is under 24px.
- Use `EpiSection`, `AdminPageHeader`, `KpiTile`, `SortableTable` and the `ui/` primitives. If one is missing, add it once.
- Let a space differ by radius, elevation, accent and density. Nothing else.
- Put the mono overline above titles and on table headers. It is the cheapest brand signal in the system.
- Keep the four brand accents meaningful: `epiTech` for progress and success, `epiTogether` for human and alert, `epiTomorrow` for vision, `epiBlue` for everything structural.

**Don't**

- Don't reach for a Tailwind color family. `slate-*`, `amber-*`, `emerald-*`, `rose-*`, `violet-*` and `teal-500` are all off-palette, and `slate` is a second neutral ramp competing with the tokens.
- Don't add a fifth accent hue, including pastels. A soft surface is made with tints of the four, not with new hues.
- Don't use `epiTech` as a page background, and don't put it on white as text.
- Don't fill a button with a raw accent. `bg-epi-tomorrow text-white` is 3.10:1; the primary action is `primary`.
- Don't use emoji outside the talent voice. They are allowed in talent copy (rewards, greetings, feedback faces) where they do real work with a 15-year-old reader, and nowhere else: not in staff or parent copy, not in the brand chrome. The charte's position is that `_`, `< />`, `{ }` and `/` are the brand's emoji.
- Don't blur, glow, or gradient a surface.
- Don't animate a state change longer than 320ms, don't change scale on press or hover, and don't use `transition-all`.
- Don't hand-roll a card, a header, a badge or a dialog that already exists in `ui/`.
- Don't put an overline on a control or on a per-row value: those are `epi-chip` and the body face.
- Don't fill anything with an ink token. It is a text colour, and it inverts under `.on-dark`.
- Don't put a label inside a fixed-size box. A unit that has to shrink until it fits will spill the day the label layer changes; put the figure in the box and the unit beside it.
- Don't put a figure that ticks in Anton.

## Brand primitives

The charte's punctuation is non-negotiable, which is exactly why it must exist
once in code. It is currently hand-copied: about 40 inline `_` spans, 19 manual
`&lt;`/`&gt;` pairs, and the blueprint grid pasted into two `style=` attributes at
two different cell sizes.

| Primitive | Meaning | Rule |
| --- | --- | --- |
| `_` | Terminal cursor | Ends a title. `epiTech` on dark or blue, `epiTechInk` on light: at 1.33:1 the neon underscore on a white card is invisible, so the brand signature is simply lost. |
| `< />` | Code tags | Wraps a tagline, an accroche, a date range. Never wraps a control label. |
| `{ }` | Braces | Logo and signature block only. Never decoration. |
| `/` | Slash | Separates keywords in a list. |
| Blueprint grid | Texture | 48px cells, `epiBlue` at 6% on light, white at 4.5% on dark. |
| Pixel squares | Texture | Half-opacity `epiBlue`, white, or `epiLavender` rectangles, offset and overlapping. |
| Seasonal pixels | A wink | The dev talent fiche's band only, in place of its squares: a jack-o'-lantern in `epiTogether` with an `epiTech` stem (15 to 31 October), a white snowflake (December). 8px cells on a nine-cell grid, still. A season the charte has no colour for gets nothing. |

Titles are uppercase. Taglines are sentence case inside `< />`. Body copy is
sentence case with French typography.

## Motion

Short, direct, purposeful. The brand is flat and confident: it does not bounce.

| Token | Value |
| --- | --- |
| `fast` | 120ms |
| `base` | 200ms |
| `slow` | 320ms |
| `ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` |
| `ease-emphatic` | `cubic-bezier(0.2, 0, 0.2, 1.2)` |

`layout.css` declares them for CSS (`--dur-*`, `--motion-ease-*`) and `frontend/src/lib/motion/tokens.ts` restates them for Svelte, which cannot read a custom property; the contract test fails when the two disagree.

**How long.**

- **Answering a gesture takes `base` at most:** a press, a tooltip, a menu, a popover, a select. Changing place takes `slow` at most: a dialog, a wizard step, a block entering a page. `duration-500` and `duration-700` used to be in the code and read as lag. A one-shot celebration is a different thing and states its own duration (the XP float runs 2.2s on purpose).
- **Leaving is faster than arriving.** An exit takes `fast`: the person has already decided, and the interface should get out of the way. A wizard step leaves in 120ms, then the next one arrives in 200ms, so the whole change stays within the 320ms ceiling. The planning's week pages the same way (`stepIn` / `stepOut` with a `direction`), arriving from the side time moved to, and only its dates and slots slide: the hours follow the new week without moving, and the grid keeps its scroll.
- **What opens from the keyboard does not animate.** A shortcut is used many times a day, and any entrance reads as lag between the keystroke and the answer: the admin ⌘K search opens at once (`instant` on `Dialog.Content`).
- **A page does not make anyone wait for its content.** The first block enters with no delay. A list that enters together staggers 40ms per item and stops at 160ms, however long the list is: the interest chips once waited 50ms each, without a cap.

**How it moves.**

- Fades and 8px to 16px slides. No parallax, no spring.
- **Nothing grows from below 0.9.** Something that appears from `scale-0` reads as a glitch, not an arrival; an entrance starts at 0.9 or 0.95, with a fade. A popover, a menu or a tooltip grows from its trigger (`origin-(--bits-*-transform-origin)`); a modal grows from the centre, because nothing on the page anchors it.
- **No scale on press or hover.** Every `Button` presses 1px down (`active:translate-y-px` in its base), and a card link that answers a press answers it the same way. Staff surfaces do not lift on hover either: the colour change is the hover.
- **A tooltip waits once.** The first one in a row waits 300ms, so a pointer crossing the screen does not set them off; the next one, opened within 300ms of it, opens at once and without its entrance. That only works within one provider, so there is one, in `routes/+layout.svelte`.
- **A drawer you can drag keeps vaul's physics** (500ms, `cubic-bezier(0.32, 0.72, 0, 1)`). It follows a finger, and its speed belongs to that gesture rather than to the ceiling above.
- `ease-emphatic` is for brand reveals only: the XP float, the diploma ceremony, the first-login welcome. These are the talent space's licence to overshoot, and they stay rare. A chat bubble is not one: bubbles arrive one after another all along a form.

**Less motion, not none.** Every non-trivial animation respects `prefers-reduced-motion`, and respecting it means moving less, not freezing: what moves stops moving, and what fades keeps fading, because a dialog that appears softly is still easier to follow than one that snaps in. Spinners and progress keep turning, since they carry a state. Confetti, being pure movement with nothing to read in it, does not fire at all. Where each part lives:

- **Svelte transitions** go through `#lib/motion` (`enter`, `stagger`, `stepIn`, `stepOut`, `fade`), which owns the durations and the reduced variant. `lint:design` refuses `svelte/transition` anywhere else.
- **View transitions** go through `#lib/motion/viewTransition.ts`, which decides when a change earns one (a change of page crossfades, a filter or a sort does not), and `layout.css` times them; `lint:design` refuses `startViewTransition` anywhere else. A crossfade is a fade, so it stays under reduced motion.
- **The `ui/` primitives and vaul** are covered by one block in `layout.css`, which zeroes their offsets and swaps vaul's slide for its fade.
- **A loop** (`animate-ping`, `pulse`, `bounce`) carries `motion-safe:`, and a component's own keyframes sit behind a `prefers-reduced-motion` query.

## Mascot

EpiDuck, the talent space's duck (#539), is an illustration and not interface,
which is the one reason he is allowed what the rest of this file refuses. His
doctrine (when he speaks, what he says, where he lives) is
[`.claude/rules/mascot.md`](.claude/rules/mascot.md); what concerns his look is
here.

**He is a cel-shaded toy with a sticker's outline.** He is modelled in Blender
and rendered flat: three tones per material (shade, base, light) under one sun
from the upper left, no shadow, no gradient, no texture, so at the header's
44px he reads as a shape and his colours stay the brand's. The white outline
goes round whatever he wears and scales with him. How he is rendered and
stacked is [`mascot.md`](.claude/rules/mascot.md) § Drawing.

**His colours are his own, written once.** `components/mascot/art/palette.json`
is the only place they exist, read by the script that renders him and by the
settings card's swatches, and no screen reads one as a role. Where the drawing
meets the charte its base tone uses the charte's value: the body is `epiBlue`,
the orange crest and scarf `epiTogether`, the pink scarf `epiTomorrow`. The
beak's red, the wing's lighter blue, the green scarf, his inks and every shade
and light tone are the character's own and are listed in the deviations below.
They do not change with the theme: his white outline is what keeps him legible
on a dark page, as a sticker would be.

**He has the one licence to move that a control never has.** A character on the
water moves all the time, and that is what makes him read as alive rather than
as an icon:

- he bobs (2.3 s, ease-in-out, forever) and swims at an unhurried 28 px/s
  between pauses;
- his dive and his way back up take 1.8 s each, the mockup's, overshooting on
  the way up;
- a tap squashes him (a scale, 320 ms) and a turn squeezes him flat and back
  (2 × 110 ms); good news makes him hop, up and a squash on landing (420 ms in
  the header, 480 ms on his stage), his eyes squeezed shut in joy for as long as
  he says it. These are the only scales this file allows, they belong to the
  character, and no control may borrow them: a button still presses 1px down.

In the header none of it blocks anything: he never covers a control, and his
bubble sits under him for five seconds and asks nothing. He stops swimming while he speaks,
so the bubble stays where it was said. When the header has scrolled above the
screen, his water is pinned to the screen for as long as he speaks, where the
header draws it on a page not scrolled: it comes in over `base` from 12px
above (a fade when less motion is asked), leaves over `fast`, and lets every
click through but the one on him. Asleep, he is under the water and nothing
marks the spot but the sleep button's « zz »: a talent who sends him to sleep
asked for calm, and bubbles rising from an empty stretch of header read as
coming from nowhere.

**His stage is the one celebration** (#540). XP earned and a level reached are
played in the middle of the screen with him drawn large, from an atlas rendered
for that size (`epiduck-stage.webp`), never the header's scaled up. What is won
comes first and his line after it: an amount pops and counts up (the XP
float's 2.2 s) as he hops, and pours into the bar of the talent's level, named
at both ends (0.4 s in, 0.8 s to fill); his line follows, 4 s in all. An amount
that crosses into a level fills its bar to the end, and the new badge comes out
of it with confetti and a second hop, then his one line, 5.6 s in all. The bar
never appears without an amount filling it. A level with no amount to show is
its badge alone. A badge the talent earned (#556) is a third scene, with
nothing of the amount's in it, because a badge is an object and not a
quantity. Each badge has its moment: its silhouette stands alone (0.4 s) and
he looks up at it, his eyes open for once; its sticker is pressed onto it
(0.32 s, `ease-emphatic`, from a little larger and never from below 0.9),
catches the light (a brightness that settles, 0.48 s) and sends a white ring
out from under it (0.56 s, from its own size, fading), as he hops and his joy
comes back; then « Nouveau badge » and its name. Above the sticker an overline
counts the talent's collection, « Mon Epidex 7 / 22 », and goes up by one as
each sticker lands: the moment ends on where the badge went. Alone, his line
follows, 5.1 s in all, 6.5 s where the scene offers the way to the collection:
under his bubble, « Voir tous mes badges » in `overlay`, the action a dark
surface takes, held as long as a bubble of his in the header (5 s). It is the
one control the stage ever draws, and never on Mon parcours, where the
collection already is. No bar and no confetti, which stay the signs of XP and
of a level, so the two kinds of badge are never taken for each other. Several
badges are one scene: the first four each have that moment in turn, held 1 s
on their name, then all of them gather on one sheet, where those past the
fourth land together, each sticker 0.12 s after the last (1.2 s at most) and
smaller as they grow in number, so the sheet keeps to the room above him; the
sheet counts them, and his one line is for the lot. A sticker stands on the
dark by its own white outline, as he does. The stage is an `.on-dark` surface over `epiDark` at 90%, not the
dialogs' `bg-black/50`: the talent pages are white cards, and a white card on a
grey veil over them could not be told apart. Nothing on it sits on a card; the
badge and the level's name stand on the dark, and his white outline and his
bubble carry him. The amount and its bar, then the badge, share one room above him
and his line has its room below him from the first beat, so nothing he stands
in moves. One beat at a time, and a tap or Escape moves on: it is the only
moment he covers the page, and it asks nothing. When it ends the stage fades
away around him (320 ms) while he flies and shrinks back onto his spot in the
header (650 ms), where his header self has waited still, so there is never two
of him. It is rare on purpose: XP, a level and a badge.

**His invitation is the one thing he asks** (#566): an event's feedback. He
flies from the header to the bottom right of the screen (the stage's flight
back, 650 ms, reversed), 96px tall, and his bubble opens above him once he has
landed: the event's name in an overline, his line, then « Donner mon avis » in
`default` and « Plus tard » in `ghost`. 336px wide, the screen's width less its
margins on a phone. No veil, and only the bubble takes clicks: the page stays
live under it, and it waits for an answer rather than timing out. There he bobs
and blinks as in the header. Put off, he flies back, and a 24px « … » bubble
over his back keeps the question at hand on every page, hidden while he speaks:
a sign and not a button, since the whole of him is the target.
Asleep or asked for less motion, he fades in and out instead of flying. After a
celebration he swims in the header for 4 s before he flies down.

**His bubble is a speech bubble** (`MascotBubble`): the card's surface with a
2px `primary` outline and a tail pointing at him, his words in the mono face,
bold, in `primary`. One shape wherever he speaks, so the words read as his and
never as the page's. Where he is drawn in a page (the welcome screen, a
check-in), he and his bubble are rendered with the page and enter by CSS from
the first paint, the bubble after his entrance: they hold their room from the
start, and the page under them never moves.

**Less motion, still a duck.** Asked for less motion, he sits still where he
was, does not bob, hop, squash or follow the pointer, and his dives are 200 ms
fades. His joy stays in his eyes. His bubble fades in like any other entrance;
on his stage there is no confetti, no count-up, no sticker landing, light or
ring, no look up and no flight back, and what appears fades.

**Where he is drawn**: the talent header, his stage, his invitation, the
welcome screen (where he comes out of the water to introduce himself) and a
successful check-in, the talent's « Mon EpiDuck » card, and the avatar of a questionnaire that names no
persona of its own. Never in the staff or parent spaces, whose headers do not
carry him.

## Accessibility

WCAG AA is a floor, not a goal, and it is the reason several values in this file
differ from the charte.

- Text under 24px: 4.5:1. Text 24px and up, or 19px bold: 3:1. UI borders and icons: 3:1.
- Every token pair in Colors is measured. If a combination is not listed there, measure it before shipping it.
- One focus treatment, always visible, never removed without a drawn replacement.
- Every interactive element has an accessible name. Icons are `aria-hidden`, so the name lives on the control.
- Talent and parent surfaces are used on phones by minors and by adults who are not IT staff: 44px minimum touch target, and never a hover-only affordance.
- Color is never the only carrier of state. A status needs a glyph or a word next to the dot.
- **Opacity is a contrast decision.** `text-muted-foreground/60` is not a shade, it is 2.6:1, and on a control it reads as disabled. Dim a decorative glyph if you must; never the label of something clickable.

## Deviations from the charte, and why

Each of these is a print rule that failed a screen job. Nothing here is an
oversight, and nothing here should be "fixed" back.

| Deviation | Charte says | Jump does | Why |
| --- | --- | --- | --- |
| Ink variants of the accents | Four vivid accents | Each accent has a darkened text variant | The vivid values sit between 1.3:1 and 3.1:1 on white. A poster has no 12px label; every screen here does. |
| Light theme by default | Full-bleed blue or white | Light surfaces, blue reserved for hero and celebration | Staff read cohort tables all day. The DS app mockup is dark-first; we keep dark as an equal option rather than the default. |
| A dark theme at all | Not addressed | Four spaces support dark | Long sessions, and it costs nothing once colors come from tokens. |
| Success and warning colors | No success state; blue for success, orange for error | Four status colors, all traced to a brand hue | Six tables need "synced", "queued", "failed". Reusing blue for success collides with blue as the structural color. |
| Sans-serif buttons | Space Mono buttons | IBM Plex Sans bold uppercase | Mono uppercase French labels break a dense toolbar. The mono voice moves to the overline layer. |
| 12px and 16px radii in talent and parent | 0 to 4px, square | Soft corners on those two spaces only | The audience is 15-year-olds and their parents, on a phone, in a moment that should feel welcoming rather than administrative. Staff spaces stay square, so the brand's rigidity is still visible where the volume of the product lives. |
| Emoji in talent copy | No emoji | Allowed in talent copy only | The charte's substitutes are typographic and read as technical. A reward toast for a 15-year-old is the one place a `🎉` outperforms a `_`. |
| Anton for numbers, conditionally | Anton for all display | Anton only for figures that do not tick | Measured: Anton has no tabular figures, so a countdown drifts 20px per tick. |
| EpiDuck's own colours | Four accents and their tints | The mascot's beak is red (`#E52521`), his wing a lighter blue, one scarf green, his eyes and glasses near-black inks, and a shade and a light tone for each, all in `art/palette.json` | He is an illustration drawn before this file knew him, and a duck with an orange beak stops being the one the PO chose. No screen reads these values as roles, so they add no hue to the interface. |
| Magenta as the admin signature | Magenta is the vision accent, used sparingly | Admin page titles, active nav and tile accents are magenta | Two staff spaces sit one click apart and are easy to confuse. A per-space accent is the cheapest orientation cue there is, and it uses the palette rather than adding to it. |

### Rejected

- **The design system's `sales/` and `eso/` mockups as a token source.** They ship gradient text, neon glow shadows and a starfield 404. Their light-mode block is worth mining for AA values; their component CSS is not.
- **A space metaphor anywhere.** The DS mockup has an astronaut 404. Jump's talent voice does not use space metaphors.
- **`--epi-teal-solid` (`#14b8a6`).** It was a good instinct, that the neon green is unreadable on light, resolved with a Tailwind `teal-500`: a hue that is not Epitech's, and still only 2.49:1. `epiTechInk` is the same instinct with a brand hue and 5.42:1.
- **`--header-bg` and `--header-foreground`.** Declared in `layout.css`, never applied. Three spaces each hand-roll a different header. Delete the tokens or use them; do not leave a token that lies about `epiBlue`.
