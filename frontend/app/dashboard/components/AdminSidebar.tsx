'use client';

import { useState } from 'react';
import BrandLogo from '@/components/BrandLogo';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    Award, ChevronDown, ChevronRight, CreditCard, Globe, History,
    Menu, Newspaper, SettingsIcon, User as UserIcon, UsersIcon, X
} from 'lucide-react';
import {
    AnnouncementIcon, AuditIcon, BillManagementIcon,
    DashboardIcon, EventsIcon, ManagePositionsIcon,
    MembersIcon,
    PaymentIcon,
    ReportIcon
} from "@/app/dashboard/views/admin/admin-tabs/icons";
import { useAuth } from '@/context/AuthContext';
import { useBranding } from '@/context/BrandingContext';
import {
    hasPermission, isAdmin, isExecutive,
    type PermissionedUser,
} from '@/utils/permissions';

interface SubItem {
    id: string;
    label: string;
    href: string;
    external?: boolean;
    // Omitted = visible to everyone who can see the parent group
    visible?: (user: PermissionedUser) => boolean;
}

interface MenuItem {
    id: string;
    label: string;
    icon: React.ReactNode;
    href?: string;
    subItems?: SubItem[];
    // Omitted = visible to every admin-shell user
    visible?: (user: PermissionedUser) => boolean;
}

// Menu visibility mirrors utils/permissions.ts route rules. Cosmetic only —
// the backend re-checks the permission on every API call.
const menuItems: MenuItem[] = [
    { id: 'Dashboard', label: 'Dashboard', icon: <DashboardIcon />, href: '/dashboard' },
    {
        id: 'Members', label: 'Members', icon: <MembersIcon />, href: '/dashboard/members',
        visible: (u) => hasPermission(u, 'members.view', 'members.manage'),
    },
    {
        id: 'Payment',
        label: 'Payment',
        icon: <PaymentIcon />,
        subItems: [
            { id: 'Summary', label: 'Summary', href: '/dashboard/payment/summary', visible: (u) => hasPermission(u, 'payments.view') },
            { id: 'Payment List', label: 'Payment List', href: '/dashboard/payment/list', visible: (u) => hasPermission(u, 'payments.view', 'payments.record') },
            { id: 'Debtors List', label: 'Debtors List', href: '/dashboard/payment/debt-management', visible: (u) => hasPermission(u, 'payments.view') },
            { id: 'Payment Accounts', label: 'Payment Accounts', href: '/dashboard/payment/payment-accounts', visible: (u) => hasPermission(u, 'payment-accounts.view') },
            { id: 'Paystack Transactions', label: 'Paystack Transactions', href: '/dashboard/paystack-transactions', visible: (u) => hasPermission(u, 'payments.view') },
        ],
        visible: (u) => hasPermission(u, 'payments.view', 'payments.record', 'bills.manage', 'payment-accounts.view'),
    },
    {
        id: 'Bills Management',
        label: 'Bills Management',
        icon: <BillManagementIcon />,
        subItems: [
           { id: 'Create Bill', label: 'Create Bill', href: '/dashboard/payment/bill-management/create-bill', visible: (u) => hasPermission(u, 'bills.manage') },
            { id: 'Bill a Member', label: 'Bill a Member', href: '/dashboard/payment/bill-management/bill-member', visible: (u) => hasPermission(u, 'bills.manage') },
        ],
        visible: (u) => hasPermission(u, 'payments.view', 'payments.record', 'bills.manage', 'payment-accounts.view'),
    },
    {
        id: 'Announcement', label: 'Announcement', icon: <AnnouncementIcon />, href: '/dashboard/announcement',
        visible: (u) => hasPermission(u, 'announcements.create', 'announcements.publish'),
    },
    {
        id: 'Events', label: 'Events', icon: <EventsIcon />, href: '/dashboard/events',
        visible: (u) => hasPermission(u, 'events.manage'),
    },
    {
        id: 'Site Content',
        label: 'Site Content',
        icon: <Globe size={18} />,
        subItems: [
            { id: 'Opportunities', label: 'Opportunities', href: '/dashboard/content/opportunities', visible: (u) => hasPermission(u, 'opportunities.manage') },
            { id: 'Spotlights', label: 'Spotlights', href: '/dashboard/content/spotlights', visible: (u) => hasPermission(u, 'spotlights.manage') },
            { id: 'Gallery', label: 'Gallery', href: '/dashboard/content/gallery', visible: (u) => hasPermission(u, 'gallery.manage') },
            // Hero uploads are admin-only on the backend (@Roles(ADMIN))
            { id: 'Hero Carousel', label: 'Hero Carousel', href: '/dashboard/content/hero', visible: isAdmin },
        ],
        visible: (u) => hasPermission(u, 'opportunities.manage', 'gallery.manage', 'spotlights.manage') || isAdmin(u),
    },
    {
        // Rich-text bulletins/blog posts authored in the rich-text editor
        id: 'Blog', label: 'Blog', icon: <Newspaper size={18} />, href: '/dashboard/blog',
        visible: (u) => hasPermission(u, 'blog.manage'),
    },
    {
        // Staff plus positions granted executives.appoint (e.g. President)
        id: 'Executives', label: 'Executives', icon: <Award size={18} />, href: '/dashboard/executives',
        visible: (u) => hasPermission(u, 'executives.appoint'),
    },
    {
        // Admin-only: every write route on /positions is @Roles(ADMIN), so
        // showing this to executives.appoint holders only leads them to a 403.
        id: 'Manage Positions', label: 'Manage Positions', icon: <ManagePositionsIcon/>, href: '/dashboard/positions',
        visible: isAdmin,
    },
    {
        id: 'Report', label: 'Report', icon: <ReportIcon />, href: '/dashboard/report',
        visible: (u) => hasPermission(u, 'reports.view'),
    },
    {
        id: 'Audit', label: 'Audit', icon: <AuditIcon />, href: '/dashboard/audit',
        visible: (u) => hasPermission(u, 'audit.view'),
    },
    { id: 'Users', label: 'Users', icon: <UsersIcon />, href: '/dashboard/users', visible: isAdmin },
    {
        id: 'System Settings',
        label: 'System Settings',
        icon: <SettingsIcon />,
        subItems: [
            { id: 'Association Info', label: 'Association Info', href: '/dashboard/settings/association-info' },
            { id: 'Appearance', label: 'Appearance', href: '/dashboard/settings/appearance' },
            { id: 'Programmes', label: 'Programmes', href: '/dashboard/settings/programmes' },
            { id: 'Payment Methods', label: 'Payment Methods', href: '/dashboard/settings/payment-methods' },
        ],
        visible: isAdmin,
    },
];

