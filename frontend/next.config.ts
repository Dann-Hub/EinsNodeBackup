import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
    output: 'standalone',
    // Dev-only: allow accessing the dev server from other devices on the LAN
    // (e.g. phone testing via http://192.168.x.x:3000). Without this,
    // Next 16 blocks cross-origin dev assets and pages never hydrate.
    allowedDevOrigins: ['192.168.*.*'],
    // Same-origin API proxy: with NEXT_PUBLIC_BACKEND_API_URL=/api the browser
    // always talks to the host it loaded the page from (localhost or LAN IP)
    // and the Next server forwards to the backend. Keeps the auth cookie
    // first-party — cross-site SameSite blocking and CORS never come into play.
    async rewrites() {
        const apiBase = process.env.BACKEND_INTERNAL_API_URL || 'http://localhost:3001/api';
        return [{ source: '/api/:path*', destination: `${apiBase}/:path*` }];
    },
    // Pin the monorepo root explicitly so file tracing doesn't get
    // confused by stray lockfiles elsewhere on the filesystem.
    turbopack: {
        root: path.join(__dirname, '..'),
    },
    images: {
        // Next 16 only serves the qualities listed here (default: just 75).
        // 65 is used for the hero slides — PSI flags them as undercompressed.
        qualities: [65, 75],
        // Default deviceSizes plus a 512 step: the spotlight portrait needs
        // ~500 physical px on mobile and otherwise jumps to the 640 variant
        // (PSI "image larger than its displayed size").
        deviceSizes: [512, 640, 750, 828, 1080, 1200, 1920, 2048, 3840],
        remotePatterns: [
            {
                // Member/leadership/hero photos are uploaded to Google Cloud
                // Storage and served directly from storage.googleapis.com.
                protocol: 'https',
                hostname: 'storage.googleapis.com',
                pathname: '/**',
            },
            {
                // Mock/demo content (hero slides, portraits, gallery covers)
                // while the corresponding backend endpoints are still gaps.
                protocol: 'https',
                hostname: 'images.unsplash.com',
                pathname: '/**',
            },
            {
                // Default member portraits come from the university SIS,
                // addressed by reference number (see utils/memberPhoto.ts).
                protocol: 'https',
                hostname: 'sis.uenr.edu.gh',
                pathname: '/Theacademictrackerqueue/Studentphotos/**',
            },
        ],
    },
};

export default nextConfig;