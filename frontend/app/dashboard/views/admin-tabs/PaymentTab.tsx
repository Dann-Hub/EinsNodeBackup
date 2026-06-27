"use client";

import React, {useState, useEffect, useCallback} from 'react';
import {toast} from 'sonner';
import {
    Plus, Search, FileSpreadsheet, Upload,
    TrendingUp, Users, DollarSign, Calendar,
    CheckCircle2, AlertCircle, UserMinus, Filter, ArrowRight
} from 'lucide-react';
import {format} from 'date-fns';
import {motion, AnimatePresence} from 'framer-motion';
import AddPaymentModal from "@/app/dashboard/views/admin-tabs/payment-view/AddPaymentModal";

export interface Member {
    id: string;
    firstName: string;
    lastName: string;
    indexNumber: string | null;
    referenceNumber: string | null;
    programme: string;
    level: string;
    department?: string;
}

export interface Payment {
    id: string;
    receiptNumber: string;
    paymentDate: string;
    amount: number;
    paymentType: string;
    paymentStatus: 'FULL' | 'PARTIAL';
    paymentMethod: string;
    transactionReference?: string;
    member: Member;
}

export interface PaymentSummary {
    totalPayments: number;
    totalRevenue: number;
    duesRevenue: number;
    donationRevenue: number;
    thisMonth: number;
}

export interface DuesConfig {
    id: string;
    itemName: string;
    amount: number;
    year: string;
    isActive: boolean;
}

