'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, ChevronRight, Menu, SettingsIcon, UsersIcon, X } from 'lucide-react';
import {
    AnnouncementIcon, AuditIcon,
    DashboardIcon, EventsIcon,
    MembersIcon,
    PaymentIcon,
    ReportIcon
} from "@/app/dashboard/views/admin/admin-tabs/icons";

interface MenuItem {
    id: string;
    label: string;
    icon: React.ReactNode;
    href?: string;
    subItems?: { id: string; label: string; href: string; external?: boolean }[];
}

const menuItems: MenuItem[] = [
    { id: 'Dashboard', label: 'Dashboard', icon: <DashboardIcon />, href: '/dashboard' },
    { id: 'Members', label: 'Members', icon: <MembersIcon />, href: '/dashboard/members' },
    {
        id: 'Payment',
        label: 'Payment',
        icon: <PaymentIcon />,
        subItems: [
            { id: 'Summary', label: 'Summary', href: '/dashboard/payment/summary' },
            { id: 'Payment List', label: 'Payment List', href: '/dashboard/payment/list' },
            { id: 'Verify Receipt', label: 'Verify Receipt', href: '/verify', external: true },
            { id: 'Bill Management', label: 'Bill Management', href: '/dashboard/payment/bill-management' },
            { id: 'Payment Accounts', label: 'Payment Accounts', href: '/dashboard/payment/payment-accounts' },
        ]
    },
    { id: 'Announcement', label: 'Announcement', icon: <AnnouncementIcon />, href: '/dashboard/announcement' },
    { id: 'Events', label: 'Events', icon: <EventsIcon />, href: '/dashboard/events' },
    { id: 'Report', label: 'Report', icon: <ReportIcon />, href: '/dashboard/report' },
    { id: 'Audit', label: 'Audit', icon: <AuditIcon />, href: '/dashboard/audit' },
    { id: 'Users', label: 'Users', icon: <UsersIcon />, href: '/dashboard/users' },
    {
        id: 'System Settings',
        label: 'System Settings',
        icon: <SettingsIcon />,
        subItems: [
            { id: 'Association Info', label: 'Association Info', href: '/dashboard/settings/association-info' },
            { id: 'Payment Methods', label: 'Payment Methods', href: '/dashboard/settings/payment-methods' },
        ]
    },
];

export default function AdminSidebar() {
    const pathname = usePathname();

    const initialExpanded = menuItems.reduce<Record<string, boolean>>((acc, item) => {
        acc[item.id] = !!item.subItems?.some((sub) => pathname.startsWith(sub.href));
        return acc;
    }, {});

    const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>(initialExpanded);
    const [isOpen, setIsOpen] = useState(false);

    const toggleMenu = (id: string) => {
        setExpandedMenus(prev => ({
            ...prev,
            [id]: !prev[id]
        }));
    };

    const isItemActive = (item: MenuItem) =>
        (item.href ? pathname === item.href : false) ||
        !!item.subItems?.some((sub) => pathname.startsWith(sub.href));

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
                    <div className="w-8 h-8 rounded-lg bg-amber-accent shrink-0" />
                    <span className="font-display font-bold text-lg text-ink-inverse tracking-tight">GESA UENR</span>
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
                    {menuItems.map((item) => {
                        const hasSubItems = !!item.subItems;
                        const isExpanded = expandedMenus[item.id];
                        const active = isItemActive(item);

                        const buttonClasses = `w-full flex items-center justify-between gap-3 px-6 py-3 border-l-[3px] text-sm tracking-wide transition-all duration-200 ${
                            active
                                ? 'border-amber-accent bg-navy-900 text-ink-inverse font-semibold'
                                : 'border-transparent text-ink-inverse-muted font-medium hover:bg-navy-900/60 hover:text-ink-inverse'
                        }`;

                        return (
                            <div key={item.id}>
                                {hasSubItems ? (
                                    <button onClick={() => toggleMenu(item.id)} className={buttonClasses}>
                                        <div className="flex items-center gap-3.5">
                                            {item.icon}
                                            {item.label}
                                        </div>
                                        {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                    </button>
                                ) : (
                                    <Link href={item.href ?? '#'} onClick={() => setIsOpen(false)} className={buttonClasses}>
                                        <div className="flex items-center gap-3.5">
                                            {item.icon}
                                            {item.label}
                                        </div>
                                    </Link>
                                )}

                                {/* Sub Items Logic */}
                                {hasSubItems && isExpanded && (
                                    <div className="pl-[46px] pr-6 py-1 flex flex-col animate-in slide-in-from-top-2 duration-200">
                                        {item.subItems?.map((sub) => (
                                            <Link
                                                key={sub.id}
                                                href={sub.href}
                                                onClick={() => setIsOpen(false)}
                                                target={sub.external ? '_blank' : undefined}
                                                rel={sub.external ? 'noopener noreferrer' : undefined}
                                                className={`block w-full text-left py-2 text-xs transition-all ${
                                                    pathname === sub.href
                                                        ? 'text-ink-inverse font-bold'
                                                        : 'text-ink-inverse-faint font-medium hover:text-ink-inverse'
                                                }`}
                                            >
                                                {sub.label}
                                            </Link>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </nav>
            </aside>
        </>
    );
}
