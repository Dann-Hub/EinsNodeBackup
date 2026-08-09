# Design reference

The frontend has **two deliberately separate design systems**: the public site (editorial, warm,
serif display type) and the admin dashboard (utilitarian "Modern Navy"). Don't mix their palettes
or type — a brand-primary button in the dashboard, or navy chrome on the public site, is a bug.

Both are now **fully tokenized and themeable**. Nothing below should be written as a literal
colour: every surface, text and border resolves through a CSS custom property so that (a) each
association can rebrand without a code change, and (b) light and dark both work.

## The token pipeline

```
brand.* rows (database)
   └─ GET /api/branding ─ lib/branding.ts ─ brandingCssVarPairs()
        └─ writes --brand-*-config onto :root  (app/layout.tsx <style>)
             └─ app/globals.css derives the real tokens, per theme:
                  :root { --brand-primary: var(--brand-primary-config, …) }
                  .dark { --brand-primary: color-mix(… 38%, white) }
                       └─ components read --brand-* (directly, or via lib/public-theme.ts)
```

**Why the `-config` indirection matters.** Branding used to write `--brand-primary` &c. straight
onto `:root`. A `.dark` block cannot reliably override that — both selectors match `<html>`, so
stylesheet order decides — and an inline style (which is how the appearance designer scopes a
draft) beats any class rule outright. Splitting "what the admin configured" from "what the theme
derives" fixes both. It is also what lets the designer preview one theme while you work in another.

If you add a brand-configurable colour: add it to the catalog (`apps/server/src/settings/branding.ts`),
emit it as `--x-config` in `brandingCssVarPairs`, then derive `--x` in **both** the `:root` and
`.dark` blocks of `globals.css`.

## Theming (light / dark)

Resolution order, implemented in `context/ThemeContext.tsx`:

1. the user's own choice — `localStorage['einsnode-theme']`, set from the topbar toggle
2. the association default — `brand.theme` (`light` | `dark` | `system`)
3. `prefers-color-scheme`, when either of the above says `system`

`brand.theme` defaults to **`light`**, not `system`: the app was light-only until this landed, so
following the OS would silently flip an existing deployment to dark for some of its members.

- The `.dark` class is applied **before first paint** by an inline, synchronous script
  (`lib/theme.ts` → `themeScript()`), inlined by the root layout. Anything deferred lets the
  browser paint light first, and a white flash on every navigation is worse than no dark mode.
  That script lives outside the `'use client'` module because a server component has to call it.
- `ThemeProvider` reads localStorage and the media query through `useSyncExternalStore`, which is
  the right primitive for state that lives outside React: it avoids both a hydration mismatch and
  a setState-in-effect cascade.
- `color-scheme` is declared in CSS (`light` on `:root`, `dark` on `.dark`) so form controls and
  scrollbars follow. It is deliberately *not* assigned from JS: writing it onto `<html>` produced
  a style attribute the server never rendered, and so a hydration mismatch.
- `<html>` carries `suppressHydrationWarning` because the script's `class="dark"` is a genuine,
  intended difference between server markup and the live DOM. It scopes to that element's own
  attributes; children are still checked.

### What is configurable vs. fixed in dark

Brand **hues** stay whatever the association configured, lifted toward white with `color-mix` so a
deep maroon or navy is still legible on a dark ground. Surfaces and text are a **fixed neutral
ramp**, not configuration: authoring a dark counterpart for eleven arbitrary light colours is
design work no settings page can do, and products that get this right (GitHub, Linear) pair a
brand accent with designed dark greys.

One trap to know about: `--brand-primary-deep` (the footer) **darkens** in dark mode while
`--brand-primary-dark` (button hover) lightens. They were one token until the footer turned pink —
if a token names a *surface that white text sits on*, it must not be lightened.

### Rules when adding UI

- Never `bg-white`, `text-slate-*`, `bg-gray-*`, or a literal hex for a surface/text/border.
  Use the tokens below. The exceptions, which are correct in both themes and deliberately left
  alone, are: switch thumbs (`bg-white` on a coloured track), a white circle backing a logo on
  dark chrome, and `bg-white/10`-style translucent overlays on chrome.
- Content sitting on the **navy chrome or the maroon footer** — dark in both themes — uses the
  `ink-inverse*` ramp, not `ink`. Getting this backwards is what made the login panel dark-on-dark.
