'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Wallet } from 'lucide-react';
import type { Member, DuesConfig, Payment } from '@/types';
import { logger } from '@/utils/logger';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;

const DashboardHome = () => {
    const router = useRouter();
    const [member, setMember] = useState<Member | null>(null);
    const [duesConfigs, setDuesConfigs] = useState<DuesConfig[]>([]);
    const [myPayments, setMyPayments] = useState<Payment[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const load = async () => {
            try {
                const [billsRes, memberRes] = await Promise.all([
                    fetch(`${API_BASE}/dues-config?isActive=true`, { credentials: 'include' }),
                    fetch(`${API_BASE}/members/me/profile`, { credentials: 'include' }),
                ]);

                if (billsRes.ok) {
                    setDuesConfigs(await billsRes.json() as DuesConfig[]);
                }
                if (memberRes.ok) {
                    const m = await memberRes.json() as Member;
                    setMember(m);
                    const identifier = m.indexNumber || m.referenceNumber;
                    if (identifier) {
                        const histRes = await fetch(`${API_BASE}/payments/history/${identifier}`, { credentials: 'include' });
                        if (histRes.ok) {
                            const hist = await histRes.json() as Payment[];
                            setMyPayments(Array.isArray(hist) ? hist : []);
                        }
                    }
                }
            } catch (err) {
                logger.error('Failed to load member dashboard data:', err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    const getBalance = (config: DuesConfig) => {
        const paid = myPayments
            .filter((p) =>
                p.paymentType.toUpperCase() === config.itemName.toUpperCase() &&
                String(p.academicYear) === String(config.year))
            .reduce((sum, p) => sum + Number(p.amount), 0);
        return Math.max(Number(config.amount) - paid, 0);
    };

    const totalDebt = useMemo(
        () => duesConfigs.reduce((acc, curr) => acc + getBalance(curr), 0),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [duesConfigs, myPayments],
    );
    const totalPaid = myPayments.reduce((a, b) => a + Number(b.amount), 0);

    const recentActivity = useMemo(
        () => [...myPayments]
            .sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime())
            .slice(0, 4),
        [myPayments],
    );

    if (loading) {
        return (
            <div className="text-center py-20 text-ink-muted font-semibold flex flex-col items-center gap-3">
                <div className="w-6 h-6 border-2 border-t-amber-accent border-transparent rounded-full animate-spin" />
                <span>Loading your dashboard...</span>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-500 text-ink">
            {/* STAT STRIP */}
            <div className="grid grid-cols-1 gap-px bg-line border border-line rounded-md overflow-hidden sm:grid-cols-3">
                <StatCard
                    title="Outstanding"
                    amount={`GHS ${totalDebt.toFixed(2)}`}
                    dotClassName="bg-danger"
                    sub={totalDebt > 0 ? 'Action required' : 'Nothing owed'}
                    subClassName={totalDebt > 0 ? 'text-danger' : 'text-ink-muted'}
                />
                <StatCard
                    title="Total Paid"
                    amount={`GHS ${totalPaid.toFixed(2)}`}
                    dotClassName="bg-success"
                    sub="Current year"
                    subClassName="text-ink-muted"
                />
                <StatCard
                    title="Status"
                    amount={member?.membershipStatus || 'Active'}
                    dotClassName="bg-success"
                    sub={member?.programme ?? undefined}
                    subClassName="text-ink-muted"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* PAYABLE ITEMS */}
                <div className="lg:col-span-2">
                    <div className="bg-card rounded-md border border-line overflow-hidden">
                        <div className="p-6 border-b border-line-soft flex justify-between items-center">
                            <h3 className="font-display font-bold text-[17px] text-ink">Payable Items</h3>
                            <button
                                onClick={() => router.push('/dashboard/payments')}
                                className="text-sm font-bold text-badge-amber-text hover:underline"
                            >
                                View All
                            </button>
                        </div>
                        {duesConfigs.length > 0 ? (
                            <div className="divide-y divide-line-soft">
                                {duesConfigs.map((item) => {
                                    const balance = getBalance(item);
                                    return (
                                        <div key={item.id} className="p-6 flex items-center justify-between hover:bg-panel-alt/60 transition-colors">
                                            <div className="flex items-center gap-4">
                                                <div className="w-11 h-11 bg-panel-alt border border-line rounded-md flex items-center justify-center text-ink-muted">
                                                    <Wallet size={20} />
                                                </div>
                                                <div>
                                                    <p className="font-semibold text-ink text-sm">{item.itemName} ({item.year})</p>
                                                    <p className="text-xs text-ink-muted mt-0.5">Expected: GHS {Number(item.amount).toFixed(2)}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-6">
                                                <div className="text-right">
                                                    <p className="text-[10px] uppercase text-ink-faint font-bold tracking-wider">Balance</p>
                                                    <p className={`font-display font-bold ${balance > 0 ? 'text-danger' : 'text-badge-green-text'}`}>
                                                        GHS {balance.toFixed(2)}
                                                    </p>
                                                </div>
                                                <button
                                                    disabled={balance === 0}
                                                    onClick={() => router.push('/dashboard/payments')}
                                                    className={`px-5 py-2 rounded-md font-bold text-sm transition-all ${
                                                        balance === 0
                                                            ? 'bg-panel-alt text-ink-faint cursor-default'
                                                            : 'bg-navy-950 text-ink-inverse hover:bg-navy-900'
                                                    }`}
                                                >
                                                    {balance === 0 ? 'Paid' : 'Pay'}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className="p-6 text-sm text-ink-faint">No active bills for the current session.</p>
                        )}
                    </div>
                </div>

                {/* ACTIVITY */}
                <div className="bg-card rounded-md border border-line p-6 h-fit">
                    <h3 className="font-display font-bold text-[17px] text-ink mb-6">Activity</h3>
                    {recentActivity.length > 0 ? (
                        <div className="space-y-6">
                            {recentActivity.map((p, i) => (
                                <div key={p.id} className="flex gap-4">
                                    <div className="relative">
                                        <div className="w-2 h-2 mt-2 bg-amber-accent rounded-full z-10 relative" />
                                        {i !== recentActivity.length - 1 && (
                                            <div className="absolute top-4 left-[3px] w-[2px] h-full bg-line-soft" />
                                        )}
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-ink">
                                            {p.paymentType} payment · GHS {Number(p.amount).toFixed(2)}
                                        </p>
                                        <p className="text-[11px] text-ink-muted leading-tight">
                                            {p.paymentStatus} · {p.academicYear}
                                        </p>
                                        <p className="text-[10px] text-ink-faint mt-1">
                                            {new Date(p.paymentDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-ink-faint">No recent activity on your account.</p>
                    )}
                </div>
            </div>
        </div>
    );
};

interface StatCardProps {
    title: string;
    amount: string;
    dotClassName: string;
    sub?: string;
    subClassName?: string;
}

const StatCard = ({ title, amount, dotClassName, sub, subClassName }: StatCardProps) => (
    <div className="bg-card px-6 py-5">
        <div className="flex justify-between items-start">
            <p className="text-[11.5px] font-bold text-ink-faint uppercase tracking-wider">{title}</p>
            <span className={`w-[9px] h-[9px] rounded-full ${dotClassName}`} />
        </div>
        <h3 className="font-display text-3xl font-bold text-ink mt-2">{amount}</h3>
        {sub && <p className={`text-[12.5px] mt-1 ${subClassName || 'text-ink-muted'}`}>{sub}</p>}
    </div>
);

export default DashboardHome;
