/**
 * White-label branding catalog.
 *
 * One deployment serves one association (own Cloud Run services, own
 * database), so branding is per-database configuration rather than a tenant
 * dimension on the schema — nothing here changes the data model.
 *
 * Every field has a default, and the defaults are the GESA-UENR values the app
 * previously hardcoded. That is deliberate and load-bearing: the original
 * deployment has no `brand.*` rows at all, so neutering these defaults would
 * rebrand a live site. A partially-configured database falls back field by
 * field rather than rendering blanks.
 *
 * The consequence for a NEW association is that it inherits GESA-UENR's
 * identity until someone fills in Settings → Association Info. Doing so is the
 * documented first step of standing up a deployment (see the root README,
 * "First-run configuration") — not something the app can infer.
 *
 * Stored as ordinary SystemSetting rows under the `brand.` prefix. Values are
 * strings because SystemSetting.value is a string; `type` tells the admin UI
 * how to render the field and the service how to validate it.
 */

export type BrandingFieldType =
  'text' | 'longtext' | 'color' | 'url' | 'font' | 'select';

export interface BrandingField {
  key: string;
  label: string;
  type: BrandingFieldType;
  group: 'identity' | 'seo' | 'contact' | 'color' | 'typography' | 'shape';
  default: string;
  help?: string;
  /** Allowed values, for `select`. Required by the validator for that type. */
  options?: string[];
}

// Fonts must be bundled at build time (next/font), never fetched from a
// stylesheet at runtime — see docs/design.md "Cross-cutting conventions".
// So typography is a choice between pre-loaded families, not a free-text name.
export const DISPLAY_FONTS = [
  'Spectral',
  'Newsreader',
  'Playfair Display',
  'Space Grotesk',
  'Inter',
] as const;

export const BODY_FONTS = [
  'Public Sans',
  'Inter',
  'Source Sans 3',
  'Work Sans',
] as const;

export const BRANDING_FIELDS: BrandingField[] = [
  // --- Identity ---
  {
    key: 'brand.name',
    label: 'Association name (short)',
    type: 'text',
    group: 'identity',
    default: 'GESA-UENR',
    help: 'Used in the browser tab, the nav bar and email signatures.',
  },
  {
    key: 'brand.fullName',
    label: 'Association name (full)',
    type: 'text',
    group: 'identity',
    default: "Ghana Engineering Students' Association",
    help: 'Spelled out on receipts, certificates and structured data.',
  },
  {
    key: 'brand.institution',
    label: 'Institution',
    type: 'text',
    group: 'identity',
    default: 'University of Energy and Natural Resources, Sunyani',
  },
  {
    key: 'brand.logoUrl',
    label: 'Logo',
    type: 'url',
    group: 'identity',
    default: '/logo.png',
    help: 'Square works best. Shown in the nav, sidebar and on receipt PDFs.',
  },
  {
    key: 'brand.faviconUrl',
    label: 'Favicon',
    type: 'url',
    group: 'identity',
    default: '/favicon.ico',
  },
  {
    key: 'brand.ogImageUrl',
    label: 'Social share image',
    type: 'url',
    group: 'identity',
    default: '/og-image.png',
    help: 'Shown when a link to the site is posted. 1200x630 recommended.',
  },

  // --- SEO / site ---
  {
    key: 'brand.siteUrl',
    label: 'Public site URL',
    type: 'url',
    group: 'seo',
    default: 'https://gesauenr.com',
    help: 'Canonical origin for links, sitemap and share cards. No trailing slash.',
  },
  {
    key: 'brand.tagline',
    label: 'Tagline',
    type: 'text',
    group: 'seo',
    default: "Ghana Engineering Students' Association",
  },
  {
    key: 'brand.description',
    label: 'Site description',
    type: 'longtext',
    group: 'seo',
    default:
      "Official website of the Ghana Engineering Students' Association at the " +
      'University of Energy and Natural Resources, Sunyani — announcements, events, ' +
      'executives, opportunities, photo gallery, and secure dues payment.',
    help: 'Used as the meta description and the default share-card text.',
  },

  // --- Contact ---
  {
    key: 'brand.email',
    label: 'Contact email',
    type: 'text',
    group: 'contact',
    default: '',
  },
  {
    key: 'brand.phone',
    label: 'Contact phone',
    type: 'text',
    group: 'contact',
    default: '',
  },
  {
    key: 'brand.address',
    label: 'Postal address',
    type: 'longtext',
    group: 'contact',
    default: '',
  },

  // --- Public palette (warm editorial system) ---
  {
    key: 'brand.color.primary',
    label: 'Primary (brand)',
    type: 'color',
    group: 'color',
    default: '#6E1423',
    help: 'Links, buttons, footer. The maroon in the current design.',
  },
  {
    key: 'brand.color.primaryDark',
    label: 'Primary — hover',
    type: 'color',
    group: 'color',
    default: '#591019',
  },
  {
    key: 'brand.color.accent',
    label: 'Accent',
    type: 'color',
    group: 'color',
    default: '#C9A63F',
    help: 'Secondary calls to action and decorative marks. The gold today.',
  },
  {
    key: 'brand.color.accentText',
    label: 'Accent — text on light',
    type: 'color',
    group: 'color',
    default: '#8A6D1E',
  },
  {
    key: 'brand.color.surface',
    label: 'Page background',
    type: 'color',
    group: 'color',
    default: '#FEFDFB',
  },
  {
    key: 'brand.color.surfaceTint',
    label: 'Tinted section background',
    type: 'color',
    group: 'color',
    default: '#F4F0E8',
  },
  {
    key: 'brand.color.line',
    label: 'Hairline borders',
    type: 'color',
    group: 'color',
    default: '#E8E2D7',
  },
  {
    key: 'brand.color.ink',
    label: 'Headings',
    type: 'color',
    group: 'color',
    default: '#211B15',
  },
  {
    key: 'brand.color.body',
    label: 'Body text',
    type: 'color',
    group: 'color',
    default: '#4F473D',
  },

  // --- Admin dashboard shell ---
  {
    key: 'brand.color.dashboard',
    label: 'Dashboard chrome',
    type: 'color',
    group: 'color',
    default: '#0F172A',
    help: 'Sidebar and header of the admin dashboard.',
  },
  {
    key: 'brand.color.dashboardAccent',
    label: 'Dashboard accent',
    type: 'color',
    group: 'color',
    default: '#F59E0B',
  },

  // --- Typography ---
  {
    key: 'brand.font.display',
    label: 'Display font',
    type: 'font',
    group: 'typography',
    default: 'Spectral',
    help: 'Headings on the public site.',
  },
  {
    key: 'brand.font.body',
    label: 'Body font',
    type: 'font',
    group: 'typography',
    default: 'Public Sans',
  },

  // --- Shape ---
  {
    key: 'brand.theme',
    label: 'Default theme',
    type: 'select',
    group: 'shape',
    // 'light' rather than 'system' on purpose: the app rendered light-only
    // until now, so defaulting to the visitor's OS preference would silently
    // flip an existing deployment to dark for some of its members. An
    // association opts in.
    default: 'light',
    options: ['light', 'dark', 'system'],
    help: 'The association default. Signed-in users can override it for themselves.',
  },
  {
    key: 'brand.radius',
    label: 'Corner radius',
    type: 'select',
    group: 'shape',
    default: '0.5rem',
    options: ['0rem', '0.25rem', '0.5rem', '0.75rem', '1rem'],
    help: 'Drives --radius, which every rounded component derives from.',
  },
];

