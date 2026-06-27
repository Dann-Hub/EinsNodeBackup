"use client";

import React, { useState, useEffect, useCallback } from 'react';
import {
    Download, Upload, Plus, Search, FileSpreadsheet,
    ChevronLeft, ChevronRight, FileDown, TrendingUp, Users, DollarSign, Calendar, CheckCircle2, AlertCircle, UserMinus
} from 'lucide-react';
import { format } from 'date-fns';
import AddPaymentModal from "@/app/dashboard/views/admin-tabs/payment-view/AddPaymentModal";
import { toast } from 'react-hot-toast';


export default function PaymentTab() {
    const [payments, setPayments] = useState([]);
    const [summary, setSummary] = useState({ totalPayments: 0, totalRevenue: 0, duesRevenue: 0, donationRevenue: 0, thisMonth: 0 });
    const [loading, setLoading] = useState(true);
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isBulkOpen, setIsBulkOpen] = useState(false);

    // Filter State
    const [filters, setFilters] = useState({
        search: '',
        status: '',
        type: '',
        page: 1
    });

    const fetchPayments = useCallback(async () => {
        setLoading(true);
        try {
            const query = new URLSearchParams({ ...filters, page: String(filters.page) });
            const [pRes, sRes] = await Promise.all([
                fetch(`${process.env.NEXT_PUBLIC_API_URL}/payments?${query}`, { credentials: 'include' }),
                fetch(`${process.env.NEXT_PUBLIC_API_URL}/payments/summary`, { credentials: 'include' })
            ]);
            const pData = await pRes.json();
            const sData = await sRes.json();
            setPayments(pData.data);
            setSummary(sData);
        } catch (err) {
            toast.error("Failed to load records");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => { fetchPayments(); }, [fetchPayments]);

    const handleExport = (type: string) => {
        window.open(`${process.env.NEXT_PUBLIC_API_URL}/payments/export?type=${type}`, '_blank');
        toast.success(`Downloading ${type} report...`);
    };

    const handleReceipt = (id: string) => {
        window.open(`${process.env.NEXT_PUBLIC_API_URL}/payments/${id}/receipt`, '_blank');
    };

    return (
        <div className="p-8 space-y-8 bg-slate-50 min-h-screen">
            {/* 1. Header & Quick Actions */}
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-black text-slate-800 tracking-tight">Financial Ledger</h1>
                    <p className="text-slate-500">Track revenue, manage dues, and verify receipts.</p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={() => setIsBulkOpen(true)}
                        className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl font-bold text-sm hover:bg-slate-50 transition"
                    >
                        <Upload size={18} /> Bulk Upload
                    </button>
                    <button
                        onClick={() => setIsAddOpen(true)}
                        className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700 shadow-lg shadow-blue-200 transition"
                    >
                        <Plus size={18} /> Record Payment
                    </button>
                </div>
            </div>

            {/* 2. Summary Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <StatCard title="Total Revenue" val={`GHS ${summary.totalRevenue.toLocaleString()}`} icon={<DollarSign/>} color="blue" />
                <StatCard title="Dues Collected" val={`GHS ${summary.duesRevenue.toLocaleString()}`} icon={<Users/>} color="emerald" />
                <StatCard title="Donations" val={`GHS ${summary.donationRevenue.toLocaleString()}`} icon={<TrendingUp/>} color="purple" />
                <StatCard title="Month Earnings" val={`GHS ${summary.thisMonth.toLocaleString()}`} icon={<Calendar/>} color="amber" />
            </div>

            {/* 3. Filters & Reports */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
                <div className="flex flex-wrap gap-4 items-end">
                    <div className="flex-1 min-w-[300px]">
                        <label className="text-[10px] font-bold text-slate-400 uppercase mb-2 block">Search Records</label>
                        <div className="relative">
                            <Search className="absolute left-3 top-2.5 text-slate-400" size={18} />
                            <input
                                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                                placeholder="Name, Index Number, Receipt #..."
                                onChange={(e) => setFilters({...filters, search: e.target.value, page: 1})}
                            />
                        </div>
                    </div>

                    <div className="flex gap-2">
                        <ReportButton icon={<FileDown/>} label="All" onClick={() => handleExport('all')} />
                        <ReportButton icon={<CheckCircle2/>} label="Full" onClick={() => handleExport('full')} />
                        <ReportButton icon={<AlertCircle/>} label="Partial" onClick={() => handleExport('partial')} />
                        <ReportButton icon={<UserMinus/>} label="Debtors" onClick={() => handleExport('debtors')} />
                    </div>
                </div>

                {/* 4. Table */}
                <div className="overflow-hidden border rounded-xl">
                    <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b">
                        <tr className="text-[10px] font-bold text-slate-400 uppercase">
                            <th className="px-4 py-3">Receipt / Date</th>
                            <th className="px-4 py-3">Member</th>
                            <th className="px-4 py-3">Type</th>
                            <th className="px-4 py-3">Amount</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                        {loading ? (
                            <tr><td colSpan={6} className="text-center py-10 text-slate-400">Synchronizing ledger...</td></tr>
                        ) : payments.map((p: any) => (
                            <tr key={p.id} className="hover:bg-slate-50/50 transition">
                                <td className="px-4 py-4">
                                    <p className="text-sm font-bold text-slate-800">{p.receiptNumber}</p>
                                    <p className="text-[10px] text-slate-400">{format(new Date(p.paymentDate), 'MMM dd, yyyy')}</p>
                                </td>
                                <td className="px-4 py-4">
                                    <p className="text-sm font-semibold text-slate-700">{p.member.firstName} {p.member.lastName}</p>
                                    <p className="text-[10px] text-slate-400">{p.member.indexNumber || p.member.referenceNumber}</p>
                                </td>
                                <td className="px-4 py-4 text-xs font-medium text-slate-600">{p.paymentType}</td>
                                <td className="px-4 py-4 text-sm font-black text-slate-800">GHS {p.amount.toFixed(2)}</td>
                                <td className="px-4 py-4">
                    <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase ${p.paymentStatus === 'FULL' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {p.paymentStatus}
                    </span>
                                </td>
                                <td className="px-4 py-4 text-right">
                                    <button onClick={() => handleReceipt(p.member.indexNumber || p.member.referenceNumber)} className="p-2 text-slate-400 hover:text-blue-600 transition">
                                        <FileSpreadsheet size={18} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {isAddOpen && <AddPaymentModal onClose={() => setIsAddOpen(false)} onRefresh={fetchPayments} />}
        </div>
    );
}

// Small UI Helpers
function StatCard({ title, val, icon, color }: any) {
    const colors: any = { blue: 'bg-blue-600', emerald: 'bg-emerald-600', purple: 'bg-purple-600', amber: 'bg-amber-600' };
    return (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-5 transition hover:shadow-md">
            <div className={`${colors[color]} p-3 rounded-xl text-white shadow-lg`}>{icon}</div>
            <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">{title}</p>
                <p className="text-2xl font-black text-slate-800">{val}</p>
            </div>
        </div>
    );
}

function ReportButton({ icon, label, onClick }: any) {
    return (
        <button onClick={onClick} className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 transition">
            {icon} {label}
        </button>
    );
}