export default function PaymentTab() {
    const [payments, setPayments] = useState<Payment[]>([]);
    const [summary, setSummary] = useState<PaymentSummary>({
        totalPayments: 0, totalRevenue: 0, duesRevenue: 0, donationRevenue: 0, thisMonth: 0
    });
    const [loading, setLoading] = useState<boolean>(true);
    const [isAddOpen, setIsAddOpen] = useState<boolean>(false);

    const [filters, setFilters] = useState({
        search: '',
        status: '',
        type: '',
        page: 1
    });

    const fetchPayments = useCallback(async () => {
        setLoading(true);
        try {
            const query = new URLSearchParams({...filters, page: String(filters.page)});
            const [pRes, sRes] = await Promise.all([
                fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments?${query}`, {credentials: 'include'}),
                fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/summary`, {credentials: 'include'})
            ]);
            const pData = await pRes.json();
            const sData: PaymentSummary = await sRes.json();

            setPayments(pData.data);
            setSummary(sData);
        } catch (err) {
            toast.error("Financial sync failed");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        fetchPayments();
    }, [fetchPayments]);

    return (
        <div className="p-8 space-y-8 bg-[#F8FAFC] min-h-screen font-sans">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Financial Ledger</h1>
                    <p className="text-slate-500 font-medium">Verified revenue and billing configurations</p>
                </div>
                <button onClick={() => setIsAddOpen(true)}
                        className="flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-2xl font-bold text-sm hover:bg-indigo-700 shadow-xl shadow-indigo-200 transition-all active:scale-95">
                    <Plus size={20}/> Record New Payment
                </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard title="Total Revenue" val={`GHS ${summary.totalRevenue.toLocaleString()}`}
                          icon={<DollarSign/>} color="indigo"/>
                <StatCard title="Dues & Levies" val={`GHS ${summary.duesRevenue.toLocaleString()}`} icon={<Users/>}
                          color="emerald"/>
                <StatCard title="Donations" val={`GHS ${summary.donationRevenue.toLocaleString()}`}
                          icon={<TrendingUp/>} color="purple"/>
                <StatCard title="Current Month" val={`GHS ${summary.thisMonth.toLocaleString()}`} icon={<Calendar/>}
                          color="amber"/>
            </div>

            <div className="bg-white rounded-[2.5rem] border border-slate-200/60 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                        <tr className="bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-[0.15em]">
                            <th className="px-8 py-5">Verification / Date</th>
                            <th className="px-6 py-5">Payer Details</th>
                            <th className="px-6 py-5">Bill Category</th>
                            <th className="px-6 py-5">Amount Paid</th>
                            <th className="px-6 py-5">Compliance</th>
                            <th className="px-8 py-5 text-right">Receipt</th>
                        </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                        {loading ? (
                            <tr>
                                <td colSpan={6} className="text-center py-20 text-slate-400">Syncing...</td>
                            </tr>
                        ) : payments.map((p) => (
                            <tr key={p.id} className="hover:bg-indigo-50/30 transition-colors group">
                                <td className="px-8 py-5">
                                    <p className="text-sm font-black text-slate-800">{p.receiptNumber}</p>
                                    <p className="text-[10px] font-bold text-slate-400">{format(new Date(p.paymentDate), 'MMM dd, yyyy')}</p>
                                </td>
                                <td className="px-6 py-5">
                                    <p className="text-sm font-bold text-slate-700">{p.member.firstName} {p.member.lastName}</p>
                                    <p className="text-[10px] font-black text-indigo-500 uppercase">{p.member.indexNumber || p.member.referenceNumber}</p>
                                </td>
                                <td className="px-6 py-5 font-bold text-slate-600 text-xs">{p.paymentType}</td>
                                <td className="px-6 py-5">
                                        <span
                                            className="font-mono text-sm font-black text-slate-900">GHS {Number(p.amount).toFixed(2)}</span>
                                </td>
                                <td className="px-6 py-5">
                                        <span
                                            className={`px-3 py-1 rounded-full text-[9px] font-black tracking-widest ${p.paymentStatus === 'FULL' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-700'}`}>
                                            {p.paymentStatus}
                                        </span>
                                </td>
                                <td className="px-8 py-5 text-right">
                                    <button
                                        onClick={() => {
                                            const identifier = p.member.indexNumber || p.member.referenceNumber;
                                            if (!identifier) {
                                                toast.error("Member identifier not found for this record");
                                                return;
                                            }

                                            // Build the receipt URL
                                            const url = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/${identifier}/receipt`;

                                            // Open in new tab
                                            window.open(url, );

                                            // Provide UI feedback
                                            toast.info("Generating PDF receipt...");
                                        }}
                                        className="p-3 bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-indigo-600 hover:border-indigo-200 hover:shadow-lg transition-all"
                                        title="Download Receipt"
                                    >
                                        <FileSpreadsheet size={18} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <AnimatePresence>
                {isAddOpen && <AddPaymentModal onClose={() => setIsAddOpen(false)} onRefresh={fetchPayments}/>}
            </AnimatePresence>
        </div>
    );
}

// Helper Components with Types
interface StatCardProps {
    title: string;
    val: string;
    icon: React.ReactNode;
    color: 'indigo' | 'emerald' | 'purple' | 'amber';
}

function StatCard({title, val, icon, color}: StatCardProps) {
    const theme = {
        indigo: 'bg-indigo-600 shadow-indigo-100',
        emerald: 'bg-emerald-600 shadow-emerald-100',
        purple: 'bg-purple-600 shadow-purple-100',
        amber: 'bg-amber-600 shadow-amber-100'
    };
    return (
        <div
            className="bg-white p-6 rounded-[2rem] border border-slate-200/60 flex items-center gap-5 transition-all hover:shadow-xl shadow-slate-200/50">
            <div className={`${theme[color]} p-4 rounded-2xl text-white shadow-2xl`}>{icon}</div>
            <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">{title}</p>
                <p className="text-2xl font-black text-slate-800 tracking-tight">{val}</p>
            </div>
        </div>
    );
}

function FilterButton({icon, label}: any) {
    return (
        <button
            className="flex items-center gap-2 px-5 py-3 bg-white border border-slate-200 rounded-2xl text-xs font-black text-slate-600 hover:bg-slate-50 transition-all uppercase tracking-widest">
            {icon} {label}
        </button>
    );
}

function SkeletonRow() {
    return (
        <tr className="animate-pulse">
            <td colSpan={6} className="px-8 py-6">
                <div className="h-4 bg-slate-100 rounded-full w-full"></div>
            </td>
        </tr>
    );
}