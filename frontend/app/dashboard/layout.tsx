'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import {
    canAccessPath,
    usesAdminShell,
    isExecutive,
    MEMBER_ONLY_PATHS,
} from '@/utils/permissions';
import AdminSidebar from './components/AdminSidebar';
import AdminTopbar from './components/AdminTopbar';
import Sidebar from './views/member/components/SideBarTab';

// Routes that take over the viewport instead of sitting inside the padded
// content column. They still pass through every auth and permission check
// below — only the chrome is dropped, and each one owns a way back out.
const FULL_BLEED_PATHS = ['/dashboard/settings/appearance'];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const { user, isLoading } = useAuth();
    const router = useRouter();
    const pathname = usePathname();

    const adminShell = usesAdminShell(user);

    // 1. If loading is done, but NO user exists, push back to login
    useEffect(() => {
        if (!isLoading && (!user || !user.id)) {
            router.push('/login');
        }
    }, [isLoading, user, router]);

    // 2. Permission-aware route gating (cosmetic — the backend re-checks
    // every API call). Executives keep their personal member pages; staff
    // (admin/patron) have no member record, so those still bounce.
    useEffect(() => {
        if (isLoading || !user?.id) return;

        const isMemberOnlyRoute = MEMBER_ONLY_PATHS.includes(pathname);

        if (isMemberOnlyRoute) {
            const isMemberRole = user.role?.toUpperCase() === 'MEMBER';
            if (!isMemberRole) router.push('/dashboard');
            return;
        }

        if (!canAccessPath(user, pathname)) {
            router.push('/dashboard');
        }
    }, [isLoading, user, pathname, router]);

    // 3. Wait for the AuthContext to finish its initial check
    if (isLoading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-panel-alt">
                <div className="text-ink-muted font-medium">Loading EinsNode portal...</div>
            </div>
        );
    }

    // 4. While the useEffect redirect is happening, just show a blank screen
    if (!user || !user.id) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-panel-alt">
                <div className="text-ink-muted font-medium animate-pulse">Redirecting to login...</div>
            </div>
        );
    }

    // Checked after the guards above so a full-bleed route is still gated.
    if (FULL_BLEED_PATHS.includes(pathname)) {
        return <div className="h-screen overflow-hidden bg-panel text-ink">{children}</div>;
    }

    // Executives land in the navy admin shell (their menu is filtered to
    // what their positions allow), but their personal pages render with the
    // member sidebar so the self-service flow stays familiar.
    if (adminShell && !(isExecutive(user) && MEMBER_ONLY_PATHS.includes(pathname))) {
        return (
            <div className="relative h-screen flex bg-panel text-ink overflow-hidden select-none">
                <AdminSidebar />
                <div className="flex-1 flex flex-col min-w-0">
                    <AdminTopbar />
                    <div className="flex-1 min-h-0 overflow-y-auto">
                        <main className="p-6 md:p-8 lg:p-10 select-text max-w-7xl w-full mx-auto">
                            {children}
                        </main>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="relative h-screen flex bg-panel text-ink overflow-hidden">
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <AdminTopbar />
                <div className="flex-1 min-h-0 overflow-y-auto">
                    <main className="p-6 md:p-8 lg:p-10 max-w-7xl w-full mx-auto">
                        {children}
                    </main>
                </div>
            </div>
        </div>
    );
}
