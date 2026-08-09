/**
 * Runtime branding for this deployment.
 *
 * One deployment serves one association, so branding is configuration held in
 * the backend's SystemSetting rows rather than a tenant dimension. This module
 * is the single place the frontend reads it.
 *
 * The defaults below mirror `backend/src/settings/branding.ts` exactly — keep
 * the two in step. They are what renders when the backend is unreachable or a
 * field was never set, following the same degrade-to-placeholder contract as
 * `lib/public-api.ts`.
 *
 * They are the original deployment's values on purpose (see the backend file
 * for why), which means a new association renders them until it configures its
 * own in Settings → Association Info.
 */

export interface Branding {
  name: string;
  fullName: string;
  institution: string;
  logoUrl: string;
  faviconUrl: string;
  ogImageUrl: string;
  siteUrl: string;
  tagline: string;
  description: string;
  email: string;
  phone: string;
  address: string;
  colors: {
    primary: string;
    primaryDark: string;
    accent: string;
    accentText: string;
    surface: string;
    surfaceTint: string;
    line: string;
    ink: string;
    body: string;
    dashboard: string;
    dashboardAccent: string;
  };
  fonts: {
    display: string;
    body: string;
  };
  /** Feeds --radius; globals.css derives sm/md/lg/xl from it with calc(). */
  radius: string;
  /** Association default. A signed-in user's own choice takes precedence. */
  theme: ThemeChoice;
}

export type ThemeChoice = 'light' | 'dark' | 'system';

export const THEME_CHOICES: ThemeChoice[] = ['light', 'dark', 'system'];

export function isThemeChoice(value: string): value is ThemeChoice {
  return (THEME_CHOICES as string[]).includes(value);
}

export const DEFAULT_BRANDING: Branding = {
  name: 'GESA-UENR',
  fullName: "Ghana Engineering Students' Association",
  institution: 'University of Energy and Natural Resources, Sunyani',
  logoUrl: '/logo.png',
  faviconUrl: '/favicon.ico',
  ogImageUrl: '/og-image.png',
  siteUrl: 'https://gesauenr.com',
  tagline: "Ghana Engineering Students' Association",
  description:
    "Official website of the Ghana Engineering Students' Association at the " +
    'University of Energy and Natural Resources, Sunyani — announcements, events, ' +
    'executives, opportunities, photo gallery, and secure dues payment.',
  email: '',
  phone: '',
  address: '',
  colors: {
    primary: '#6E1423',
    primaryDark: '#591019',
    accent: '#C9A63F',
    accentText: '#8A6D1E',
    surface: '#FEFDFB',
    surfaceTint: '#F4F0E8',
    line: '#E8E2D7',
    ink: '#211B15',
    body: '#4F473D',
    dashboard: '#0F172A',
    dashboardAccent: '#F59E0B',
  },
  fonts: {
    display: 'Spectral',
    body: 'Public Sans',
  },
  radius: '0.5rem',
  theme: 'light',
};

// Only 6-digit hex survives the backend's validator. Re-checking here means a
// value written directly to the database can't inject CSS either, since these
// are interpolated into a <style> tag served to every visitor.
const HEX = /^#[0-9a-fA-F]{6}$/;
const RADIUS = /^[0-9]+(\.[0-9]+)?rem$/;
const safe = (value: string, fallback: string) =>
  HEX.test(value) ? value : fallback;

/**
 * The design tokens as `[variable, value]` pairs.
 *
 * Both design systems already resolve through variables — the dashboard via
 * `@theme inline` in globals.css, the public site via `lib/public-theme.ts`,
 * whose tokens are `var(--brand-*)` references. Overriding them rebrands
 * everything without touching a component.
 *
 * Shared by the `:root` stylesheet the layout writes and the appearance
 * designer, which applies the same variables to a preview wrapper instead so
 * an unsaved draft never leaks into the surrounding dashboard.
 */
export function brandingCssVarPairs(branding: Branding): [string, string][] {
  const c = branding.colors;
  const d = DEFAULT_BRANDING.colors;

  return [
    // These are the *configured* values, not the tokens components read.
    // globals.css derives --brand-primary, --brand-surface and friends from
    // them, differently per theme — a deep maroon has to lighten against a
    // dark background, and the light surfaces have no place there at all.
    //
    // The indirection is what makes theming work at all. Writing --brand-*
    // straight onto :root here would tie with the .dark block on specificity
    // (both match <html>) and be decided by stylesheet order, and would beat
    // any .dark rule outright on the designer's preview element, where these
    // land as an inline style.
    ['--brand-primary-config', safe(c.primary, d.primary)],
    ['--brand-primary-dark-config', safe(c.primaryDark, d.primaryDark)],
    ['--brand-accent-config', safe(c.accent, d.accent)],
    ['--brand-accent-text-config', safe(c.accentText, d.accentText)],
    ['--brand-surface-config', safe(c.surface, d.surface)],
    ['--brand-surface-tint-config', safe(c.surfaceTint, d.surfaceTint)],
    ['--brand-line-config', safe(c.line, d.line)],
    ['--brand-ink-config', safe(c.ink, d.ink)],
    ['--brand-body-config', safe(c.body, d.body)],
    // Dashboard chrome is already a dark colour by nature, so it is used as
    // configured in both themes rather than derived.
    ['--navy-950', safe(c.dashboard, d.dashboard)],
    ['--amber-accent', safe(c.dashboardAccent, d.dashboardAccent)],
    // Only a rem length from the catalog's fixed option list reaches this,
    // but it is re-checked for the same reason the colours are: a value
    // written straight to the database bypasses the API validator.
    [
      '--radius',
      RADIUS.test(branding.radius) ? branding.radius : DEFAULT_BRANDING.radius,
    ],
  ];
}

export function brandingCssVariables(branding: Branding): string {
  const pairs = brandingCssVarPairs(branding);
  return `:root{${pairs.map(([k, v]) => `${k}:${v}`).join(';')}}`;
}

/** The same variables as an inline style object, for scoping to one element. */
export function brandingCssVarStyle(branding: Branding): React.CSSProperties {
  return Object.fromEntries(brandingCssVarPairs(branding)) as React.CSSProperties;
}
