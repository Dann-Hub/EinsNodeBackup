import 'server-only';

import { DEFAULT_BRANDING, isThemeChoice, type Branding } from './branding.shared';

export { DEFAULT_BRANDING, brandingCssVariables } from './branding.shared';
export type { Branding } from './branding.shared';

const API_URL =
  process.env.BACKEND_INTERNAL_API_URL ||
  (process.env.NEXT_PUBLIC_BACKEND_API_URL?.startsWith('http')
    ? process.env.NEXT_PUBLIC_BACKEND_API_URL
    : 'http://localhost:3001/api');

// Branding drives the root layout, so a long cache would mean a rebuild to
// change a logo. 60s matches the rest of the public data fetches.
const REVALIDATE_SECONDS = 60;

function pick(
  raw: Record<string, string>,
  key: string,
  fallback: string,
): string {
  const value = raw[key];
  return typeof value === 'string' && value.trim() ? value : fallback;
}

export async function getBranding(): Promise<Branding> {
  let raw: Record<string, string> = {};

  try {
    const res = await fetch(`${API_URL}/branding`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (res.ok) raw = (await res.json()) as Record<string, string>;
  } catch {
    // Backend unreachable — fall through to defaults rather than failing the
    // whole page render. Same contract as lib/public-api.ts.
  }

  const d = DEFAULT_BRANDING;

  return {
    name: pick(raw, 'brand.name', d.name),
    fullName: pick(raw, 'brand.fullName', d.fullName),
    institution: pick(raw, 'brand.institution', d.institution),
    logoUrl: pick(raw, 'brand.logoUrl', d.logoUrl),
    faviconUrl: pick(raw, 'brand.faviconUrl', d.faviconUrl),
    ogImageUrl: pick(raw, 'brand.ogImageUrl', d.ogImageUrl),
    siteUrl: pick(raw, 'brand.siteUrl', d.siteUrl).replace(/\/$/, ''),
    tagline: pick(raw, 'brand.tagline', d.tagline),
    description: pick(raw, 'brand.description', d.description),
    email: pick(raw, 'brand.email', d.email),
    phone: pick(raw, 'brand.phone', d.phone),
    address: pick(raw, 'brand.address', d.address),
    colors: {
      primary: pick(raw, 'brand.color.primary', d.colors.primary),
      primaryDark: pick(raw, 'brand.color.primaryDark', d.colors.primaryDark),
      accent: pick(raw, 'brand.color.accent', d.colors.accent),
      accentText: pick(raw, 'brand.color.accentText', d.colors.accentText),
      surface: pick(raw, 'brand.color.surface', d.colors.surface),
      surfaceTint: pick(raw, 'brand.color.surfaceTint', d.colors.surfaceTint),
      line: pick(raw, 'brand.color.line', d.colors.line),
      ink: pick(raw, 'brand.color.ink', d.colors.ink),
      body: pick(raw, 'brand.color.body', d.colors.body),
      dashboard: pick(raw, 'brand.color.dashboard', d.colors.dashboard),
      dashboardAccent: pick(
        raw,
        'brand.color.dashboardAccent',
        d.colors.dashboardAccent,
      ),
    },
    fonts: {
      display: pick(raw, 'brand.font.display', d.fonts.display),
      body: pick(raw, 'brand.font.body', d.fonts.body),
    },
    radius: pick(raw, 'brand.radius', d.radius),
    theme: (() => {
      const value = pick(raw, 'brand.theme', d.theme);
      return isThemeChoice(value) ? value : d.theme;
    })(),
  };
}

