'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import DashboardTab from './admin-tabs/DashboardTab';
import MembersTab from './admin-tabs/MembersTab';
import PlaceholderTab from './admin-tabs/PlaceholderTab';
// import { EyeIcon, PencilIcon, TrashIcon } from './admin-tabs/icons';

import {
    DashboardIcon,
    UsersIcon,
    MembersIcon,
    PaymentIcon,
    ReportIcon,
    AnnouncementIcon,
    EventsIcon,
    SettingsIcon, AuditIcon
} from './admin-tabs/icons';
import AuditTab from "@/app/dashboard/views/admin-tabs/AuditTab"; // adjust path if necessary

export default function AdminView() {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('Dashboard');
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

    const menuItems = [
        { id: 'Dashboard', label: 'Dashboard', icon: <DashboardIcon /> },
        { id: 'Users', label: 'Users', icon: <UsersIcon /> },
        { id: 'Members', label: 'Members', icon: <MembersIcon /> },
        { id: 'Payment', label: 'Payment', icon: <PaymentIcon /> },
        { id: 'Report', label: 'Report', icon: <ReportIcon /> },
        { id: 'Announcement', label: 'Announcement', icon: <AnnouncementIcon /> },
        { id: 'Events', label: 'Events', icon: <EventsIcon /> },
        { id: 'Audit', label: 'Audit', icon: <AuditIcon /> },
        { id: 'System Settings', label: 'System Settings', icon: <SettingsIcon /> },
    ];

    // This function acts as a router, loading only the file needed for the active tab
    const renderActiveTab = () => {
        switch (activeTab) {
            case 'Dashboard':
                return <DashboardTab />;
            case 'Members':
                return <MembersTab />;
            case 'Audit':
                return <AuditTab />;
            case 'Payment':
                return <AuditTab />;
            case 'Report':
                return <AuditTab />;
            case 'Announcement':
                return <AuditTab />;
            case 'Events':
                return <AuditTab />;
            case 'Users':
                return <AuditTab />;
            case 'System Settings':
                return <AuditTab />;
            default:
                return <PlaceholderTab tabName={activeTab} />;
        }
    };

    return (
        <div className="relative min-h-screen bg-[#f4f6f9] text-[#091530] flex overflow-hidden select-none">
            {/* Background Patterns */}
            <div className="absolute inset-0 overflow-hidden -z-10">
                <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-blue-100/40 blur-[130px]" />
                <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-[#facc15]/10 blur-[130px]" />
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f080_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f080_1px,transparent_1px)] bg-size-[32px_32px]" />
            </div>

            {/* Desktop Sidebar */}
            <aside className="hidden md:flex flex-col w-64 bg-white border-r border-slate-200/80 shrink-0 select-none z-20 shadow-sm">
                <div className="p-6 border-b border-slate-200/60 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#facc15] flex items-center justify-center font-black text-[#020817] shadow-lg shadow-[#facc15]/20">E</div>
                    <div>
                        <h2 className="text-base font-bold text-[#091530] tracking-wide">Exec HQ</h2>
                        <p className="text-xs text-slate-500">Admin Control Panel</p>
                    </div>
                </div>

                <nav className="flex-1 py-6 px-4 space-y-1.5 overflow-y-auto">
                    {menuItems.map((item) => (
                        <button
                            key={item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold tracking-wide transition-all duration-200 ${
                                activeTab === item.id
                                    ? 'bg-[#facc15] text-[#020817] shadow-md shadow-[#facc15]/15'
                                    : 'text-slate-600 hover:bg-slate-100/70 hover:text-[#091530]'
                            }`}
                        >
                            {item.icon}
                            {item.label}
                        </button>
                    ))}
                </nav>

                <div className="p-4 border-t border-slate-200/60">
                    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200/40">
                        <div className="w-8 h-8 rounded-full bg-slate-200 border border-slate-300 flex items-center justify-center font-bold text-[#091530] text-sm">
                            {user?.email ? user.email.slice(0, 2).toUpperCase() : 'EX'}
                        </div>
                        <div className="overflow-hidden">
                            <p className="text-xs font-bold text-[#091530] truncate">{user?.email || 'Executive User'}</p>
                            <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Super Administrator</span>
                        </div>
                    </div>
                </div>
            </aside>

            {/* Mobile Sidebar & Header logic remains identical (omitted for brevity, keep your existing mobile sidebar HTML here) */}

            {/* Main Content Wrapper */}
            <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
                <main className="flex-1 p-6 md:p-8 lg:p-10 select-text max-w-7xl w-full mx-auto">
                    {/* THIS IS WHERE THE MAGIC HAPPENS */}
                    {renderActiveTab()}

                </main>
            </div>
        </div>
    );
}