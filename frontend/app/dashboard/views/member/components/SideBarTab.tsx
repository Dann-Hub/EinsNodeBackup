'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    LayoutDashboard, User, CreditCard, History, Settings, LogOut, Menu, X, ChevronUp
} from 'lucide-react';
import {useAuth} from "@/context/AuthContext";
import type { Member } from "@/types";

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;

interface SidebarProps {
    member?: Member | null; // Added member prop for the profile data
}

const Sidebar: React.FC<SidebarProps> = ({ member }) => {
    // State to control mobile sidebar visibility
    const [isOpen, setIsOpen] = useState(false);
    // State to control the bottom profile popup menu
    const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
    const { user, logout } = useAuth();
    const pathname = usePathname();

    // Safely format the user's name
    const name = user?.name || user?.email || 'User'

    // Close mobile sidebar/profile menu whenever a nav link is followed
    const handleNavClick = () => {
        setIsOpen(false);
        setIsProfileMenuOpen(false);
    };

    const handleLogout = async () => {
        // This calls the logout function from our context, which hits the backend
        // to destroy the cookie, and then redirects to the login page.
        logout();
    };

    return (
        <>
            {/* 1. MOBILE HAMBURGER BUTTON */}
            <button
                onClick={() => setIsOpen(true)}
                className="md:hidden fixed top-4 left-4 z-40 p-2 bg-[#0f172a] text-[#eab308] rounded-lg shadow-lg border border-slate-700 active:scale-95 transition-transform"
                aria-label="Open Menu"
            >
                <Menu size={24} />
            </button>

            {/* 2. MOBILE BACKDROP OVERLAY */}
            {isOpen && (
                <div
                    className="md:hidden fixed inset-0 bg-black/60 z-40 backdrop-blur-sm transition-opacity"
                    onClick={() => setIsOpen(false)}
                />
            )}

            {/* 3. THE SIDEBAR */}
            <aside
                className={`
                    fixed md:sticky top-0 left-0 z-50 h-screen w-64 bg-[#0f172a] text-white flex flex-col
                    transition-transform duration-300 ease-in-out shadow-2xl md:shadow-none
                    ${isOpen ? 'translate-x-0' : '-translate-x-full'}
                    md:translate-x-0
                `}
            >
                <div className="p-6 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-[#eab308] rounded-lg flex items-center justify-center text-[#0f172a] font-bold text-xl">
                            M
                        </div>
                        <span className="font-bold text-xl tracking-tight">
                            MEMBER<span className="text-[#eab308]">HUB</span>
                        </span>
                    </div>

                    {/* Mobile Close Button inside Sidebar */}
                    <button
                        onClick={() => setIsOpen(false)}
                        className="md:hidden text-slate-400 hover:text-white transition-colors"
                    >
                        <X size={24} />
                    </button>
                </div>

                <nav className="flex-1 px-4 space-y-2 mt-4 overflow-y-auto">
                    <NavItem
                        href="/dashboard"
                        icon={<LayoutDashboard size={20}/>}
                        label="Dashboard"
                        active={pathname === '/dashboard'}
                        onClick={handleNavClick}
                    />
                    <NavItem
                        href="/dashboard/profile"
                        icon={<User size={20}/>}
                        label="My Profile"
                        active={pathname === '/dashboard/profile'}
                        onClick={handleNavClick}
                    />
                    <NavItem
                        href="/dashboard/payments"
                        icon={<CreditCard size={20}/>}
                        label="Make Payment"
                        active={pathname === '/dashboard/payments'}
                        onClick={handleNavClick}
                    />
                    <NavItem
                        href="/dashboard/history"
                        icon={<History size={20}/>}
                        label="Payment History"
                        active={pathname === '/dashboard/history'}
                        onClick={handleNavClick}
                    />
                    <NavItem
                        href="/dashboard/settings"
                        icon={<Settings size={20}/>}
                        label="User Settings"
                        active={pathname === '/dashboard/settings'}
                        onClick={handleNavClick}
                    />
                </nav>

                {/* 4. NEW PROFILE & LOGOUT SECTION */}
                <div className="p-4 border-t border-slate-700 relative">

                    {/* Invisible overlay to close profile menu when clicking outside */}
                    {isProfileMenuOpen && (
                        <div
                            className="fixed inset-0 z-40"
                            onClick={() => setIsProfileMenuOpen(false)}
                        />
                    )}

                    {/* Pop-up Profile Menu */}
                    {isProfileMenuOpen && (
                        <div className="absolute bottom-[calc(100%+0.5rem)] left-4 right-4 bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-bottom-2 duration-200">
                            <div className="p-2 space-y-1">
                                <Link
                                    href="/dashboard/profile"
                                    onClick={handleNavClick}
                                    className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-700 rounded-xl transition-colors"
                                >
                                    <User size={16} className="text-slate-400" />
                                    View Profile
                                </Link>

                                <Link
                                    href="/dashboard/settings"
                                    onClick={handleNavClick}
                                    className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-700 rounded-xl transition-colors"
                                >
                                    <Settings size={16} className="text-slate-400" />
                                    Account Settings
                                </Link>
                            </div>

                            <div className="p-2 border-t border-slate-700 bg-slate-800/50">
                                <button
                                    onClick={handleLogout}
                                    className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-bold text-red-400 hover:bg-red-500/10 hover:text-red-300 rounded-xl transition-colors group"
                                >
                                    <LogOut size={16} className="group-hover:-translate-x-1 transition-transform" />
                                    Sign Out
                                </button>
                            </div>
                        </div>
                    )}

                    {/* User Profile Trigger Card */}
                    <button
                        onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                        className={`w-full flex items-center gap-3 p-2 rounded-2xl border transition-all duration-200 active:scale-[0.98] ${
                            isProfileMenuOpen
                                ? 'bg-slate-800 border-slate-700'
                                : 'bg-transparent border-transparent hover:bg-slate-800 hover:border-slate-700'
                        }`}
                    >
                        {/* Avatar */}
                        <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-slate-700 border border-slate-600 flex items-center justify-center shrink-0">
                            {member?.photoUrl ? (
                                <Image
                                    src={
                                        member.photoUrl.startsWith('http')
                                            ? member.photoUrl
                                            : `${API_BASE}${member.photoUrl}`
                                    }
                                    alt="Profile"
                                    fill
                                    className="object-cover"
                                />
                            ) : (
                                <User size={20} className="text-slate-400" />
                            )}
                        </div>

                        {/* Name & Role Text */}
                        <div className="flex flex-col items-start text-left flex-1 min-w-0">
                            <span className="text-sm font-bold text-white leading-tight truncate w-full">
                                {name}
                            </span>
                            <span className="text-[10px] font-black text-[#eab308] uppercase tracking-widest mt-0.5 truncate w-full">
                                {user?.role || 'Member'}
                            </span>
                        </div>

                        {/* Expand Icon */}
                        <ChevronUp
                            size={18}
                            className={`text-slate-500 transition-transform duration-300 shrink-0 mr-1 ${isProfileMenuOpen ? 'rotate-180' : ''}`}
                        />
                    </button>
                </div>
            </aside>
        </>
    );
};

// NavItem interface
interface NavItemProps {
    href: string;
    icon: React.ReactNode;
    label: string;
    active: boolean;
    onClick: () => void;
}

const NavItem: React.FC<NavItemProps> = ({ href, icon, label, active, onClick }) => (
    <Link
        href={href}
        onClick={onClick}
        className={`flex items-center gap-4 w-full px-4 py-3 rounded-xl transition-all duration-200 font-medium ${
            active
                ? 'bg-[#eab308] text-[#0f172a] shadow-lg shadow-[#eab308]/20'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
        }`}
    >
        {icon}
        <span>{label}</span>
    </Link>
);

export default Sidebar;
