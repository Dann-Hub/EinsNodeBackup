import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
    output: 'standalone',
    // Dev-only: allow accessing the dev server from other devices on the LAN
    // (e.g. phone testing via http://192.168.1.111:3000). Without this,
    // Next 16 blocks cross-origin dev assets and pages never hydrate.
    allowedDevOrigins: ['192.168.1.111'],
    // Pin the monorepo root explicitly so file tracing doesn't get
    // confused by stray lockfiles elsewhere on the filesystem.
    turbopack: {
        root: path.join(__dirname, '..'),
    },
    images: {
        remotePatterns: [
            {
                // Member/leadership/hero photos are uploaded to Google Cloud
                // Storage and served directly from storage.googleapis.com.
                protocol: 'https',
                hostname: 'storage.googleapis.com',
                pathname: '/**',
            },
        ],
    },
};

export default nextConfig;