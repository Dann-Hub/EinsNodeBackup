// Canonical site identity used by metadata, robots.txt, sitemap.xml, and
// structured data. NEXT_PUBLIC_SITE_URL lets staging deploys point their
// canonical/OG URLs somewhere other than production.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://gesauenr.com'
).replace(/\/$/, '');

export const SITE_NAME = 'GESA-UENR';

export const SITE_TITLE =
  'GESA-UENR — Ghana Engineering Students’ Association';

export const SITE_DESCRIPTION =
  'Official website of the Ghana Engineering Students’ Association at the ' +
  'University of Energy and Natural Resources, Sunyani — announcements, events, ' +
  'executives, opportunities, photo gallery, and secure dues payment.';
