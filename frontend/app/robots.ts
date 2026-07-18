import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          // Authenticated app — everything behind login.
          '/dashboard',
          '/admin',
          '/member',
          // Same-origin API proxy (see next.config.ts rewrites).
          '/api',
          // Per-receipt verification pages: unbounded URL space that only
          // makes sense when reached from a receipt's QR code.
          '/verify',
          // Account-recovery flows.
          '/forgot-password',
          '/reset-password',
          // Service-worker offline fallback, only ever shown from cache.
          '/offline.html',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
