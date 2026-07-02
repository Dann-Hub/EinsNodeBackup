import { useState } from 'react';
import {ChevronDown, ChevronRight, SettingsIcon, UsersIcon} from 'lucide-react';
import {
    AnnouncementIcon, AuditIcon,
    DashboardIcon, EventsIcon,
    MembersIcon,
    PaymentIcon,
    ReportIcon
} from "@/app/dashboard/views/admin/admin-tabs/icons";
import {useAuth} from "@/context/AuthContext";
import DuesConfigTab from "@/app/dashboard/views/admin/admin-tabs/DuesConfigTab";
import DashboardTab from "@/app/dashboard/views/admin/admin-tabs/DashboardTab";
import MembersTab from "@/app/dashboard/views/admin/admin-tabs/MembersTab";
import AuditTab from "@/app/dashboard/views/admin/admin-tabs/AuditTab";
import PaymentTab from "@/app/dashboard/views/admin/admin-tabs/PaymentTab";
import PlaceholderTab from "@/app/dashboard/views/admin/admin-tabs/PlaceholderTab";
import PaymentSummaryPage from "@/app/dashboard/views/admin/admin-tabs/payment-view/PaymentSummaryPage";
import PaymentListPage from "@/app/dashboard/views/admin/admin-tabs/payment-view/PaymentListPage";
import RecordPaymentPage from "@/app/dashboard/views/admin/admin-tabs/payment-view/RecordPaymentPage";
import VerifyReceiptPage from "@/app/dashboard/views/admin/admin-tabs/payment-view/VerifyReceiptPage";
import DebtorsListPage from "@/app/dashboard/views/admin/admin-tabs/payment-view/DebtorsList"; // Add these for the arrows

export default function AdminView() {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('Dashboard');
    const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({ 'System Settings': false });

    const menuItems = [
        { id: 'Dashboard', label: 'Dashboard', icon: <DashboardIcon /> },
        { id: 'Members', label: 'Members', icon: <MembersIcon /> },
        {
            id: 'Payment',
            label: 'Payment',
            icon: <PaymentIcon />,
            subItems: [
                { id: 'Summary', label: 'Summary' },
                { id: 'Payment List', label: 'Payment List' },
                { id: 'Debtors List', label: 'Debtors List' },
                { id: 'Record Payment', label: 'Record Payment' },
                { id: 'Verify Receipt', label: 'Verify Receipt  ' },
            ]
        },
        { id: 'Announcement', label: 'Announcement', icon: <AnnouncementIcon /> },
        { id: 'Events', label: 'Events', icon: <EventsIcon /> },
        { id: 'Report', label: 'Report', icon: <ReportIcon /> },
        { id: 'Audit', label: 'Audit', icon: <AuditIcon /> },
        { id: 'Users', label: 'Users', icon: <UsersIcon /> },
        {
            id: 'System Settings',
            label: 'System Settings',
            icon: <SettingsIcon />,
            subItems: [
                { id: 'Dues Configuration', label: 'Dues Configuration' },
                { id: 'Association Info', label: 'Association Info' },
                { id: 'Payment Methods', label: 'Payment Methods' },
            ]
        },
    ];

    const toggleMenu = (id: string) => {
        setExpandedMenus(prev => ({
            ...prev,
            [id]: !prev[id]
        }));
    };

    const renderActiveTab = () => {
        switch (activeTab) {
            case 'Dashboard': return <DashboardTab />;
            case 'Members': return <MembersTab />;
            case 'Audit': return <AuditTab />;
            case 'Summary': return <PaymentSummaryPage/>;
            case 'Payment List': return <PaymentListPage/>;
            case 'Debtors List': return <DebtorsListPage />;
            case 'Record Payment': return <RecordPaymentPage/>;
            case 'Verify Receipt': return <VerifyReceiptPage/>;
            case 'Dues Configuration': return <DuesConfigTab />;
            // case 'Debtors List': return <DuesConfigTab />;
            // Add other cases as needed
            default: return <PlaceholderTab tabName={activeTab} />;
        }
    };

    return (
        <div className="relative min-h-screen bg-[#f4f6f9] text-[#091530] flex overflow-hidden select-none">
            {/* ... Background Patterns ... */}

            <aside className="hidden md:flex flex-col w-64 bg-white border-r border-slate-200/80 shrink-0 select-none z-20 shadow-sm">
                <div className="p-6 border-b border-slate-200/60 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#facc15] flex items-center justify-center font-black text-[#020817] shadow-lg shadow-[#facc15]/20">E</div>
                    <div>
                        <h2 className="text-base font-bold text-[#091530] tracking-wide">Exec HQ</h2>
                        <p className="text-xs text-slate-500">Admin Control Panel</p>
                    </div>
                </div>

                <nav className="flex-1 py-6 px-4 space-y-1.5 overflow-y-auto">
                    {menuItems.map((item) => {
                        const hasSubItems = !!item.subItems;
                        const isExpanded = expandedMenus[item.id];

                        return (
                            <div key={item.id} className="space-y-1">
                                <button
                                    onClick={() => {
                                        if (hasSubItems) {
                                            toggleMenu(item.id);
                                        } else {
                                            setActiveTab(item.id);
                                        }
                                    }}
                                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold tracking-wide transition-all duration-200 ${
                                        activeTab === item.id || (hasSubItems && item.subItems?.some(s => s.id === activeTab))
                                            ? 'bg-[#facc15] text-[#020817] shadow-md shadow-[#facc15]/15'
                                            : 'text-slate-600 hover:bg-slate-100/70 hover:text-[#091530]'
                                    }`}
                                >
                                    <div className="flex items-center gap-3.5">
                                        {item.icon}
                                        {item.label}
                                    </div>
                                    {hasSubItems && (
                                        isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />
                                    )}
                                </button>

                                {/* Sub Items Logic */}
                                {hasSubItems && isExpanded && (
                                    <div className="pl-9 space-y-1 animate-in slide-in-from-top-2 duration-200">
                                        {item.subItems?.map((sub) => (
                                            <button
                                                key={sub.id}
                                                onClick={() => setActiveTab(sub.id)}
                                                className={`w-full text-left px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                                                    activeTab === sub.id
                                                        ? 'text-[#020817] bg-slate-100'
                                                        : 'text-slate-500 hover:text-[#091530] hover:bg-slate-50'
                                                }`}
                                            >
                                                {sub.label}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </nav>

                {/* ... User Profile Footer ... */}
            </aside>

            {/* Main Content */}
            <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
                <main className="flex-1 p-6 md:p-8 lg:p-10 select-text max-w-7xl w-full mx-auto">
                    {renderActiveTab()}
                </main>
            </div>
        </div>
    );
}