'use client';

import { useAuth } from '@/context/AuthContext';
import Navbar from '@/components/Navbar';
import AdminView from './views/AdminView';
import MemberView from './views/MemberView';
import { useRouter } from "next/navigation";
import { useEffect } from 'react';
import GlobalSocketListener from '@/components/GlobalSocketListener'; // <-- 1. Import the listener

export default function DashboardSwitchboard() {
    const { user, isLoading } = useAuth();
    const router = useRouter();

    const parsedUser = typeof user === 'string' ? JSON.parse(user) : user;
    const actualUser = parsedUser?.role ? parsedUser : parsedUser?.user;

    // 1. If loading is done, but NO user exists, push back to login
    useEffect(() => {
        if (!isLoading && (!actualUser || !actualUser.id)) {
            router.push('/login');
        }
    }, [isLoading, actualUser, router]);

    // 2. Wait for the AuthContext to finish its initial check
    if (isLoading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-50">
                <div className="text-slate-500 font-medium">Loading EinsNode portal...</div>
            </div>
        );
    }

    // 3. While the useEffect redirect is happening, just show a blank screen or a brief message
    // so the app doesn't crash trying to read user roles.
    if (!actualUser || !actualUser.id) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-50">
                <div className="text-slate-500 font-medium animate-pulse">Redirecting to login...</div>
            </div>
        );
    }

    const role = actualUser?.role?.toUpperCase();

    return (
        <div className="min-h-screen bg-gray-50 pb-12 mx-auto">
            <Navbar />

            {/* 2. Mount the invisible listener exactly once for the whole dashboard */}
            <GlobalSocketListener />

            {role === 'ADMIN' || role === 'SUPER_ADMIN' ? (
                <AdminView />
            ) : (
                <MemberView />
            )}
        </div>
    );
}