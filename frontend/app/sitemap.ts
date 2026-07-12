import type { MetadataRoute } from 'next';
import { getGalleryCollections } from '@/lib/public-api';
import { SITE_URL } from '@/lib/site';

// Regenerate at most hourly so new gallery collections show up without a
// backend fetch on every crawler hit.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = ([
    { path: '', changeFrequency: 'weekly', priority: 1 },
    { path: '/announcements', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/events', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/executives', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/gallery', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/opportunities', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/pay', changeFrequency: 'yearly', priority: 0.6 },
    { path: '/payment/dues', changeFrequency: 'yearly', priority: 0.5 },
    { path: '/payment/donations', changeFrequency: 'yearly', priority: 0.5 },
    { path: '/login', changeFrequency: 'yearly', priority: 0.3 },
    { path: '/register', changeFrequency: 'yearly', priority: 0.4 },
  ] as const).map(({ path, ...rest }) => ({
    url: `${SITE_URL}${path || '/'}`,
    ...rest,
  }));

  // Only real (admin-published) collections are listed — the demo fallback
  // collections shown while the table is empty are placeholders, not content
  // worth indexing. getGalleryCollections() returns [] on backend errors.
  const collections = await getGalleryCollections();
  const galleryPages: MetadataRoute.Sitemap = collections.map((c) => ({
    url: `${SITE_URL}/gallery/${c.slug}`,
    lastModified: c.eventDate ? new Date(c.eventDate) : undefined,
    changeFrequency: 'monthly',
    priority: 0.6,
  }));

  return [...staticPages, ...galleryPages];
}
