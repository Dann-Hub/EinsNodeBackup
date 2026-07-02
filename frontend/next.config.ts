import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    images: {
        remotePatterns: [
            {
                protocol: 'http',
                hostname: 'localhost',
                port: '3001', // <--- This MUST be your backend port!
                pathname: '/**',
            },
        ],
    },
};

export default nextConfig;