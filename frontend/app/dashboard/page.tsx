'use client';

import { useAuth } from '@/context/AuthContext';
import Navbar from '@/components/Navbar';
import AdminView from './views/AdminView';
import MemberView from './views/MemberView';

export default function DashboardSwitchboard() {
    const { user, isLoading } = useAuth();

    if (isLoading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-50">
                <div className="text-slate-500 font-medium">Loading EinsNode portal...</div>
            </div>
        );
    }
    // console.log("Current user data:", user);
    return (
        <div className="min-h-screen bg-gray-50 pb-12 mx-auto">
            {/* The Navbar stays here so both views share it automatically! */}
            <Navbar />

            {/* Route the user based on their exact role */}
            {user?.role === 'ADMIN' ? (
                <AdminView />
            ) : (
                <MemberView />
            )}
        </div>
    );
}