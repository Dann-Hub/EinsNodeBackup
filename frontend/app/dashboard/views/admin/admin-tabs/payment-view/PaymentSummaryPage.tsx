"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';

interface PaymentSummary {
    academicYearLabel?: string;
    totalRevenue?: number;
    academicYearRevenue?: number;
    totalDuesCollected?: number;
    donationRevenue?: number;
    totalPayments?: number;
    duesBreakdown?: Record<string, number>;
}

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

    const duesEntries = summary?.duesBreakdown ? Object.entries(summary.duesBreakdown) : [];
    const maxDuesAmount = Math.max(1, ...duesEntries.map(([, amount]) => Number(amount)));

    return (
        <div className="space-y-7">
            <header className="flex flex-col md:flex-row md:justify-between md:items-start gap-4">
                <div>
                    <h1 className="font-display text-[30px] font-bold text-ink tracking-tight">Revenue Insights</h1>
                    <p className="text-ink-muted text-sm mt-1">Aggregate data for session {summary?.academicYearLabel}</p>
                </div>

                <div className="flex gap-2.5 items-center">
                    <input
                        type="date"
                        className="border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink-muted bg-card outline-none focus:border-navy-900"
                        onChange={(e) => setDateRange({...dateRange, start: e.target.value})}
                    />
                    <input
                        type="date"
                        className="border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink-muted bg-card outline-none focus:border-navy-900"
                        onChange={(e) => setDateRange({...dateRange, end: e.target.value})}
                    />
                    <button
                        onClick={fetchSummary}
                        disabled={loading}
                        className="bg-navy-950 text-ink-inverse rounded-md px-4.5 py-2.5 text-[13px] font-bold hover:bg-navy-900 transition-colors disabled:opacity-50"
                    >
                        {loading ? 'Loading…' : 'Apply'}
                    </button>
                </div>
            </header>

            <div className="grid grid-cols-1 gap-px bg-line border border-line rounded-md overflow-hidden sm:grid-cols-2 lg:grid-cols-4">
                <StatCard title="Total Revenue" val={Number(summary?.totalRevenue ?? 0)} />
                <StatCard title="Active Session" val={Number(summary?.academicYearRevenue ?? 0)} />
                <StatCard title="Dues Collected" val={Number(summary?.totalDuesCollected ?? 0)} />
                <StatCard title="Donations" val={Number(summary?.donationRevenue ?? 0)} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-card border border-line rounded-md p-6">
                    <p className="text-[11.5px] font-bold text-ink-faint uppercase tracking-wider mb-5">Dues Breakdown</p>
                    <div className="flex flex-col gap-4">
                        {duesEntries.length > 0 ? duesEntries.map(([name, amount]) => (
                            <div key={name} className="flex items-center gap-4">
                                <div className="text-sm text-ink w-24 shrink-0 truncate">{name}</div>
                                <div className="flex-1 h-5 bg-panel-alt rounded overflow-hidden">
                                    <div className="h-full bg-navy-950 rounded" style={{ width: `${(Number(amount) / maxDuesAmount) * 100}%` }} />
                                </div>
                                <div className="font-display font-bold text-[15px] text-ink w-24 text-right shrink-0">
                                    GH&#8373;{Number(amount).toFixed(2)}
                                </div>
                            </div>
                        )) : (
                            <p className="text-sm text-ink-muted">No dues recorded for this range.</p>
                        )}
                    </div>
                </div>

                <div className="bg-navy-950 rounded-md p-6">
                    <p className="text-[11.5px] font-bold text-ink-inverse-faint uppercase tracking-wider">Total Transactions</p>
                    <p className="font-display mt-2 text-4xl font-bold text-amber-accent">
                        {String(summary?.totalPayments ?? 0).padStart(2, '0')}
                    </p>
                    <p className="mt-2.5 text-xs text-ink-inverse-faint leading-relaxed flex items-start gap-1.5">
                        <ShieldCheck size={14} className="shrink-0 mt-0.5" />
                        Cryptographically signed &amp; QR-verified.
                    </p>
                </div>
            </div>
        </div>
    );
}

function StatCard({ title, val }: { title: string; val: number }) {
    return (
        <div className="bg-card p-5">
            <p className="text-[11.5px] font-bold text-ink-faint uppercase tracking-wider">{title}</p>
            <p className="font-display mt-1.5 text-[28px] font-bold text-ink">GH&#8373;{val.toLocaleString()}</p>
        </div>
    );
}
