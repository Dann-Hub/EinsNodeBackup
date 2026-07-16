// Design tokens for the public GESA site (warm editorial system).
// Source of truth: the "Refining design touches" Claude Design project
// (GESA *.dc.html pages). Spectral is the display serif, Public Sans the
// body/UI font — both loaded in components/PublicShell.tsx.
export const T = {
  // Surfaces
  bg: '#FEFDFB', // page background
  tint: '#F4F0E8', // alternating tinted section background
  tintDeep: '#EDE7DC', // image placeholder / phone-frame background
  card: '#FFFFFF',

  // Lines
  line: '#E8E2D7', // section + card hairlines
  lineSoft: '#EFE9DE', // inner card dividers
  lineStrong: '#DED7CA', // input borders / secondary button borders

  // Brand
  maroon: '#6E1423',
  maroonDark: '#591019', // hover
  maroonDeep: '#5A1220', // footer background

  // Gold family
  gold: '#C29A3B', // footer accents, decorative
  goldCta: '#C9A63F', // gold button background
  goldCtaHover: '#D4B34F',
  goldCtaText: '#3A2A08',
  goldText: '#8A6D1E', // badge text
  goldBadgeBg: '#EFE7D6', // badge background
  goldLight: '#E7C468', // eyebrow text on dark photos

  // Category chips
  internshipText: '#9A4A34',
  internshipBg: '#F4E3DC',
  graduateText: '#3F6B46',
  graduateBg: '#E1EDE1',
  grantText: '#6E1423',
  grantBg: '#F2DEE1',

  // Text
  ink: '#211B15', // headings
  inkStrong: '#262019', // logo / default body color
  inkCard: '#2B241D', // card titles
  body: '#4F473D', // long-form paragraphs
  bodySoft: '#635A4F', // hero subtitle
  muted: '#7A7165', // section subtitles
  faint: '#8A8074', // venues, roles
  fainter: '#9A9083', // dates, metadata

  // On-maroon text
  onMaroon: 'rgba(255,255,255,0.82)',
  onMaroonFaint: 'rgba(255,255,255,0.6)',
} as const;

// Striped placeholder used where an event/photo has no image yet.
export const stripedPlaceholder =
  'repeating-linear-gradient(45deg,#EADDDC,#EADDDC 9px,#F3EAE9 9px,#F3EAE9 18px)';

export const cardShadowHover = '0 16px 34px -22px rgba(40,20,10,0.45)';
export const portraitShadow = '0 20px 40px -24px rgba(40,20,10,0.35)';
