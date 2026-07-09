import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
    output: 'standalone',
    // Pin the monorepo root explicitly so file tracing doesn't get
    // confused by stray lockfiles elsewhere on the filesystem.
    turbopack: {
        root: path.join(__dirname, '..'),
    },
    images: {
        remotePatterns: [
            {
                protocol: 'http',
                hostname: 'localhost',
                port: '3001', // <--- This MUST be your backend port!
                pathname: '/**',
            },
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