export const BRANDING_KEYS = BRANDING_FIELDS.map((f) => f.key);

const FIELD_BY_KEY = new Map(BRANDING_FIELDS.map((f) => [f.key, f]));

export function isBrandingKey(key: string): boolean {
  return FIELD_BY_KEY.has(key);
}

export function brandingField(key: string): BrandingField | undefined {
  return FIELD_BY_KEY.get(key);
}

export function brandingDefaults(): Record<string, string> {
  return Object.fromEntries(BRANDING_FIELDS.map((f) => [f.key, f.default]));
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Validates one branding value. Colors are the strict case: they are
 * interpolated straight into a CSS custom property served to every visitor, so
 * anything but a plain 6-digit hex could smuggle arbitrary CSS into the page.
 */
export function validateBrandingValue(key: string, value: string): string {
  const field = brandingField(key);
  if (!field) throw new Error(`"${key}" is not a branding setting`);

  const trimmed = value.trim();

  switch (field.type) {
    case 'color':
      if (!HEX.test(trimmed)) {
        throw new Error(`${field.label} must be a hex colour like #6E1423`);
      }
      return trimmed.toUpperCase();

    case 'font': {
      const allowed: readonly string[] =
        key === 'brand.font.display' ? DISPLAY_FONTS : BODY_FONTS;
      if (!allowed.includes(trimmed)) {
        throw new Error(
          `${field.label} must be one of: ${allowed.join(', ')} — fonts are bundled at build time, so arbitrary families cannot be loaded.`,
        );
      }
      return trimmed;
    }

    case 'select': {
      const allowed = field.options ?? [];
      if (!allowed.includes(trimmed)) {
        throw new Error(`${field.label} must be one of: ${allowed.join(', ')}`);
      }
      return trimmed;
    }

    case 'url':
      // Site-relative paths and absolute http(s) URLs only: a javascript: or
      // data: value here would end up in an href/src on every page.
      if (trimmed === '') return trimmed;
      if (trimmed.startsWith('/')) return trimmed;
      if (/^https?:\/\/\S+$/i.test(trimmed)) return trimmed.replace(/\/$/, '');
      throw new Error(
        `${field.label} must be a path starting with "/" or an http(s) URL`,
      );

    case 'longtext':
      if (trimmed.length > 600) {
        throw new Error(`${field.label} must be 600 characters or fewer`);
      }
      return trimmed;

    case 'text':
    default:
      if (trimmed.length > 200) {
        throw new Error(`${field.label} must be 200 characters or fewer`);
      }
      return trimmed;
  }
}