// Executives keep their personal member pages alongside the admin shell
const personalItems: MenuItem[] = [
    { id: 'My Profile', label: 'My Profile', icon: <UserIcon size={18} />, href: '/dashboard/profile' },
    { id: 'Make Payment', label: 'Make Payment', icon: <CreditCard size={18} />, href: '/dashboard/payments' },
    { id: 'Payment History', label: 'Payment History', icon: <History size={18} />, href: '/dashboard/history' },
];

export default function AdminSidebar() {
    const pathname = usePathname();
    const { user } = useAuth();
    const brand = useBranding();

    const visibleItems = user
        ? menuItems.filter((item) => !item.visible || item.visible(user))
            .map((item) => ({
                ...item,
                subItems: item.subItems?.filter((sub) => !sub.visible || sub.visible(user)),
            }))
        : [];
    const showPersonal = isExecutive(user);

    const initialExpanded = visibleItems.reduce<Record<string, boolean>>((acc, item) => {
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
                    <span className="w-8 h-8 rounded-full bg-white overflow-hidden shrink-0">
                        <BrandLogo src={brand.logoUrl} alt={`${brand.name} logo`} size={32} />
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
                    {visibleItems.map((item) => {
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
                                    <div className="pl-11.5 pr-6 py-1 flex flex-col animate-in slide-in-from-top-2 duration-200">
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

                    {/* Personal member pages for executives (they stay members) */}
                    {showPersonal && (
                        <>
                            <div className="px-6 pt-6 pb-2 text-[10px] font-bold uppercase tracking-widest text-ink-inverse-faint">
                                My Portal
                            </div>
                            {personalItems.map((item) => (
                                <Link
                                    key={item.id}
                                    href={item.href ?? '#'}
                                    onClick={() => setIsOpen(false)}
                                    className={`w-full flex items-center gap-3.5 px-6 py-3 border-l-[3px] text-sm tracking-wide transition-all duration-200 ${
                                        pathname === item.href
                                            ? 'border-amber-accent bg-navy-900 text-ink-inverse font-semibold'
                                            : 'border-transparent text-ink-inverse-muted font-medium hover:bg-navy-900/60 hover:text-ink-inverse'
                                    }`}
                                >
                                    {item.icon}
                                    {item.label}
                                </Link>
                            ))}
                        </>
                    )}
                </nav>
            </aside>
        </>
    );
}
