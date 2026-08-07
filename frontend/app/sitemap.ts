import type { MetadataRoute } from 'next';
import {
  blogPosts as mockBlogPosts,
  galleryCollections as mockGalleryCollections,
} from '@/lib/mock-content';
import { getBlogPosts, getGalleryCollections } from '@/lib/public-api';
import { getBranding } from '@/lib/branding';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { siteUrl: SITE_URL } = await getBranding();

  const staticPages: MetadataRoute.Sitemap = ([
    { path: '', changeFrequency: 'weekly', priority: 1 },
    { path: '/announcements', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/blog', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/events', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/executives', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/gallery', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/opportunities', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/patrons-message', changeFrequency: 'yearly', priority: 0.5 },
    { path: '/pay', changeFrequency: 'yearly', priority: 0.6 },
    { path: '/payment/dues', changeFrequency: 'yearly', priority: 0.5 },
    { path: '/payment/donations', changeFrequency: 'yearly', priority: 0.5 },
    { path: '/login', changeFrequency: 'yearly', priority: 0.3 },
    { path: '/register', changeFrequency: 'yearly', priority: 0.4 },
  ] as const).map(({ path, ...rest }) => ({
    url: `${SITE_URL}${path || '/'}`,
    ...rest,
  }));

  // Live slugs, falling back to the mock listings while the backend is
  // unreachable or the tables are still empty (same rule as the pages).
  const [apiPosts, apiCollections] = await Promise.all([
    getBlogPosts(),
    getGalleryCollections(),
  ]);
  const posts = apiPosts.length > 0 ? apiPosts : mockBlogPosts;
  const collections = apiCollections.length > 0 ? apiCollections : mockGalleryCollections;

  const blogPages: MetadataRoute.Sitemap = posts.map((p) => ({
    url: `${SITE_URL}/blog/${p.slug}`,
    changeFrequency: 'monthly',
    priority: 0.6,
  }));

  const galleryPages: MetadataRoute.Sitemap = collections.map((c) => ({
    url: `${SITE_URL}/gallery/${c.slug}`,
    changeFrequency: 'monthly',
    priority: 0.6,
  }));

  return [...staticPages, ...blogPages, ...galleryPages];
}
