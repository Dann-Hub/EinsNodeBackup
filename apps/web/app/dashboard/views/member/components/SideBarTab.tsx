'use client';

import React, { useState } from 'react';
import BrandLogo from '@/components/BrandLogo';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useBranding } from '@/context/BrandingContext';
import {
    LayoutDashboard, User, CreditCard, History, Settings, Menu, X
} from 'lucide-react';

const navItems = [
    { href: '/dashboard', icon: <LayoutDashboard size={18} />, label: 'Dashboard' },
    { href: '/dashboard/profile', icon: <User size={18} />, label: 'My Profile' },
    { href: '/dashboard/payments', icon: <CreditCard size={18} />, label: 'Make Payment' },
    { href: '/dashboard/history', icon: <History size={18} />, label: 'Payment History' },
    { href: '/dashboard/settings', icon: <Settings size={18} />, label: 'User Settings' },
];

const Sidebar = () => {
    const brand = useBranding();
    const [isOpen, setIsOpen] = useState(false);
    const pathname = usePathname();

    return (
        <>
            {/* MOBILE HAMBURGER BUTTON */}
            <button
                onClick={() => setIsOpen(true)}
                className="md:hidden fixed top-4 left-4 z-40 p-2 bg-navy-950 text-amber-accent rounded-lg shadow-lg border border-navy-800 active:scale-95 transition-transform"
                aria-label="Open Menu"
            >
                <Menu size={24} />
            </button>

            {/* MOBILE BACKDROP OVERLAY */}
            {isOpen && (
                <div
                    className="md:hidden fixed inset-0 bg-black/60 z-40 backdrop-blur-sm transition-opacity"
                    onClick={() => setIsOpen(false)}
                />
            )}

            <aside
                className={`
                    fixed md:relative top-0 left-0 z-50 h-screen md:h-full w-64 bg-navy-950 flex flex-col
                    shrink-0 select-none shadow-2xl transition-transform duration-300 ease-in-out
                    ${isOpen ? 'translate-x-0' : '-translate-x-full'}
                    md:translate-x-0
                `}
            >
                <div className="flex items-center gap-3 px-6 py-6">
                    <span className="w-8 h-8 rounded-full bg-white overflow-hidden shrink-0">
                        <BrandLogo src={brand.logoUrl} alt="" size={32} />
                    </span>
                    <span className="font-display font-bold text-lg text-ink-inverse tracking-tight">{brand.name}</span>
                    {/* Mobile Close Button inside Sidebar */}
                    <button
                        onClick={() => setIsOpen(false)}
                        className="md:hidden ml-auto text-ink-inverse-muted hover:text-ink-inverse transition-colors"
                        aria-label="Close Menu"
                    >
                        <X size={24} />
                    </button>
                </div>

                <nav className="flex-1 pb-6 space-y-px overflow-y-auto">
                    {navItems.map((item) => {
                        const active = pathname === item.href;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={() => setIsOpen(false)}
                                className={`w-full flex items-center gap-3.5 px-6 py-3 border-l-[3px] text-sm tracking-wide transition-all duration-200 ${
                                    active
                                        ? 'border-amber-accent bg-navy-900 text-ink-inverse font-semibold'
                                        : 'border-transparent text-ink-inverse-muted font-medium hover:bg-navy-900/60 hover:text-ink-inverse'
                                }`}
                            >
                                {item.icon}
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>
            </aside>
        </>
    );
};

export default Sidebar;
