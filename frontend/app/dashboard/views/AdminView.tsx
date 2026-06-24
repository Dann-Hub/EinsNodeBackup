'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useDashboardSocket } from '../../hooks/useDashboardSocket';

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

    // 1. Memoize the fetch function so it can be safely used in hooks
    const fetchDashboardData = useCallback(async () => {
        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dashboard/statistics`, {
                credentials: 'include',
            });

            if (!response.ok) {
                setError('Could not load association data. Please try again.');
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
    }, []);

    // 2. Initial Data Load (Cleaned up!)
    useEffect(() => {
        const loadData = async () => {
            if (user?.email) {
                await fetchDashboardData();
            }
        };

        loadData();
    }, [user?.email, fetchDashboardData]);

    // 3. THE REAL-TIME SOCKET CONNECTION
    useDashboardSocket('admin_dashboard_updated', fetchDashboardData);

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
                            <div className="rounded-xl bg-blue-600 p-6 text-white shadow-sm transition-all duration-500">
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
                                    <div className="p-4 bg-green-50 rounded-lg border border-green-100 transition-colors">
                                        <p className="text-2xl font-bold text-green-700">{data.dues.fullPaidMembers}</p>
                                        <p className="text-xs text-green-600 mt-1 uppercase font-semibold">Fully Paid</p>
                                    </div>
                                    <div className="p-4 bg-yellow-50 rounded-lg border border-yellow-100 transition-colors">
                                        <p className="text-2xl font-bold text-yellow-700">{data.dues.partialPaidMembers}</p>
                                        <p className="text-xs text-yellow-600 mt-1 uppercase font-semibold">Partial</p>
                                    </div>
                                    <div className="p-4 bg-red-50 rounded-lg border border-red-100 transition-colors">
                                        <p className="text-2xl font-bold text-red-700">{data.dues.unpaidMembers}</p>
                                        <p className="text-xs text-red-600 mt-1 uppercase font-semibold">Unpaid</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* NEW: Recent Transactions Table */}
                    <div>
                        <h2 className="text-lg font-semibold text-slate-800 mb-4">Recent Transactions</h2>
                        <div className="overflow-hidden rounded-xl bg-white shadow-sm border border-slate-100">
                            {data.recentTransactions.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-slate-200">
                                        <thead className="bg-slate-50">
                                        <tr>
                                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Member</th>
                                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Academic Details</th>
                                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Type</th>
                                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Date</th>
                                            <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">Amount</th>
                                        </tr>
                                        </thead>
                                        <tbody className="bg-white divide-y divide-slate-200">
                                        {data.recentTransactions.map((tx) => (
                                            <tr key={tx.id} className="hover:bg-slate-50 transition-colors">
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="text-sm font-medium text-slate-900">{tx.member.firstName} {tx.member.lastName}</div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="text-sm text-slate-900">{tx.member.department}</div>
                                                    <div className="text-xs text-slate-500">Level {tx.member.level}</div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                                            {tx.paymentType.replace('_', ' ')}
                                                        </span>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                                                    {new Date(tx.paymentDate).toLocaleDateString()}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-900 text-right">
                                                    GH₵ {tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                </td>
                                            </tr>
                                        ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-slate-500">
                                    No recent transactions found.
                                </div>
                            )}
                        </div>
                    </div>

                </div>
            ) : null}
        </main>
    );
}

function StatCard({ title, value, subtitle }: { title: string; value: number | string; subtitle: string }) {
    return (
        <div className="rounded-xl bg-white p-6 shadow-sm border border-slate-100 transition-all duration-300 hover:shadow-md">
            <p className="text-sm font-medium text-slate-500">{title}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{typeof value === 'number' ? value.toLocaleString() : value}</p>
            <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
        </div>
    );
}