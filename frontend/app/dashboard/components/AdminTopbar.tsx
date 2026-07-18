'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { isAdmin } from '@/utils/permissions';
import { User, Settings, LogOut, ChevronDown } from 'lucide-react';

export default function AdminTopbar() {
    const { user, logout } = useAuth();
    const router = useRouter();
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);

    const name = user?.name || user?.email || 'User';
    const email = user?.email;

    // Where "Settings" actually lives per role: /dashboard/settings (exact)
    // is the member's user-settings page and bounces staff, while the admin
    // pages sit below /dashboard/settings/. Patrons can reach neither, so
    // they get no Settings item. Profile is member-record-backed, so it's
    // MEMBER-role only too (executives keep it; staff have no member row).
    const isMemberRole = user?.role?.toUpperCase() === 'MEMBER';
    const settingsPath = isAdmin(user)
        ? '/dashboard/settings/association-info'
        : isMemberRole
            ? '/dashboard/settings'
            : null;

    const handleLogout = () => {
        setIsDropdownOpen(false);
        logout();
    };

    const handleNavigation = (path: string) => {
        setIsDropdownOpen(false);
        router.push(path);
    };

    return (
        <header className="h-[72px] shrink-0 flex items-center justify-end px-6 md:px-10 bg-panel border-b border-line-soft">
            <div className="relative">
                <button
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    className="flex items-center gap-2.5 py-1.5 pl-1.5 pr-2 rounded-full hover:bg-panel-alt transition-colors active:scale-95"
                >
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-line-soft text-ink-muted">
                        <User size={14} />
                    </div>
                    <span className="hidden md:block text-[13.5px] text-ink-muted">
                        {email || name}
                    </span>
                    <ChevronDown
                        size={14}
                        className={`text-ink-faint transition-transform duration-300 ${
                            isDropdownOpen ? 'rotate-180' : ''
                        }`}
                    />
                </button>

                {isDropdownOpen && (
                    <div
                        className="fixed inset-0 z-40"
                        onClick={() => setIsDropdownOpen(false)}
                    />
                )}

                {isDropdownOpen && (
                    <div className="absolute right-0 top-[calc(100%+0.5rem)] w-64 bg-panel border border-line rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                        <div className="p-4 border-b border-line-soft bg-panel-alt/60">
                            <p className="text-sm font-bold text-ink truncate">{name}</p>
                            {email && email !== name && (
                                <p className="text-xs text-ink-muted truncate mt-1">{email}</p>
                            )}
                        </div>

                        {(isMemberRole || settingsPath) && (
                            <div className="p-2 space-y-1">
                                {isMemberRole && (
                                    <button
                                        onClick={() => handleNavigation('/dashboard/profile')}
                                        className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-ink-muted hover:text-ink hover:bg-panel-alt rounded-lg transition-colors"
                                    >
                                        <User size={16} className="text-ink-faint" />
                                        My Profile
                                    </button>
                                )}
                                {settingsPath && (
                                    <button
                                        onClick={() => handleNavigation(settingsPath)}
                                        className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-ink-muted hover:text-ink hover:bg-panel-alt rounded-lg transition-colors"
                                    >
                                        <Settings size={16} className="text-ink-faint" />
                                        Settings
                                    </button>
                                )}
                            </div>
                        )}

                        <div className="p-2 border-t border-line-soft">
                            <button
                                onClick={handleLogout}
                                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 rounded-lg transition-colors group"
                            >
                                <LogOut size={16} className="text-red-500 group-hover:-translate-x-1 transition-transform" />
                                Sign Out
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </header>
    );
}
