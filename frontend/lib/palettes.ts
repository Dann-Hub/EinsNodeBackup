/**
 * Curated brand palettes.
 *
 * The branding catalog stores eleven free-form hex colours, which is the right
 * data model but a poor thing to hand a non-technical admin: getting eleven
 * values to agree with each other is design work, not configuration. A palette
 * sets all eleven at once from a single choice, and the designer still exposes
 * the individual pickers for an association that has an exact brand hex to hit.
 *
 * Nothing extra is persisted. Which palette is "selected" is derived by
 * comparing the stored colours against each palette (see `matchPalette`), so a
 * value edited by hand simply reads as Custom rather than leaving a stale
 * palette id pointing at colours that no longer match it.
 *
 * Every palette must define all eleven keys — `BrandColors` is the catalog's
 * own colour shape, so adding a colour to the catalog breaks this file until
 * the palettes account for it, which is the intended failure mode.
 */

import type { Branding } from './branding.shared';

export type BrandColors = Branding['colors'];

export interface Palette {
  id: string;
  name: string;
  /** One line, shown under the name in the picker. */
  description: string;
  colors: BrandColors;
}

export const PALETTES: Palette[] = [
  {
    id: 'heritage-maroon',
    name: 'Heritage Maroon',
    description: 'Deep maroon and gold. Formal, academic.',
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
  },
  {
    id: 'oxford-navy',
    name: 'Oxford Navy',
    description: 'Navy and brass. Traditional and calm.',
    colors: {
      primary: '#1B365D',
      primaryDark: '#14284A',
      accent: '#C9A227',
      accentText: '#8A6D1E',
      surface: '#FCFDFE',
      surfaceTint: '#EEF2F7',
      line: '#DCE3EC',
      ink: '#17202B',
      body: '#45505E',
      dashboard: '#0F172A',
      dashboardAccent: '#F59E0B',
    },
  },
  {
    id: 'forest',
    name: 'Forest',
    description: 'Deep green and warm gold. Grounded.',
    colors: {
      primary: '#1B4D3E',
      primaryDark: '#143A2E',
      accent: '#D4A537',
      accentText: '#8A6A1C',
      surface: '#FCFEFC',
      surfaceTint: '#ECF3EF',
      line: '#D8E5DE',
      ink: '#15211C',
      body: '#44534C',
      dashboard: '#10231C',
      dashboardAccent: '#E0A93B',
    },
  },
  {
    id: 'royal-plum',
    name: 'Royal Plum',
    description: 'Purple and gold. Distinctive, ceremonial.',
    colors: {
      primary: '#5B2A6E',
      primaryDark: '#461F55',
      accent: '#D9A441',
      accentText: '#8B6A1E',
      surface: '#FDFCFE',
      surfaceTint: '#F3EEF6',
      line: '#E4DAEA',
      ink: '#1F1725',
      body: '#4E4557',
      dashboard: '#1E1029',
      dashboardAccent: '#D9A441',
    },
  },
  {
    id: 'deep-teal',
    name: 'Deep Teal',
    description: 'Teal and terracotta. Fresh but serious.',
    colors: {
      primary: '#14575C',
      primaryDark: '#0E4247',
      accent: '#E07A5F',
      accentText: '#9B4A33',
      surface: '#FBFEFE',
      surfaceTint: '#E9F3F3',
      line: '#D3E5E5',
      ink: '#10201F',
      body: '#405150',
      dashboard: '#0B2A2D',
      dashboardAccent: '#E07A5F',
    },
  },
  {
    id: 'crimson',
    name: 'Crimson',
    description: 'Bright red and honey. Energetic.',
    colors: {
      primary: '#A11D33',
      primaryDark: '#7F1627',
      accent: '#E8B04B',
      accentText: '#8F6A18',
      surface: '#FFFDFD',
      surfaceTint: '#F8EDEE',
      line: '#EBD9DB',
      ink: '#221518',
      body: '#524345',
      dashboard: '#1A1013',
      dashboardAccent: '#E8B04B',
    },
  },
  {
    id: 'slate-orange',
    name: 'Slate & Orange',
    description: 'Neutral slate with a warm accent. Modern.',
    colors: {
      primary: '#334155',
      primaryDark: '#1E293B',
      accent: '#EA7317',
      accentText: '#9A4C0E',
      surface: '#FCFCFD',
      surfaceTint: '#F1F3F6',
      line: '#E1E5EB',
      ink: '#1A1F27',
      body: '#4A5361',
      dashboard: '#0F172A',
      dashboardAccent: '#EA7317',
    },
  },
  {
    id: 'indigo',
    name: 'Indigo',
    description: 'Indigo and amber. Contemporary.',
    colors: {
      primary: '#3730A3',
      primaryDark: '#2A2480',
      accent: '#F0A202',
      accentText: '#92620A',
      surface: '#FDFDFF',
      surfaceTint: '#EFEFFA',
      line: '#DEDEF2',
      ink: '#1A1830',
      body: '#4A4866',
      dashboard: '#1E1B4B',
      dashboardAccent: '#F0A202',
    },
  },
];

export const COLOR_KEYS = Object.keys(PALETTES[0].colors) as (keyof BrandColors)[];

/**
 * Which palette these colours correspond to, or null for a custom mix.
 * Case-insensitive because the API upper-cases hex on write while the palettes
 * are authored in upper-case here — a mismatch would make every saved palette
 * read as Custom.
 */
export function matchPalette(colors: BrandColors): Palette | null {
  return (
    PALETTES.find((palette) =>
      COLOR_KEYS.every(
        (key) => palette.colors[key].toLowerCase() === colors[key]?.toLowerCase(),
      ),
    ) ?? null
  );
}
