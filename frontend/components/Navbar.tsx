'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { User, Settings, LogOut, ChevronDown } from 'lucide-react';

export default function Navbar() {
    const { user, logout } = useAuth();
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
        <nav className="border-b border-slate-200 bg-white/80 shadow-sm sticky top-0 z-30">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex h-16 justify-between items-center">

                    {/* Logo / Brand */}
                    <div className="flex items-center cursor-pointer gap-3" onClick={() => router.push('/dashboard')}>
                        {/* Render the Image logo here */}
                        <Image
                            src="/logo.jpg" // <-- Replace with your actual image path in the public folder
                            alt="EinsNode Logo"
                            width={32}
                            height={32}
                            className="rounded-md object-contain"
                        />
                        <span className="text-xl font-black tracking-tight text-slate-900">
                            GESA UENR
                        </span>
                    </div>

                    {/* User Controls */}
                    <div className="relative flex items-center">

                        {/* Profile Trigger Button */}
                        <button
                            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                            className="flex items-center gap-3 p-1.5 pr-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-full transition-all duration-200 active:scale-95"
                        >
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-slate-600 border border-slate-300">
                                <User size={16} />
                            </div>
                            <div className="hidden md:flex flex-col items-start text-left">
                                <span className="text-sm font-bold text-slate-900 leading-none">
                                    {name || 'User Profile'}
                                </span>
                            </div>
                            <ChevronDown
                                size={16}
                                className={`text-slate-500 transition-transform duration-300 ml-1 ${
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
                            <div className="absolute right-0 top-[calc(100%+0.5rem)] w-64 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">

                                {/* Dropdown Header (User Info) */}
                                <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                                    <p className="text-sm font-bold text-slate-900 truncate">
                                        {name || 'Authenticated User'}
                                    </p>
                                    {email && email !== name && (
                                        <p className="text-xs text-slate-500 font-mono truncate mt-1">
                                            Email: {email}
                                        </p>
                                    )}
                                </div>

                                {/* Dropdown Links */}
                                <div className="p-2 space-y-1">
                                    <button
                                        onClick={() => handleNavigation('/settings')}
                                        className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-xl transition-colors"
                                    >
                                        <Settings size={16} className="text-slate-400" />
                                        Settings
                                    </button>
                                </div>

                                {/* Dropdown Footer (Logout) */}
                                <div className="p-2 border-t border-slate-100">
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