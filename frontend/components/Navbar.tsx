'use client';

import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';

export default function Navbar() {
    const { user, logout } = useAuth();
    const router = useRouter();

    const handleLogout = async () => {
        // This calls the logout function from our context, which hits the backend
        // to destroy the cookie, and then redirects to the login page.
        logout();
    };

    return (
        <nav className="border-b border-slate-200 bg-white shadow-sm">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex h-16 justify-between items-center">

                    {/* Logo / Brand */}
                    <div className="flex items-center cursor-pointer" onClick={() => router.push('/dashboard')}>
                        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-600 text-white font-bold">
                            EN
                        </div>
                        <span className="ml-3 text-xl font-bold text-slate-900">
              EinsNode
            </span>
                    </div>

                    {/* User Controls */}
                    <div className="flex items-center space-x-4">
            <span className="text-sm font-medium text-slate-700">
              {user?.name || user?.id}
            </span>
                        <button
                            onClick={handleLogout}
                            className="rounded-md bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 transition-colors"
                        >
                            Sign Out
                        </button>
                    </div>

                </div>
            </div>
        </nav>
    );
}