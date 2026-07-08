'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Wallet, CircleAlert, CheckCircle2 } from 'lucide-react';
import type { Member, DuesConfig, Payment, AuditLogEntry } from '@/types';

interface DashboardHomeProps {
    member?: Member | null;
    duesConfigs?: DuesConfig[];
    myPayments?: Payment[];
    auditLogs?: AuditLogEntry[];
}

const DashboardHome = ({ member, duesConfigs = [], myPayments = [], auditLogs = [] }: DashboardHomeProps) => {
    const router = useRouter();

    const getBalance = (itemName: string) => {
        const config = duesConfigs.find((c) => c.itemName === itemName);
        const payment = myPayments.find((p) => p.paymentType === itemName);
        const paid = payment ? payment.amount : 0;
        return (config?.amount ?? 0) - paid;
    };

    const totalDebt = duesConfigs.reduce((acc, curr) => acc + getBalance(curr.itemName), 0);

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <StatCard title="Outstanding" amount={`GHS ${totalDebt.toFixed(2)}`} icon={<CircleAlert className="text-red-500" />} sub="Action required" />
                <StatCard title="Total Paid" amount={`GHS ${myPayments.reduce((a, b) => a + b.amount, 0).toFixed(2)}`} icon={<CheckCircle2 className="text-green-500" />} sub="Current year" />
                <StatCard title="Status" amount="ACTIVE" icon={<div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"/>} sub={member?.programme ?? undefined} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                            <h3 className="font-bold text-lg text-[#0f172a]">Payable Items</h3>
                            <button onClick={() => router.push('/dashboard/payments')} className="text-sm font-bold text-[#eab308] hover:underline">View All</button>
                        </div>
                        <div className="divide-y divide-slate-100">
                            {duesConfigs.map((item) => {
                                const balance = getBalance(item.itemName);
                                return (
                                    <div key={item.id} className="p-6 flex items-center justify-between hover:bg-slate-50 transition-colors">
                                        <div className="flex items-center gap-4">
                                            <div className="w-12 h-12 bg-slate-100 rounded-lg flex items-center justify-center text-[#0f172a]"><Wallet size={24} /></div>
                                            <div>
                                                <p className="font-bold text-slate-800">{item.itemName}</p>
                                                <p className="text-sm text-slate-500 text-xs">Expected: GHS {item.amount}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-8">
                                            <div className="text-right">
                                                <p className="text-[10px] uppercase text-slate-400 font-bold">Balance</p>
                                                <p className={`font-mono font-bold ${balance > 0 ? 'text-red-500' : 'text-green-600'}`}>GHS {balance.toFixed(2)}</p>
                                            </div>
                                            <button disabled={balance === 0} className={`px-5 py-2 rounded-lg font-bold text-sm transition-all ${balance === 0 ? 'bg-slate-100 text-slate-400' : 'bg-[#eab308] text-[#0f172a] hover:bg-[#d4a007]'}`}>
                                                {balance === 0 ? 'Paid' : 'Pay'}
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 h-fit">
                    <h3 className="font-bold text-lg text-[#0f172a] mb-6">Activity</h3>
                    <div className="space-y-6">
                        {auditLogs.map((log, i) => (
                            <div key={i} className="flex gap-4">
                                <div className="relative">
                                    <div className="w-2 h-2 mt-2 bg-[#eab308] rounded-full z-10 relative"></div>
                                    {i !== auditLogs.length - 1 && <div className="absolute top-4 left-[3px] w-[2px] h-full bg-slate-100"></div>}
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-slate-800">{log.action}</p>
                                    <p className="text-[11px] text-slate-500 leading-tight">{log.description}</p>
                                    <p className="text-[9px] text-slate-400 mt-1 font-mono">{log.createdAt}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

interface StatCardProps {
    title: string;
    amount: string;
    icon: React.ReactNode;
    sub?: string;
}

const StatCard = ({ title, amount, icon, sub }: StatCardProps) => (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 relative group">
        <div className="absolute top-0 right-0 p-4 opacity-10">{icon}</div>
        <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mb-1">{title}</p>
        <h3 className="text-2xl font-black text-[#0f172a] mb-1">{amount}</h3>
        <p className="text-xs text-slate-400 italic">{sub}</p>
    </div>
);

export default DashboardHome;