'use client';

import { useRouter } from 'next/navigation';
import {useDashboardSocket} from "@/app/hooks/useDashboardSocket";
import { logger } from '@/utils/logger';

export default function GlobalSocketListener() {
    const router = useRouter();

    // Listen for the global broadcast from NestJS
    useDashboardSocket('global_dashboard_updated', () => {
        logger.info('Global state changed (New Event/Announcement/Year)! Refreshing data...');

        // Next.js App Router magic:
        // This safely tells Next.js to re-fetch any active Server Components
        // on the current page without causing a hard reload or losing UI state.
        router.refresh();

        // Optional: If you have a toast library installed (like react-hot-toast or sonner),
        // this is the perfect place to trigger a generic pop-up!
        // toast('The dashboard has been updated with new information.');
    });

    // It renders absolutely nothing!
    return null;
}