'use client';

import React, { useState } from 'react';
import BrandLogo from '@/components/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { useBranding } from '@/context/BrandingContext';
import { useRouter } from 'next/navigation';
import { User, Settings, LogOut, ChevronDown } from 'lucide-react';

export default function Navbar() {
    const { user, logout } = useAuth();
    const brand = useBranding();
    const router = useRouter();
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const name = user?.name || user?.email || 'User'
    const email = user?.email
    const handleLogout = async () => {
        setIsDropdownOpen(false);
        logout();
    };

    const handleNavigation = (path: string) => {
        setIsDropdownOpen(false);
        router.push(path);
    };

    return (
        <nav className="border-b border-line bg-white/80 shadow-sm sticky top-0 z-30">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex h-16 justify-between items-center">

                    {/* Logo / Brand */}
                    <div className="flex items-center cursor-pointer gap-3" onClick={() => router.push('/dashboard')}>
                        {/* Render the Image logo here */}
                        <BrandLogo
                            src={brand.logoUrl}
                            alt=""
                            size={32}
                            className="rounded-md object-contain"
                        />
                        <span className="text-xl font-black tracking-tight text-ink">
                            {brand.name}
                        </span>
                    </div>

                    {/* User Controls */}
                    <div className="relative flex items-center">

                        {/* Profile Trigger Button */}
                        <button
                            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                            className="flex items-center gap-3 p-1.5 pr-3 bg-panel-alt hover:bg-panel-alt border border-line rounded-full transition-all duration-200 active:scale-95"
                        >
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-line text-ink-muted border border-line">
                                <User size={16} />
                            </div>
                            <div className="hidden md:flex flex-col items-start text-left">
                                <span className="text-sm font-bold text-ink leading-none">
                                    {name || 'User Profile'}
                                </span>
                            </div>
                            <ChevronDown
                                size={16}
                                className={`text-ink-muted transition-transform duration-300 ml-1 ${
                                    isDropdownOpen ? 'rotate-180' : ''
                                }`}
                            />
                        </button>

                        {/* Invisible Overlay to close dropdown when clicking outside */}
                        {isDropdownOpen && (
                            <div
                                className="fixed inset-0 z-40"
                                onClick={() => setIsDropdownOpen(false)}
                            />
                        )}

                        {/* Dropdown Menu */}
                        {isDropdownOpen && (
                            <div className="absolute right-0 top-[calc(100%+0.5rem)] w-64 bg-card border border-line rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">

                                {/* Dropdown Header (User Info) */}
                                <div className="p-4 border-b border-line-soft bg-panel-alt/50">
                                    <p className="text-sm font-bold text-ink truncate">
                                        {name || 'Authenticated User'}
                                    </p>
                                    {email && email !== name && (
                                        <p className="text-xs text-ink-muted font-mono truncate mt-1">
                                            Email: {email}
                                        </p>
                                    )}
                                </div>

                                {/* Dropdown Links */}
                                <div className="p-2 space-y-1">
                                    <button
                                        onClick={() => handleNavigation('/settings')}
                                        className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-ink-muted hover:text-ink hover:bg-panel-alt rounded-xl transition-colors"
                                    >
                                        <Settings size={16} className="text-ink-faint" />
                                        Settings
                                    </button>
                                </div>

                                {/* Dropdown Footer (Logout) */}
                                <div className="p-2 border-t border-line-soft">
                                    <button
                                        onClick={handleLogout}
                                        className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 rounded-xl transition-colors group"
                                    >
                                        <LogOut size={16} className="text-red-500 group-hover:-translate-x-1 transition-transform" />
                                        Sign Out
                                    </button>
                                </div>

                            </div>
                        )}

                    </div>
                </div>
            </div>
        </nav>
    );
}