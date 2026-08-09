// Design tokens for the public site (warm editorial system).
// Source of truth: the "Refining design touches" Claude Design project.
// The display serif and body font are loaded in components/PublicShell.tsx.
//
// The brand-defining tokens resolve through CSS custom properties, which the
// root layout writes from this association's configured branding
// (lib/branding.ts). Each carries its GESA-UENR value as the var() fallback,
// so these stay correct if the backend is unreachable, and so a component
// rendered outside the layout still gets a real colour rather than nothing.
//
// Tokens that are *derived* neutrals rather than brand decisions (card, the
// grey text ramp, category chips) stay fixed — they read correctly against any
// primary, and exposing every one of them as a setting would make rebranding a
// 40-field chore instead of a 5-field one.
export const T = {
  // Surfaces
  bg: 'var(--brand-surface, #FEFDFB)', // page background
  tint: 'var(--brand-surface-tint, #F4F0E8)', // alternating tinted section background
  // Sticky/blurred bars. color-mix keeps them tied to the theme's own surface
  // rather than a hardcoded cream that survived into dark mode.
  bgTranslucent: 'color-mix(in srgb, var(--brand-surface, #FEFDFB) 92%, transparent)',
  tintDeepTranslucent:
    'color-mix(in srgb, var(--brand-tint-deep, #EDE7DC) 95%, transparent)',
  tintDeep: 'var(--brand-tint-deep, #EDE7DC)', // image placeholder / phone-frame background
  card: 'var(--brand-card, #FFFFFF)',

  // Lines
  line: 'var(--brand-line, #E8E2D7)', // section + card hairlines
  lineSoft: 'var(--brand-line-soft, #EFE9DE)', // inner card dividers
  lineStrong: 'var(--brand-line-strong, #DED7CA)', // input borders / secondary button borders

  // Brand — named `maroon` for continuity with the original design language;
  // whatever primary an association configures lands here.
  maroon: 'var(--brand-primary, #6E1423)',
  maroonDark: 'var(--brand-primary-dark, #591019)', // hover
  maroonDeep: 'var(--brand-primary-deep, #5A1220)', // footer background — dark in both themes

  // Accent family
  gold: 'var(--brand-accent, #C29A3B)', // footer accents, decorative
  goldCta: 'var(--brand-accent, #C9A63F)', // accent button background
  goldCtaHover: '#D4B34F',
  goldCtaText: '#3A2A08',
  goldText: 'var(--brand-accent-text, #8A6D1E)', // badge text
  goldBadgeBg: 'var(--brand-gold-badge-bg, #EFE7D6)', // badge background
  goldLight: '#E7C468', // eyebrow text on dark photos

  // Category chips
  internshipText: 'var(--brand-chip-internship-text, #9A4A34)',
  internshipBg: 'var(--brand-chip-internship-bg, #F4E3DC)',
  graduateText: 'var(--brand-chip-graduate-text, #3F6B46)',
  graduateBg: 'var(--brand-chip-graduate-bg, #E1EDE1)',
  grantText: 'var(--brand-primary, #6E1423)',
  grantBg: 'var(--brand-chip-grant-bg, #F2DEE1)',

  // Text
  ink: 'var(--brand-ink, #211B15)', // headings
  inkStrong: 'var(--brand-ink-strong, #262019)', // logo / default body color
  inkCard: 'var(--brand-ink-card, #2B241D)', // card titles
  body: 'var(--brand-body, #4F473D)', // long-form paragraphs
  bodySoft: 'var(--brand-body-soft, #635A4F)', // hero subtitle
  muted: 'var(--brand-muted, #7A7165)', // section subtitles
  faint: 'var(--brand-faint, #8A8074)', // venues, roles
  fainter: 'var(--brand-fainter, #9A9083)', // dates, metadata

  // On-primary text
  onMaroon: 'rgba(255,255,255,0.82)',
  onMaroonFaint: 'rgba(255,255,255,0.6)',
} as const;

// Striped placeholder used where an event/photo has no image yet.
export const stripedPlaceholder =
  'repeating-linear-gradient(45deg,#EADDDC,#EADDDC 9px,#F3EAE9 9px,#F3EAE9 18px)';

export const cardShadowHover = '0 16px 34px -22px rgba(40,20,10,0.45)';
export const portraitShadow = '0 20px 40px -24px rgba(40,20,10,0.35)';
