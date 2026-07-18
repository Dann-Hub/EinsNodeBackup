'use client';

import { useEffect } from 'react';

// Registers the PWA service worker (public/sw.js). Production-only: a service
// worker intercepting dev-server requests breaks HMR and serves stale chunks.
export default function ServiceWorkerRegister() {
    useEffect(() => {
        if (process.env.NODE_ENV !== 'production') return;
        if (!('serviceWorker' in navigator)) return;
        navigator.serviceWorker.register('/sw.js').catch((err) => {
            console.error('Service worker registration failed:', err);
        });
    }, []);

    return null;
}
