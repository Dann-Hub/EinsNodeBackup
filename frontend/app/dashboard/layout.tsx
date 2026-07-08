'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Navbar from '@/components/Navbar';
import GlobalSocketListener from '@/components/GlobalSocketListener';
import AdminSidebar from './components/AdminSidebar';
import Sidebar from './views/member/components/SideBarTab';

// Nested/admin-only sections (prefix match; trailing slash keeps these
// distinct from the member's plural /dashboard/payments route)
const ADMIN_ONLY_PREFIXES = [
    '/dashboard/members',
    '/dashboard/payment/',
    '/dashboard/announcement',
    '/dashboard/events',
    '/dashboard/report',
    '/dashboard/audit',
    '/dashboard/users',
    '/dashboard/settings/',
];

// Member-only sections (exact match; member routes never nest further)
const MEMBER_ONLY_PATHS = [
    '/dashboard/profile',
    '/dashboard/payments',
    '/dashboard/history',
    '/dashboard/settings',
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const { user, isLoading } = useAuth();
    const router = useRouter();
    const pathname = usePathname();

    const parsedUser = typeof user === 'string' ? JSON.parse(user) : user;
    const actualUser = parsedUser?.role ? parsedUser : parsedUser?.user;
    const role = actualUser?.role?.toUpperCase();
    const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

    // 1. If loading is done, but NO user exists, push back to login
    useEffect(() => {
        if (!isLoading && (!actualUser || !actualUser.id)) {
            router.push('/login');
        }
    }, [isLoading, actualUser, router]);

    // 2. Keep members out of admin-only routes and vice versa
    useEffect(() => {
        if (isLoading || !actualUser?.id) return;

        const isAdminOnlyRoute = ADMIN_ONLY_PREFIXES.some((prefix) => pathname.startsWith(prefix));
        const isMemberOnlyRoute = MEMBER_ONLY_PATHS.includes(pathname);

        if (!isAdmin && isAdminOnlyRoute) {
            router.push('/dashboard');
        } else if (isAdmin && isMemberOnlyRoute) {
            router.push('/dashboard');
        }
    }, [isLoading, actualUser, isAdmin, pathname, router]);

    // 3. Wait for the AuthContext to finish its initial check
    if (isLoading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-50">
                <div className="text-slate-500 font-medium">Loading EinsNode portal...</div>
            </div>
        );
    }

    // 4. While the useEffect redirect is happening, just show a blank screen
    if (!actualUser || !actualUser.id) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-50">
                <div className="text-slate-500 font-medium animate-pulse">Redirecting to login...</div>
            </div>
        );
    }

    if (isAdmin) {
        return (
            <div className="min-h-screen bg-gray-50 pb-12 mx-auto">
                <Navbar />
                <GlobalSocketListener />
                <div className="relative min-h-screen bg-[#f4f6f9] text-[#091530] flex overflow-hidden select-none">
                    <AdminSidebar />
                    <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
                        <main className="flex-1 p-6 md:p-8 lg:p-10 select-text max-w-7xl w-full mx-auto">
                            {children}
                        </main>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 pb-12 mx-auto">
            <Navbar />
            <GlobalSocketListener />
            <div className="flex h-screen bg-[#f8fafc] overflow-hidden">
                <Sidebar />
                <main className="flex-1 flex flex-col h-full overflow-hidden">
                    <div className="flex-1 overflow-y-auto p-8 scrollbar-hide">
                        <div className="max-w-6xl mx-auto">
                            {children}
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
