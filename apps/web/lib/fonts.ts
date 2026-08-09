/**
 * The font families an association can pick between.
 *
 * docs/design.md forbids pulling font CSS at runtime, and next/font only
 * accepts literal arguments at module scope — so a configured family cannot be
 * loaded on demand. Instead every family in the branding catalog is declared
 * here at build time and the *chosen* one is switched on by className, which
 * is why `brand.font.*` is a picker rather than free text.
 *
 * Keep this list in sync with DISPLAY_FONTS / BODY_FONTS in
 * `backend/src/settings/branding.ts` — the validator rejects anything else, so
 * a family missing here can never be selected, and a family added there
 * without being added here would fall back to the default.
 *
 * All are `preload: false` on purpose: preload emits a <link rel="preload">
 * for every declared family, which would fetch nine of them on every page to
 * use two. Their @font-face rules still ship in the stylesheet, but a browser
 * only downloads the faces a matched rule actually references — so the cost of
 * the eight unpicked families is a few hundred bytes of CSS, not eight
 * downloads. The tradeoff is that the picked pair isn't preloaded either;
 * `display: 'swap'` keeps text visible while it arrives.
 */
import {
  Inter,
  Newsreader,
  Playfair_Display,
  Public_Sans,
  Source_Sans_3,
  Space_Grotesk,
  Spectral,
  Work_Sans,
} from 'next/font/google';

// Every option object below is written out in full. next/font is compiled by
// an SWC transform that reads these arguments statically, so it rejects a
// spread of shared defaults ("Unexpected spread") even though TypeScript is
// perfectly happy with one. The repetition is the price of that.
//
// Two options are uniform on purpose and should stay that way when a family is
// added: `display: 'swap'` (the picked pair isn't preloaded, so text must stay
// visible while it arrives) and `preload: false` (see the note above).

// Spectral is the only one of these without a variable axis on Google Fonts,
// so it needs its weights enumerated. Italic is listed for the families that
// have a true italic — the editorial design leans on it for pull quotes.
const spectral = Spectral({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-spectral',
});

const newsreader = Newsreader({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  style: ['normal', 'italic'],
  variable: '--font-newsreader',
});

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  style: ['normal', 'italic'],
  variable: '--font-playfair-display',
});

// Space Grotesk has no italic cut; asking for one throws at build time.
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  variable: '--font-space-grotesk',
});

// Inter is the exception to `preload: false`: the dashboard design system uses
// it as its base face on every authenticated page regardless of branding, so
// it is always fetched and preloading it costs nothing extra.
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  preload: true,
  style: ['normal', 'italic'],
  variable: '--font-inter',
});

const publicSans = Public_Sans({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  style: ['normal', 'italic'],
  variable: '--font-public-sans',
});

const sourceSans3 = Source_Sans_3({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  style: ['normal', 'italic'],
  variable: '--font-source-sans-3',
});

const workSans = Work_Sans({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  style: ['normal', 'italic'],
  variable: '--font-work-sans',
});

/**
 * The dashboard shell's own faces, which are not brand-configurable: Inter as
 * the base and Space Grotesk behind `--font-display` in globals.css. They are
 * declared here rather than in the root layout so that picking one of them as
 * a brand font reuses this instance instead of downloading the family twice.
 */
export const appShellFonts = {
  className: `${inter.className} ${inter.variable} ${spaceGrotesk.variable}`,
};

interface LoadedFont {
  /** Class that defines the family's CSS variable on the element. */
  variable: string;
  /** The variable itself, for pointing --font-display / --font-body at it. */
  cssVar: string;
}

const f = (font: { variable: string }, cssVar: string): LoadedFont => ({
  variable: font.variable,
  cssVar,
});

export const DISPLAY_FONTS: Record<string, LoadedFont> = {
  Spectral: f(spectral, '--font-spectral'),
  Newsreader: f(newsreader, '--font-newsreader'),
  'Playfair Display': f(playfairDisplay, '--font-playfair-display'),
  'Space Grotesk': f(spaceGrotesk, '--font-space-grotesk'),
  Inter: f(inter, '--font-inter'),
};

export const BODY_FONTS: Record<string, LoadedFont> = {
  'Public Sans': f(publicSans, '--font-public-sans'),
  Inter: f(inter, '--font-inter'),
  'Source Sans 3': f(sourceSans3, '--font-source-sans-3'),
  'Work Sans': f(workSans, '--font-work-sans'),
};

const DEFAULT_DISPLAY = DISPLAY_FONTS.Spectral;
const DEFAULT_BODY = BODY_FONTS['Public Sans'];

/**
 * Every family's variable class at once.
 *
 * Only the appearance designer needs this: its preview has to render any pair
 * the admin hovers over, not just the saved one, so all the variables must be
 * defined on that subtree. Elsewhere, applying only the chosen pair is the
 * point — see the preload note at the top of this file. The browser still
 * downloads only the families a matched rule actually references, so the extra
 * classes cost nothing until a font is previewed.
 */
export const allFontVariableClasses = Array.from(
  new Set(
    [...Object.values(DISPLAY_FONTS), ...Object.values(BODY_FONTS)].map(
      (f) => f.variable,
    ),
  ),
).join(' ');

/**
 * Resolves a configured pair into the classes and variables to apply.
 *
 * An unknown name falls back rather than throwing: branding comes from the
 * database, and a value written directly to a row bypasses the API validator.
 */
export function resolveFonts(displayName: string, bodyName: string) {
  const display = DISPLAY_FONTS[displayName] ?? DEFAULT_DISPLAY;
  const body = BODY_FONTS[bodyName] ?? DEFAULT_BODY;

  // Both classes, so both variables are defined; deduped when the same family
  // is picked for each, since applying one class twice is pointless.
  const className =
    display.variable === body.variable
      ? display.variable
      : `${display.variable} ${body.variable}`;

  return {
    className,
    displayVar: display.cssVar,
    bodyVar: body.cssVar,
    /** Ready to spread into a style prop: the two roles the design uses. */
    style: {
      '--font-display-active': `var(${display.cssVar})`,
      '--font-body-active': `var(${body.cssVar})`,
    } as React.CSSProperties,
  };
}
