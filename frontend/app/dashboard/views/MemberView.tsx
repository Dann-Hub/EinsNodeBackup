import React, { useState } from 'react';
// import Sidebar from './components/Sidebar';
// import DashboardHome from './views/DashboardHome';
// import UserSettings from "@/app/dashboard/views/member/member-tabs/SettingsTab";
import { Bell } from 'lucide-react';
import Sidebar from "@/app/dashboard/views/member/components/SideBarTab";
import ProfileTab from "@/app/dashboard/views/member/member-tabs/ProfileTab";
import UserSettings from "@/app/dashboard/views/member/member-tabs/SettingsTab";
import DashboardHome from "@/app/dashboard/views/member/member-tabs/DashboardTab";
import Payments from "@/app/dashboard/views/member/member-tabs/PaymentTab";
import PaymentHistoryTab from "@/app/dashboard/views/member/member-tabs/PaymentHistoryTab";

const MembersView = () => {
    const [activeTab, setActiveTab] = useState('dashboard');

    const renderContent = () => {
        switch (activeTab) {
            case 'dashboard':
                return <DashboardHome
                    setActiveTab={setActiveTab}
                />;
            case 'profile':
                return <ProfileTab />;
            case 'settings':
                return <UserSettings />;
            case 'history':
                return <PaymentHistoryTab />;
            case 'payments':
                return <Payments/>;
            default:
                return <DashboardHome/>;
        }
    };

    return (
        <div className="flex h-screen bg-[#f8fafc] overflow-hidden">
            {/* 1. Sidebar Component */}
            <Sidebar
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                onLogout={() => console.log('Logout logic')}
            />

            {/* 2. Main Area */}
            <main className="flex-1 flex flex-col h-full overflow-hidden">

                {/* Dynamic View Content */}
                <div className="flex-1 overflow-y-auto p-8 scrollbar-hide">
                    <div className="max-w-6xl mx-auto">
                        {renderContent()}
                    </div>
                </div>
            </main>
        </div>
    );
};

export default MembersView;