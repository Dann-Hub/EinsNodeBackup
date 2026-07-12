# Design reference

The frontend has **two deliberately separate design systems**: the public GESA-UENR site
(editorial, warm, serif display type) and the admin dashboard (utilitarian "Modern Navy").
Don't mix their palettes or type — a maroon button in the dashboard or a navy panel on the
public site is a bug.

## Public site (`/`, `/announcements`, `/events`, `/executives`, `/gallery`, `/opportunities`, payment pages)

### Chrome

Every public page renders inside `components/PublicShell.tsx`: sticky white `GesaNav` on top,
maroon `SiteFooter` at the bottom, and the Newsreader font variable. PublicShell also owns the
**responsive overrides** — an inline `<style>` block that collapses the `g-*` layout classes at
`max-width: 860px`. There is no per-breakpoint Tailwind on these pages; desktop styles are written
directly and mobile is handled by the `g-*` classes (`g-pad`, `g-hero`, `g-grid3`, `g-cards4`,
`g-leaders`, `g-gallery`, `g-split`, `g-portal`, `g-newsletter`, `g-footer`). New public sections
should reuse these classes so they inherit the mobile behavior; a new layout shape means adding a
`g-*` rule to PublicShell's style block.

### Typography

- **Display / headings**: Newsreader (serif), loaded in PublicShell via `next/font`
  (weights 400/500/600, italic available), used as
  `font-[family-name:var(--font-newsreader)]`. Homepage h1 is 58px (36px mobile), section
  headings 34px at weight 500 — medium, never bold.
- **Body/UI**: Inter, inherited from the root layout. Small UI text runs 13–14.5px;
  eyebrow labels are 12.5px semibold uppercase with `tracking-[0.14em]`.

### Palette (all `oklch`, written inline as Tailwind arbitrary values)

| Role | Value |
| --- | --- |
| Maroon — brand, links, CTAs, footer & portal-band background | `oklch(32% 0.13 20)` |
| Gold — secondary CTA (portal "Sign in"), footer accents | `oklch(72% 0.13 85)` |
| Gold badge tint / text | `oklch(95% 0.04 85)` / `oklch(45% 0.09 85)` |
| Ink (headings) | `oklch(18% 0.01 80)` |
| Body text | `oklch(40% 0.01 80)` |
| Muted / faint text | `oklch(48–60% 0.01 80)` |
| Hairline borders | `oklch(90–92% 0.01 80)` |
| Tinted section background | `oklch(98% 0.005 80)` |
| Text on maroon | white, or `oklch(85–88% 0.02–0.03 20)` for secondary |

The neutrals all sit on hue 80 (warm), not pure gray — keep that hue when adding shades.
`const maroon = 'oklch(32% 0.13 20)'` is re-declared per file (page.tsx, GesaNav, SiteFooter…);
there is no shared token module for the public palette (unlike the dashboard).

### Recurring patterns

- **SectionHeading** (homepage-local component): Newsreader 34px title left, optional maroon
  "View all →" link right, `mb-[34px]`.
- **PageHeader** (`components/PageHeader.tsx`): title + subtitle header used by the public
  subpages.
- **SpotlightSection**: photo + prose spotlight; `tinted` adds the off-white background,
  `reverse` flips photo side. Homepage order: hero carousel → personality spotlight (tinted) →
  patron spotlight (reverse) → announcements → upcoming events → recent events → opportunities →
  maroon members-portal band (gold CTA) → leadership → gallery tiles → newsletter strip.
- **Gallery** is Pixieset-inspired: `/gallery` is a centered wordmark over a grid of square
  cover cards (2/3/4 columns by width); `/gallery/[slug]` renders `CollectionGallery`.
- Cards use `rounded-[12px]`–`rounded-[16px]` (cards/bands) or `rounded-[9px]` (buttons, small
  chips). Cards keep hairline borders but gain a soft warm shadow on hover
  (`hover:shadow-[0_16px_34px_-22px_rgba(40,20,10,0.45)]`); portrait photos (spotlights,
  leadership) carry a resting shadow of the same family.

## Admin dashboard (`/dashboard/*`)

"Modern Navy" theme. Unlike the public site, its palette **is tokenized**: CSS variables in
`app/globals.css` `:root`, exposed to Tailwind via `@theme inline` — use the utility names, not
raw oklch:

- Surfaces: `navy-950/900/800` (sidebar/chrome), `panel`, `panel-alt`, `card`
- Text: `ink`, `ink-muted`, `ink-faint` and the `ink-inverse*` set for dark surfaces
- Borders: `line`, `line-soft`
- Accent: `amber-accent`; status: `danger`, `success`, and the `badge-{green,blue,amber}-{bg,text}` pairs

Display font for dashboard headings is Space Grotesk (`--font-display`, loaded in the root
layout).

## Cross-cutting conventions

- Fonts load only through `next/font/google` (Inter + Space Grotesk in the root layout,
  Newsreader in PublicShell) — never a `<link>` to external font CSS.
- Remote images go through `next/image`; allowed hosts are pinned in `next.config.ts`
  (`storage.googleapis.com` for uploads, `sis.uenr.edu.gh` for member portraits). Gallery photos
  additionally redirect to Google's CDN (`lh3.googleusercontent.com`) via the backend.
- Head/SEO metadata conventions (title template, canonicals, OG defaults) are described in
  `CLAUDE.md` → Frontend; the shared identity strings live in `lib/site.ts`.
