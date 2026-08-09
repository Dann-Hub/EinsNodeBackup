'use client';

import { useAuth } from '@/context/AuthContext';
import { hasPermission } from '@/utils/permissions';
import AdminDashboardTab from './views/admin/admin-tabs/DashboardTab';
import MemberDashboardTab from './views/member/member-tabs/DashboardTab';

export default function DashboardIndexPage() {
    const { user } = useAuth();

    // The admin dashboard is revenue-heavy aggregates — backed by
    // reports.view-gated endpoints. Admin/patron hold the full catalog;
    // executives see it only if a current position grants reports.view,
    // everyone else lands on their personal member dashboard.
    const showAdminStats = hasPermission(user, 'reports.view');

    return showAdminStats ? <AdminDashboardTab /> : <MemberDashboardTab />;
}