- Sticky/blurred bars use `T.bgTranslucent` (a `color-mix` of the theme's own surface), never a
  baked `rgba(254,253,251,…)`.

## Public site

Chrome: every public page renders inside `components/PublicShell.tsx` — sticky `PublicNav`,
`SiteFooter`, and the **responsive overrides**, an inline `<style>` block that collapses the `g-*`
layout classes at `max-width: 860px`. There is no per-breakpoint Tailwind on these pages; desktop
styles are written directly and mobile is handled by `g-pad`, `g-hero`, `g-grid3`, `g-cards4`,
`g-leaders`, `g-gallery`, `g-split`, `g-portal`, `g-newsletter`, `g-footer`. A new layout shape
means adding a `g-*` rule to that block.

### Tokens — `lib/public-theme.ts`

Import `T` and use it in inline styles (`style={{ color: T.ink }}`). Every entry is a
`var(--brand-*, fallback)` reference, which is precisely what lets inline styles follow a
class-based theme — no other mechanism would reach them.

| Group | Tokens |
|---|---|
| Surfaces | `bg`, `tint`, `tintDeep`, `card`, `bgTranslucent`, `tintDeepTranslucent` |
| Lines | `line`, `lineSoft`, `lineStrong` |
| Brand | `maroon`, `maroonDark` (hover), `maroonDeep` (footer — dark in both themes) |
| Accent | `gold`, `goldCta`, `goldCtaHover`, `goldCtaText`, `goldText`, `goldBadgeBg`, `goldLight` |
| Text | `ink`, `inkStrong`, `inkCard`, `body`, `bodySoft`, `muted`, `faint`, `fainter` |
| Category chips | `internship*`, `graduate*`, `grant*` |

The names (`maroon`, `gold`) are historical — they carry whatever primary/accent the association
configured. Nine of these are admin-configurable; the rest are derived neutrals, deliberately not
exposed as settings so rebranding stays a five-field job rather than a forty-field chore.

### Typography

Both faces are **configurable**, from a set bundled at build time (`lib/fonts.ts`):

- Display: Spectral, Newsreader, Playfair Display, Space Grotesk, Inter
- Body: Public Sans, Inter, Source Sans 3, Work Sans

The root layout resolves `brand.font.*` into `--font-display-active` / `--font-body-active`;
use those, or the `.f-serif` class for display type. Never reference a specific family variable
(`--font-spectral`) — it is only defined when that family happens to be the one selected.

`next/font` compiles through an SWC transform that reads its arguments statically, so each family's
options are written out in full; a spread of shared defaults fails the build with
"Unexpected spread". All are `preload: false` except Inter (always used by the dashboard) —
preloading nine families to use two would be nine downloads a page.

### Shape

`brand.radius` drives `--radius`, from which `globals.css` derives `--radius-sm/md/lg/xl`.
~790 usages resolve through those. Roughly 92 hand-tuned `rounded-[Npx]` values on the public site
**do not** follow it — converting them would shift the current design, so they were left; prefer
`rounded-lg` &c. in new code.

## Admin dashboard (`/dashboard/*`)

"Modern Navy". Palette is CSS variables in `app/globals.css` `:root`, exposed to Tailwind via
`@theme inline` — use the utility names, never raw oklch:

- Surfaces: `navy-950/900/800` (sidebar/chrome), `panel`, `panel-alt`, `card`
- Text: `ink`, `ink-muted`, `ink-faint`, and the `ink-inverse*` set for dark surfaces
- Borders: `line`, `line-soft`
- Accent: `amber-accent`; status: `danger`, `success`, `badge-{green,blue,amber}-{bg,text}`

`navy-950` and `amber-accent` are re-pointed by branding (`brand.color.dashboard` /
`dashboardAccent`) and are used **as configured in both themes** — the chrome is a dark colour by
nature, so it needs no dark variant.

Display font for dashboard headings is Space Grotesk (`--font-display`).

## The appearance designer (`/dashboard/settings/appearance`)

A full-bleed route (opted out of the dashboard chrome via `FULL_BLEED_PATHS` in
`dashboard/layout.tsx`, after the auth checks) modelled on shadcn's `/create`: a control rail on
the left, a live preview on the right.

- **Palettes** (`lib/palettes.ts`) — eight named sets of all eleven colours. Which one is
  "selected" is *derived* by comparing values (`matchPalette`), never stored: a remembered id
  would drift from the colours it claims to describe.
- **Presets** (`lib/presets.ts`) — a whole look: palette + type pairing + radius. Also
  `encodePreset`/`decodePreset` for copy-paste share codes (`brand_…`), fully re-validated on
  paste since a code is user input from outside the app.
- **Preview** — five surfaces (public, components, dashboard, receipt, email), each a *mock* that
  reads the same tokens the real surface does. The draft's variables are scoped to the preview
  wrapper rather than `:root`, and the wrapper carries its own `dark` class, so an admin can
  inspect either theme without changing their own session and nothing leaks into the dashboard
  they are standing in.

## Cross-cutting conventions

- Fonts load only through `next/font/google` — never a `<link>` to external font CSS, and never a
  runtime stylesheet. This is why typography is a picker over bundled families rather than free text.
- Remote images go through `next/image`. Allowed hosts are pinned in `next.config.ts`:
  `storage.googleapis.com` (uploads) plus a pattern **derived from**
  `NEXT_PUBLIC_MEMBER_PHOTO_BASE_URL`, so each deployment points at its own institution's portrait
  service — or none. Gallery photos additionally redirect to `lh3.googleusercontent.com` via the
  backend. An association's logo renders through `components/BrandLogo.tsx`, which is
  `unoptimized` on purpose: a white-label logo can live on any host.
- Identity strings come from branding (`getBranding()` server-side, `useBranding()` in client
  components) — there is no `lib/site.ts`. Metadata conventions are in `CLAUDE.md` → Frontend.
