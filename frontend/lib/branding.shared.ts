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
};

// Only 6-digit hex survives the backend's validator. Re-checking here means a
// value written directly to the database can't inject CSS either, since these
// are interpolated into a <style> tag served to every visitor.
const HEX = /^#[0-9a-fA-F]{6}$/;
const safe = (value: string, fallback: string) =>
  HEX.test(value) ? value : fallback;

/**
 * The palette as CSS custom properties on :root.
 *
 * Both design systems already resolve through variables — the dashboard via
 * `@theme inline` in globals.css, the public site via `lib/public-theme.ts`,
 * whose tokens are `var(--brand-*)` references. Overriding them here rebrands
 * everything without touching a component.
 */
export function brandingCssVariables(branding: Branding): string {
  const c = branding.colors;
  const d = DEFAULT_BRANDING.colors;

  const vars: [string, string][] = [
    ['--brand-primary', safe(c.primary, d.primary)],
    ['--brand-primary-dark', safe(c.primaryDark, d.primaryDark)],
    ['--brand-accent', safe(c.accent, d.accent)],
    ['--brand-accent-text', safe(c.accentText, d.accentText)],
    ['--brand-surface', safe(c.surface, d.surface)],
    ['--brand-surface-tint', safe(c.surfaceTint, d.surfaceTint)],
    ['--brand-line', safe(c.line, d.line)],
    ['--brand-ink', safe(c.ink, d.ink)],
    ['--brand-body', safe(c.body, d.body)],
    // Dashboard chrome: globals.css defines these, we re-point them.
    ['--navy-950', safe(c.dashboard, d.dashboard)],
    ['--amber-accent', safe(c.dashboardAccent, d.dashboardAccent)],
  ];

  return `:root{${vars.map(([k, v]) => `${k}:${v}`).join(';')}}`;
}
