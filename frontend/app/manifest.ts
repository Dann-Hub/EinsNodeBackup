import type { MetadataRoute } from 'next';
import { getBranding } from '@/lib/branding';

/**
 * PWA manifest, generated from this association's branding.
 *
 * This replaced a static `public/site.webmanifest`, which hardcoded one
 * association's name, description and theme colour — an installed app would
 * have shown the wrong name on the home screen no matter what the settings
 * page said.
 *
 * Next serves this at `/manifest.webmanifest`; the root layout points at that
 * path. The icon set stays file-based (`public/`) because icons are binary
 * assets rather than catalog values — an association replaces those files, or
 * uses `brand.logoUrl` on the web where the layout already applies it.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const brand = await getBranding();

  return {
    id: '/',
    name: brand.fullName || brand.name,
    short_name: brand.name,
    description: brand.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    // Matches the themeColor in the root layout's generateViewport().
    theme_color: brand.colors.dashboard,
    background_color: '#ffffff',
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/maskable-icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/maskable-icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
