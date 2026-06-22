'use client';

import { useAuth } from '@/context/AuthContext';

export default function MemberView() {
    const { user } = useAuth();

    return (
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8">
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-slate-900">
                    Welcome, {user?.name || 'Member'}!
                </h1>
                <p className="mt-2 text-slate-500">
                    Your personal Dashboard
                </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Personal Status Card */}
                <div className="rounded-xl bg-white p-6 shadow-sm border border-slate-100">
                    <h2 className="text-lg font-semibold text-slate-800 mb-4">My Status</h2>
                    <div className="space-y-4">
                        <div className="flex justify-between items-center border-b border-slate-50 pb-2">
                            <span className="text-slate-500">Membership ID</span>
                            <span className="font-medium text-slate-900">{user?.id?.slice(0, 8).toUpperCase() || 'Pending'}</span>
                        </div>
                        <div className="flex justify-between items-center border-b border-slate-50 pb-2">
                            <span className="text-slate-500">Dues Status</span>
                            <span className="inline-flex items-center rounded-md bg-yellow-50 px-2 py-1 text-xs font-medium text-yellow-800 ring-1 ring-inset ring-yellow-600/20">
                Pending Verification
              </span>
                        </div>
                    </div>
                </div>

                {/* Quick Actions / Announcements */}
                <div className="rounded-xl bg-white p-6 shadow-sm border border-slate-100">
                    <h2 className="text-lg font-semibold text-slate-800 mb-4">Upcoming Events</h2>
                    <div className="rounded-lg bg-blue-50 p-4 border border-blue-100">
                        <p className="font-medium text-blue-900">General Assembly Meeting</p>
                        <p className="text-sm text-blue-700 mt-1">Friday, 4:00 PM at the Main Auditorium.</p>
                    </div>
                </div>
            </div>
        </main>
    );
}