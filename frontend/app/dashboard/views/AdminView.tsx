'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';

interface Transaction {
    id: string;
    amount: number;
    paymentDate: string;
    paymentType: string;
    member: { firstName: string; lastName: string; department: string; level: string; };
}

interface DashboardData {
    members: { total: number; active: number; alumni: number; inactive: number; };
    payments: { totalRevenue: number; thisMonth: number; duesRevenue: number; donationRevenue: number; };
    academics: { byLevel: Record<string, number>; byDepartment: Record<string, number>; byProgramme: Record<string, number>; };
    dues: { fullPaidMembers: number; partialPaidMembers: number; unpaidMembers: number; };
    activity: { newMembersThisMonth: number; newPaymentsThisMonth: number; };
    recentTransactions: Transaction[];
}

export default function AdminView() {
    const { user } = useAuth();
    const [data, setData] = useState<DashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchDashboardData = async () => {
            try {
                const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dashboard/statistics`, {
                    credentials: 'include',
                });

                if (!response.ok) {
                    setError('Could not load association data. Please try again.');
                    setLoading(false);
                    return;
                }

                const result = await response.json();
                setData(result);
            } catch {
                setError('An unexpected network error occurred.');
            } finally {
                setLoading(false);
            }
        };

        if (user?.email) fetchDashboardData().catch(console.error);
    }, [user?.email]);

    return (
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8">
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-slate-900">Executive Headquarters</h1>
                <p className="mt-2 text-slate-500">Association overview and financial metrics for this month.</p>
            </div>

            {error && (
                <div className="mb-6 rounded-lg bg-red-50 p-4 text-sm text-red-700 border border-red-100">{error}</div>
            )}

            {loading ? (
                <div className="text-center py-12 text-slate-500">Loading metrics...</div>
            ) : data ? (
                <div className="space-y-8">

                    {/* Membership KPIs */}
                    <div>
                        <h2 className="text-lg font-semibold text-slate-800 mb-4">Membership Overview</h2>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <StatCard title="Total Members" value={data.members.total} subtitle={`${data.activity.newMembersThisMonth} new this month`} />
                            <StatCard title="Active Members" value={data.members.active} subtitle="Currently engaged" />
                            <StatCard title="Inactive Members" value={data.members.inactive} subtitle="Needs follow-up" />
                            <StatCard title="Alumni" value={data.members.alumni} subtitle="Graduated network" />
                        </div>
                    </div>

                    {/* Financial Health */}
                    <div>
                        <h2 className="text-lg font-semibold text-slate-800 mb-4">Financial Health</h2>
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            <div className="rounded-xl bg-blue-600 p-6 text-white shadow-sm">
                                <p className="text-blue-100 text-sm font-medium">Total Revenue</p>
                                <p className="mt-2 text-4xl font-bold border-b border-blue-500 pb-4 mb-4">
                                    GH₵ {data.payments.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </p>
                                <div className="flex justify-between text-sm">
                                    <span>This Month: GH₵ {data.payments.thisMonth.toLocaleString()}</span>
                                    <span>New Payments: {data.activity.newPaymentsThisMonth}</span>
                                </div>
                            </div>

                            <div className="rounded-xl bg-white p-6 shadow-sm border border-slate-100 lg:col-span-2">
                                <p className="text-sm font-medium text-slate-500 mb-4">Dues Payment Status</p>
                                <div className="grid grid-cols-3 gap-4 text-center">
                                    <div className="p-4 bg-green-50 rounded-lg border border-green-100">
                                        <p className="text-2xl font-bold text-green-700">{data.dues.fullPaidMembers}</p>
                                        <p className="text-xs text-green-600 mt-1 uppercase font-semibold">Fully Paid</p>
                                    </div>
                                    <div className="p-4 bg-yellow-50 rounded-lg border border-yellow-100">
                                        <p className="text-2xl font-bold text-yellow-700">{data.dues.partialPaidMembers}</p>
                                        <p className="text-xs text-yellow-600 mt-1 uppercase font-semibold">Partial</p>
                                    </div>
                                    <div className="p-4 bg-red-50 rounded-lg border border-red-100">
                                        <p className="text-2xl font-bold text-red-700">{data.dues.unpaidMembers}</p>
                                        <p className="text-xs text-red-600 mt-1 uppercase font-semibold">Unpaid</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                </div>
            ) : null}
        </main>
    );
}

function StatCard({ title, value, subtitle }: { title: string; value: number | string; subtitle: string }) {
    return (
        <div className="rounded-xl bg-white p-6 shadow-sm border border-slate-100">
            <p className="text-sm font-medium text-slate-500">{title}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{typeof value === 'number' ? value.toLocaleString() : value}</p>
            <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
        </div>
    );
}