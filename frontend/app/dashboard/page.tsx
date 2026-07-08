'use client';

import { useAuth } from '@/context/AuthContext';
import AdminDashboardTab from './views/admin/admin-tabs/DashboardTab';
import MemberDashboardTab from './views/member/member-tabs/DashboardTab';

export default function DashboardIndexPage() {
    const { user } = useAuth();

    const parsedUser = typeof user === 'string' ? JSON.parse(user) : user;
    const actualUser = parsedUser?.role ? parsedUser : parsedUser?.user;
    const role = actualUser?.role?.toUpperCase();
    const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

    return isAdmin ? <AdminDashboardTab /> : <MemberDashboardTab />;
}
