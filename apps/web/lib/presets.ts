/**
 * Complete appearance presets.
 *
 * A palette is only the eleven colours. A preset is the whole look — palette
 * plus the type pairing and the corner radius — because those three decisions
 * are what actually make a design read as "editorial" or "modern", and picking
 * them independently is how you end up with a serif masthead on pill-shaped
 * buttons.
 *
 * Presets are a starting point, not a mode: applying one writes its values
 * into the draft and the admin carries on editing. Nothing records which
 * preset was used, for the same reason `matchPalette` derives rather than
 * stores — a remembered id would drift from the values it claims to describe.
 */

import { PALETTES, type BrandColors } from './palettes';

export interface AppearancePreset {
  id: string;
  name: string;
  description: string;
  colors: BrandColors;
  fonts: { display: string; body: string };
  radius: string;
}

const paletteColors = (id: string): BrandColors => {
  const palette = PALETTES.find((p) => p.id === id);
  // A preset naming a palette that no longer exists is a programming error,
  // not a runtime condition — fail loudly at import rather than render a
  // half-applied look.
  if (!palette) throw new Error(`Preset references unknown palette "${id}"`);
  return palette.colors;
};

export const PRESETS: AppearancePreset[] = [
  {
    id: 'classic-editorial',
    name: 'Classic Editorial',
    description: 'Maroon, Spectral, restrained corners. The original look.',
    colors: paletteColors('heritage-maroon'),
    fonts: { display: 'Spectral', body: 'Public Sans' },
    radius: '0.5rem',
  },
  {
    id: 'university-formal',
    name: 'University Formal',
    description: 'Navy and brass with Playfair. Prospectus energy.',
    colors: paletteColors('oxford-navy'),
    fonts: { display: 'Playfair Display', body: 'Source Sans 3' },
    radius: '0.25rem',
  },
  {
    id: 'modern-civic',
    name: 'Modern Civic',
    description: 'Slate and orange, Space Grotesk, soft corners.',
    colors: paletteColors('slate-orange'),
    fonts: { display: 'Space Grotesk', body: 'Inter' },
    radius: '0.75rem',
  },
  {
    id: 'field-notes',
    name: 'Field Notes',
    description: 'Forest green with Newsreader. Warm and grounded.',
    colors: paletteColors('forest'),
    fonts: { display: 'Newsreader', body: 'Work Sans' },
    radius: '0.5rem',
  },
  {
    id: 'soft-tech',
    name: 'Soft Tech',
    description: 'Indigo and amber, Inter throughout, generous corners.',
    colors: paletteColors('indigo'),
    fonts: { display: 'Inter', body: 'Inter' },
    radius: '1rem',
  },
  {
    id: 'sharp-press',
    name: 'Sharp Press',
    description: 'Crimson, Playfair, square corners. High contrast.',
    colors: paletteColors('crimson'),
    fonts: { display: 'Playfair Display', body: 'Work Sans' },
    radius: '0rem',
  },
];

/* --------------------------------------------------- share codes ---------- */

/** The portable subset of a look — what a share code carries. */
export interface PresetPayload {
  colors: BrandColors;
  fonts: { display: string; body: string };
  radius: string;
}

const CODE_PREFIX = 'brand_';

/**
 * Encodes a look as a pasteable code.
 *
 * base64 of the JSON rather than the raw JSON: it survives being pasted into
 * chat, email and spreadsheets without a stray newline or smart quote
 * corrupting it, and it reads as an opaque token so nobody hand-edits one into
 * an invalid state. This is convenience, not security — anyone can decode it.
 */
export function encodePreset(payload: PresetPayload): string {
  const json = JSON.stringify(payload);
  const base64 =
    typeof window === 'undefined'
      ? Buffer.from(json, 'utf8').toString('base64')
      : window.btoa(unescape(encodeURIComponent(json)));
  return `${CODE_PREFIX}${base64.replace(/=+$/, '')}`;
}

/**
 * Decodes a share code, or returns null if it is not one.
 *
 * Every field is checked rather than trusted: a code is user input pasted from
 * outside the app, and the colours end up in CSS variables. Anything malformed
 * is rejected wholesale so a partial look can never be applied.
 */
export function decodePreset(code: string): PresetPayload | null {
  const trimmed = code.trim();
  if (!trimmed.startsWith(CODE_PREFIX)) return null;

  try {
    const base64 = trimmed.slice(CODE_PREFIX.length);
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json =
      typeof window === 'undefined'
        ? Buffer.from(padded, 'base64').toString('utf8')
        : decodeURIComponent(escape(window.atob(padded)));

    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object') return null;

    const { colors, fonts, radius } = parsed as Partial<PresetPayload>;
    if (!colors || !fonts || typeof radius !== 'string') return null;

    const hex = /^#[0-9a-fA-F]{6}$/;
    const reference = PALETTES[0].colors;
    const keys = Object.keys(reference) as (keyof BrandColors)[];
    if (!keys.every((k) => typeof colors[k] === 'string' && hex.test(colors[k]))) {
      return null;
    }
    if (typeof fonts.display !== 'string' || typeof fonts.body !== 'string') {
      return null;
    }
    if (!/^[0-9]+(\.[0-9]+)?rem$/.test(radius)) return null;

    // Font names are checked against the bundled families by the caller, which
    // knows them; the API rejects an unknown one regardless.
    return {
      colors: Object.fromEntries(keys.map((k) => [k, colors[k]])) as BrandColors,
      fonts: { display: fonts.display, body: fonts.body },
      radius,
    };
  } catch {
    return null;
  }
}
