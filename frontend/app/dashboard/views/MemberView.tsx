'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useDashboardSocket } from '@/app/hooks/useDashboardSocket';

interface Payment {
    id: string;
    amount: number;
    paymentDate: string;
    paymentType: string;
}

interface MemberDashboardData {
    duesStatus: 'FULL' | 'PARTIAL' | 'UNPAID';
    totalPaid: number;
    recentPayments: Payment[];
}

export default function MemberView() {
    const { user } = useAuth();
    const [data, setData] = useState<MemberDashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // 1. Memoize the fetch function for the member's personal stats
    const fetchMyStats = useCallback(async () => {
        if (!user?.id) return;

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dashboard/my-stats`, {
                credentials: 'include',
            });

            if (!response.ok) {
                setError('Could not load your dashboard data.');
                return;
            }

            const result = await response.json();
            setData(result);
            setError('');
        } catch {
            setError('An unexpected network error occurred.');
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    // 2. Initial Data Load (Cleaned up for ESLint!)
    useEffect(() => {
        const loadData = async () => {
            if (user?.id) {
                await fetchMyStats();
            }
        };

        loadData();
    }, [user?.id, fetchMyStats]);

    // 3. THE REAL-TIME SOCKET CONNECTION
    // Listens ONLY for updates targeted at this specific user's ID
    useDashboardSocket(`dashboard_updated:${user?.id}`, fetchMyStats);

    // Helper function for dynamic status badge colors
    const getStatusBadge = (status?: string) => {
        switch (status) {
            case 'FULL':
                return <span className="inline-flex items-center rounded-md bg-green-50 px-2 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">Fully Paid</span>;
            case 'PARTIAL':
                return <span className="inline-flex items-center rounded-md bg-yellow-50 px-2 py-1 text-xs font-medium text-yellow-800 ring-1 ring-inset ring-yellow-600/20">Partially Paid</span>;
            case 'UNPAID':
                return <span className="inline-flex items-center rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-600/10">Unpaid</span>;
            default:
                return <span className="inline-flex items-center rounded-md bg-slate-50 px-2 py-1 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-500/10">Pending</span>;
        }
    };

    return (
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8">
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-slate-900">
                    Welcome, {user?.name || user?.email?.split('@')[0] || 'Member'}!
                </h1>
                <p className="mt-2 text-slate-500">
                    Your personal EinsNode dashboard.
                </p>
            </div>

            {error && (
                <div className="mb-6 rounded-lg bg-red-50 p-4 text-sm text-red-700 border border-red-100">{error}</div>
            )}

            {loading ? (
                <div className="text-center py-12 text-slate-500 animate-pulse">Loading your profile...</div>
            ) : (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    {/* Personal Status Card */}
                    <div className="rounded-xl bg-white p-6 shadow-sm border border-slate-100 transition-all duration-300">
                        <h2 className="text-lg font-semibold text-slate-800 mb-4">My Status</h2>
                        <div className="space-y-4">
                            <div className="flex justify-between items-center border-b border-slate-50 pb-3">
                                <span className="text-slate-500">Membership ID</span>
                                <span className="font-mono text-sm text-slate-900 bg-slate-100 px-2 py-1 rounded">
                                    {user?.id?.slice(0, 8).toUpperCase() || 'Pending'}
                                </span>
                            </div>
                            <div className="flex justify-between items-center border-b border-slate-50 pb-3">
                                <span className="text-slate-500">Dues Status</span>
                                {getStatusBadge(data?.duesStatus)}
                            </div>
                            <div className="flex justify-between items-center pb-1">
                                <span className="text-slate-500">Total Contributions</span>
                                <span className="font-medium text-slate-900">
                                    GH₵ {data?.totalPaid?.toLocaleString(undefined, { minimumFractionDigits: 2 }) || '0.00'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Transaction History */}
                    <div className="rounded-xl bg-white p-6 shadow-sm border border-slate-100">
                        <h2 className="text-lg font-semibold text-slate-800 mb-4">Recent Transactions</h2>
                        {data?.recentPayments && data.recentPayments.length > 0 ? (
                            <ul className="space-y-3">
                                {data.recentPayments.map((payment) => (
                                    <li key={payment.id} className="flex justify-between items-center text-sm border-b border-slate-50 pb-2 last:border-0">
                                        <div>
                                            <p className="font-medium text-slate-800">{payment.paymentType}</p>
                                            <p className="text-xs text-slate-400">{new Date(payment.paymentDate).toLocaleDateString()}</p>
                                        </div>
                                        <span className="font-semibold text-green-600">
                                            +GH₵ {payment.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <div className="text-center py-6 text-slate-400 text-sm">
                                No recent transactions found.
                            </div>
                        )}
                    </div>
                </div>
            )}
        </main>
    );
}