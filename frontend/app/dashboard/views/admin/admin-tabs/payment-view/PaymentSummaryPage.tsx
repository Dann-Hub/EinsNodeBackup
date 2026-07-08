"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
    DollarSign, TrendingUp, Users,
    Filter
} from 'lucide-react';
import { motion } from 'framer-motion';

interface PaymentSummary {
    academicYearLabel?: string;
    totalRevenue?: number;
    academicYearRevenue?: number;
    totalDuesCollected?: number;
    donationRevenue?: number;
    totalPayments?: number;
    duesBreakdown?: Record<string, number>;
}

type StatCardColor = 'indigo' | 'emerald' | 'purple' | 'amber';

export default function PaymentSummaryPage() {
    const [summary, setSummary] = useState<PaymentSummary | null>(null);
    const [dateRange, setDateRange] = useState({ start: '', end: '' });
    const [loading, setLoading] = useState(true);

    const fetchSummary = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (dateRange.start) params.append('startDate', dateRange.start);
            if (dateRange.end) params.append('endDate', dateRange.end);

            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/summary?${params}`, {
                credentials: 'include'
            });
            const data = await res.json() as PaymentSummary;
            setSummary(data);
        } catch {
            toast.error("Failed to calculate financial summary");
        } finally {
            setLoading(false);
        }
    }, [dateRange]);

    useEffect(() => {
        // Buffer the fetch to prevent the setLoading() cascading render
        const runFetch = async () => {
            await Promise.resolve();
            fetchSummary();
        };
        runFetch();
    }, [fetchSummary]);

    return (
        <div className="p-8 space-y-8 bg-[#F8FAFC] min-h-screen">
            <header className="flex justify-between items-end">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Revenue Insights</h1>
                    <p className="text-slate-500 font-medium">Aggregate data for session {summary?.academicYearLabel}</p>
                </div>

                <div className="flex gap-4 items-end bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                    <div className="space-y-1">
                        <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Range Start</label>
                        <input
                            type="date"
                            className="block w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold"
                            onChange={(e) => setDateRange({...dateRange, start: e.target.value})}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Range End</label>
                        <input
                            type="date"
                            className="block w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold"
                            onChange={(e) => setDateRange({...dateRange, end: e.target.value})}
                        />
                    </div>
                    <button
                        onClick={fetchSummary}
                        disabled={loading}
                        className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-xs font-black uppercase tracking-widest hover:bg-indigo-700 transition-all disabled:opacity-50"
                    >
                        {loading ? 'Loading...' : 'Apply Filter'}
                    </button>
                </div>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard title="Total Revenue" val={`GHS ${Number(summary?.totalRevenue ?? 0).toLocaleString()}`} icon={<DollarSign/>} color="indigo" />
                <StatCard title="Active Session" val={`GHS ${Number(summary?.academicYearRevenue ?? 0).toLocaleString()}`} icon={<TrendingUp/>} color="emerald" />
                <StatCard title="Dues Collected" val={`GHS ${Number(summary?.totalDuesCollected ?? 0).toLocaleString()}`} icon={<Users/>} color="purple" />
                <StatCard title="Donations" val={`GHS ${Number(summary?.donationRevenue ?? 0).toLocaleString()}`} icon={<DollarSign/>} color="amber" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 bg-white rounded-[2rem] border border-slate-200 p-8 shadow-sm">
                    <h3 className="text-lg font-black text-slate-800 mb-6 flex items-center gap-2">
                        <Filter size={18} className="text-indigo-600"/>
                        Dues Breakdown
                    </h3>
                    <div className="space-y-4">
                        {summary?.duesBreakdown && Object.entries(summary.duesBreakdown).map(([name, amount]) => (
                            <div key={name} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                <span className="font-bold text-slate-600">{name}</span>
                                <span className="font-mono font-black text-indigo-600">GHS {Number(amount).toFixed(2)}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="bg-indigo-900 rounded-[2rem] p-8 text-white shadow-xl shadow-indigo-100 relative overflow-hidden">
                    <div className="relative z-10">
                        <h3 className="text-xl font-black mb-2">Audit Readiness</h3>
                        <p className="text-indigo-200 text-sm mb-6">All payments are cryptographically signed and verified via QR.</p>
                        <div className="space-y-4">
                            <div className="bg-white/10 backdrop-blur-md p-4 rounded-xl border border-white/10">
                                <p className="text-[10px] font-black uppercase opacity-60">Total Transactions</p>
                                <p className="text-2xl font-black">{summary?.totalPayments ?? 0}</p>
                            </div>
                        </div>
                    </div>
                    <DollarSign className="absolute -bottom-10 -right-10 text-white/5 w-40 h-40" />
                </div>
            </div>
        </div>
    );
}

interface StatCardProps {
    title: string;
    val: string;
    icon: React.ReactNode;
    color: StatCardColor;
}

function StatCard({ title, val, icon, color }: StatCardProps) {
    const colors: Record<StatCardColor, string> = { indigo: 'bg-indigo-600', emerald: 'bg-emerald-600', purple: 'bg-purple-600', amber: 'bg-amber-600' };
    return (
        <motion.div whileHover={{ y: -5 }} className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm flex items-center gap-5">
            <div className={`${colors[color]} p-4 rounded-2xl text-white shadow-lg`}>{icon}</div>
            <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{title}</p>
                <p className="text-2xl font-black text-slate-800">{val}</p>
            </div>
        </motion.div>
    );
}