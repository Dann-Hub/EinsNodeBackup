"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { Search, Download, FileSpreadsheet, Filter, User, Loader2, Calendar } from 'lucide-react';

export default function PaymentListPage() {
    const [payments, setPayments] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState({
        search: '',
        academicYear: '',
        paymentType: '',
        paymentStatus: '',
        level: '',
        department: '',
        programme: '',
        page: 1,
        limit: 50
    });

    const fetchList = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();

            Object.entries(filters).forEach(([key, value]) => {
                // STRICT CHECK:
                // 1. Value must exist
                // 2. Value must not be an empty string
                // 3. Value must not be the literal string "undefined"
                if (value !== undefined && value !== null && value !== '' && value !== 'undefined') {
                    params.append(key, value.toString());
                }
            });

            const queryString = params.toString();
            const url = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments${queryString ? `?${queryString}` : ''}`;

            console.log("Final Fetch URL:", url); // <--- Check this in your F12 console

            const res = await fetch(url, { credentials: 'include' });
            const result = await res.json();

            // Check if the structure is correct
            setPayments(result.data || []);

        } catch (err) {
            console.error("Ledger Load Error:", err);
            setPayments([]);
            toast.error("Could not sync ledger");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

    const handleExport = (exportType: string) => {
        const query = new URLSearchParams();
        Object.entries(filters).forEach(([key, value]) => {
            if (value) query.append(key, value.toString());
        });
        query.append('exportType', exportType);

        window.open(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/export?${query.toString()}`, '_blank');
        toast.success(`Generating ${exportType} Excel report...`);
    };

    return (
        <div className="p-8 space-y-6 bg-slate-50 min-h-screen">
            {/* Expanded Filter Bar */}
            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {/* Row 1 */}
                    <FilterInput label="Global Search" placeholder="Name, Receipt, ID..." onChange={(v) => setFilters({...filters, search: v, page: 1})} />
                    <FilterInput label="Academic Year" placeholder="2024/2025" onChange={(v) => setFilters({...filters, academicYear: v, page: 1})} />

                    {/* Row 2: Dynamic Selects */}
                    <FilterSelect
                        label="Payment Type"
                        options={['DUES', 'SHIRT', 'DONATION', 'SPECIAL_LEVY']}
                        onChange={(v) => setFilters({...filters, paymentType: v, page: 1})}
                    />
                    <FilterSelect
                        label="Compliance"
                        options={['FULL', 'PARTIAL']}
                        onChange={(v) => setFilters({...filters, paymentStatus: v, page: 1})}
                    />

                    {/* Row 3: Student Specifics */}
                    <FilterSelect
                        label="Level"
                        options={['100', '200', '300', '400']}
                        onChange={(v) => setFilters({...filters, level: v, page: 1})}
                    />
                    <FilterInput label="Programme" placeholder="e.g. BSc Computer Science" onChange={(v) => setFilters({...filters, programme: v, page: 1})} />
                    <FilterInput label="Department" placeholder="e.g. Mathematics" onChange={(v) => setFilters({...filters, department: v, page: 1})} />
                </div>

                <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Refining {payments?.length ?? 0} transactions
                    </p>
                    <button
                        onClick={() => setFilters({ ...filters, search: '', level: '', department: '', programme: '', paymentType: '', paymentStatus: '' })}
                        className="text-[10px] font-black text-indigo-600 uppercase tracking-widest hover:underline"
                    >
                        Reset All Filters
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                    <thead>
                    <tr className="bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                        <th className="px-8 py-5">Receipt & Session</th>
                        <th className="px-6 py-5">Member Information</th>
                        <th className="px-6 py-5">Payment Type</th>
                        <th className="px-6 py-5">Amount</th>
                        <th className="px-6 py-5">Status</th>
                        <th className="px-8 py-5 text-right">Action</th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                    {loading ? (
                        <tr>
                            <td colSpan={6} className="text-center py-24">
                                <Loader2 className="animate-spin mx-auto mb-4 text-indigo-600" size={32} />
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Synchronizing Records...</p>
                            </td>
                        </tr>
                    ) : payments?.length > 0 ? (
                        payments.map((p: any) => (
                            <tr key={p.id} className="hover:bg-indigo-50/20 transition-colors group">
                                <td className="px-8 py-5">
                                    <p className="text-sm font-black text-slate-800">{p.receiptNumber}</p>
                                    <p className="text-[10px] font-bold text-indigo-500 uppercase">{p.academicYear}</p>
                                </td>
                                <td className="px-6 py-5">
                                    <div className="flex items-center gap-3">
                                        <div className="h-9 w-9 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 group-hover:bg-white group-hover:text-indigo-600 transition-all shadow-sm">
                                            <User size={16}/>
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-slate-700">
                                                {p.member.firstName} {p.member.otherNames ?? ''} {p.member.lastName}
                                            </p>
                                            <p className="text-[10px] font-black text-slate-400 uppercase">
                                                {p.member.indexNumber || p.member.referenceNumber}
                                            </p>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-5">
                                    <p className="text-xs font-bold text-slate-600">{p.paymentType}</p>
                                    <p className="text-[9px] text-slate-400 font-medium">{format(new Date(p.paymentDate), 'MMM dd, yyyy')}</p>
                                </td>
                                <td className="px-6 py-5">
                                        <span className="font-mono text-sm font-black text-slate-900">
                                            GHS {Number(p.amount).toFixed(2)}
                                        </span>
                                </td>
                                <td className="px-6 py-5">
                                        <span className={`px-3 py-1 rounded-full text-[9px] font-black tracking-widest uppercase shadow-sm border ${
                                            p.paymentStatus === 'FULL'
                                                ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                                                : 'bg-amber-50 text-amber-600 border-amber-100'
                                        }`}>
                                            {p.paymentStatus}
                                        </span>
                                </td>
                                <td className="px-8 py-5 text-right">
                                    <button
                                        onClick={() => window.open(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/${p.member.indexNumber || p.member.referenceNumber}/receipt`, '_blank')}
                                        className="p-3 bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-indigo-600 hover:border-indigo-200 hover:shadow-lg transition-all"
                                        title="View Receipt"
                                    >
                                        <FileSpreadsheet size={18}/>
                                    </button>
                                </td>
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={6} className="text-center py-20 text-slate-400">
                                <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <Search size={24} className="text-slate-200" />
                                </div>
                                <p className="font-bold text-sm text-slate-600">No transactions found.</p>
                                <p className="text-xs">Adjust your search or filters to find records.</p>
                            </td>
                        </tr>
                    )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

// Helpers
function FilterInput({ label, ...props }: any) {
    return (
        <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">{label}</label>
            <div className="relative">
                <input
                    {...props}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                    onChange={(e) => props.onChange(e.target.value)}
                />
            </div>
        </div>
    );
}

function FilterSelect({ label, options, onChange }: any) {
    return (
        <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">{label}</label>
            <select
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold outline-none focus:ring-4 focus:ring-indigo-500/10 transition-all appearance-none cursor-pointer"
                onChange={(e) => onChange(e.target.value)}
            >
                <option value="">All {label}s</option>
                {options.map((o: any) => <option key={o} value={o}>{o}</option>)}
            </select>
        </div>
    );
}