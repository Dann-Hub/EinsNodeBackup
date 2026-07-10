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
    subItems?: { id: string; label: string; href: string }[];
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
            { id: 'Debtors List', label: 'Debtors List', href: '/dashboard/payment/debtors-list' },
            { id: 'Record Payment', label: 'Record Payment', href: '/dashboard/payment/record' },
            { id: 'Verify Receipt', label: 'Verify Receipt  ', href: '/dashboard/payment/verify-receipt' },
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
            { id: 'Dues Configuration', label: 'Dues Configuration', href: '/dashboard/settings/dues-configuration' },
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
                className="md:hidden fixed top-4 left-4 z-40 p-2 bg-[#091530] text-[#facc15] rounded-lg shadow-lg border border-slate-700 active:scale-95 transition-transform"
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
                    fixed md:sticky top-0 left-0 z-50 h-screen w-64 bg-white border-r border-slate-200/80 flex flex-col
                    shrink-0 select-none shadow-2xl md:shadow-sm transition-transform duration-300 ease-in-out
                    ${isOpen ? 'translate-x-0' : '-translate-x-full'}
                    md:translate-x-0
                `}
            >
                <div className="p-6 border-b border-slate-200/60 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[#facc15] flex items-center justify-center font-black text-[#020817] shadow-lg shadow-[#facc15]/20">E</div>
                        <div>
                            <h2 className="text-base font-bold text-[#091530] tracking-wide">Exec HQ</h2>
                            <p className="text-xs text-slate-500">Admin Control Panel</p>
                        </div>
                    </div>

                    {/* Mobile Close Button inside Sidebar */}
                    <button
                        onClick={() => setIsOpen(false)}
                        className="md:hidden text-slate-400 hover:text-[#091530] transition-colors"
                        aria-label="Close Menu"
                    >
                        <X size={24} />
                    </button>
                </div>

                <nav className="flex-1 py-6 px-4 space-y-1.5 overflow-y-auto">
                    {menuItems.map((item) => {
                        const hasSubItems = !!item.subItems;
                        const isExpanded = expandedMenus[item.id];
                        const active = isItemActive(item);

                        const buttonClasses = `w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold tracking-wide transition-all duration-200 ${
                            active
                                ? 'bg-[#facc15] text-[#020817] shadow-md shadow-[#facc15]/15'
                                : 'text-slate-600 hover:bg-slate-100/70 hover:text-[#091530]'
                        }`;

                        return (
                            <div key={item.id} className="space-y-1">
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
                                    <div className="pl-9 space-y-1 animate-in slide-in-from-top-2 duration-200">
                                        {item.subItems?.map((sub) => (
                                            <Link
                                                key={sub.id}
                                                href={sub.href}
                                                onClick={() => setIsOpen(false)}
                                                className={`block w-full text-left px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                                                    pathname === sub.href
                                                        ? 'text-[#020817] bg-slate-100'
                                                        : 'text-slate-500 hover:text-[#091530] hover:bg-slate-50'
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
