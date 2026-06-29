"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { Search, Download, FileSpreadsheet, Filter, User } from 'lucide-react';

export default function PaymentLedgerPage() {
    const [payments, setPayments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState({
        search: '',
        academicYear: '',
        paymentType: '',
        paymentStatus: '',
        paymentMethod: '',
        level: '',
        programme: '',
        startDate: '',
        endDate: '',
        page: 1
    });

    const fetchLedger = useCallback(async () => {
        setLoading(true);
        try {
            const query = new URLSearchParams(filters as any);
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments?${query}`, { credentials: 'include' });
            const data = await res.json();
            setPayments(data.data);
        } catch (err) {
            toast.error("Failed to load ledger");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => { fetchLedger(); }, [fetchLedger]);

    const handleExport = (exportType: string) => {
        const query = new URLSearchParams({ ...filters, exportType } as any);
        window.open(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/export?${query}`, '_blank');
        toast.success(`Exporting ${exportType} report...`);
    };

    return (
        <div className="p-8 space-y-6 bg-slate-50 min-h-screen">
            {/* Advanced Filter Bar */}
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                    <FilterInput label="Search" placeholder="Name/ID..." onChange={(v) => setFilters({...filters, search: v})} />
                    <FilterSelect label="Status" options={['FULL', 'PARTIAL']} onChange={(v) => setFilters({...filters, paymentStatus: v})} />
                    <FilterSelect label="Level" options={['100', '200', '300', '400']} onChange={(v) => setFilters({...filters, level: v})} />
                    <FilterInput label="Programme" placeholder="BSc..." onChange={(v) => setFilters({...filters, programme: v})} />
                    <FilterInput label="Start Date" type="date" onChange={(v) => setFilters({...filters, startDate: v})} />
                    <FilterInput label="End Date" type="date" onChange={(v) => setFilters({...filters, endDate: v})} />
                </div>

                <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                    <p className="text-xs font-bold text-slate-400">Total Records Found: {payments.length}</p>
                    <div className="flex gap-2">
                        <button onClick={() => handleExport('all')} className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-indigo-100 transition">
                            <Download size={14}/> Export Current Results
                        </button>
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                    <thead>
                    <tr className="bg-slate-50 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        <th className="px-6 py-4">Receipt/Year</th>
                        <th className="px-6 py-4">Member</th>
                        <th className="px-6 py-4">Category</th>
                        <th className="px-6 py-4">Amount</th>
                        <th className="px-6 py-4">Compliance</th>
                        <th className="px-6 py-4 text-right">Action</th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                    {payments.map((p: any) => (
                        <tr key={p.id} className="hover:bg-slate-50 transition-colors group">
                            <td className="px-6 py-4">
                                <p className="text-sm font-black text-slate-800">{p.receiptNumber}</p>
                                <p className="text-[10px] font-bold text-indigo-500">{p.academicYear}</p>
                            </td>
                            <td className="px-6 py-4">
                                <div className="flex items-center gap-3">
                                    <div className="h-8 w-8 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 group-hover:text-indigo-600 transition-colors"><User size={14}/></div>
                                    <div>
                                        <p className="text-sm font-bold text-slate-700">{p.member.firstName} {p.member.lastName}</p>
                                        <p className="text-[10px] text-slate-400 uppercase">{p.member.indexNumber || p.member.referenceNumber}</p>
                                    </div>
                                </div>
                            </td>
                            <td className="px-6 py-4 text-xs font-bold text-slate-500">{p.paymentType}</td>
                            <td className="px-6 py-4 font-mono text-sm font-black">GHS {Number(p.amount).toFixed(2)}</td>
                            <td className="px-6 py-4">
                                <span className={`px-2 py-1 rounded-md text-[9px] font-black ${p.paymentStatus === 'FULL' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>{p.paymentStatus}</span>
                            </td>
                            <td className="px-6 py-4 text-right">
                                <button onClick={() => window.open(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/${p.member.indexNumber || p.member.referenceNumber}/receipt`, '_blank')} className="p-2 text-slate-300 hover:text-indigo-600 transition-colors">
                                    <FileSpreadsheet size={18}/>
                                </button>
                            </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function FilterInput({ label, ...props }: any) {
    return (
        <div className="space-y-1">
            <label className="text-[9px] font-black uppercase text-slate-400 ml-1">{label}</label>
            <input {...props} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none" onChange={(e) => props.onChange(e.target.value)} />
        </div>
    );
}

function FilterSelect({ label, options, onChange }: any) {
    return (
        <div className="space-y-1">
            <label className="text-[9px] font-black uppercase text-slate-400 ml-1">{label}</label>
            <select className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-none" onChange={(e) => onChange(e.target.value)}>
                <option value="">All</option>
                {options.map((o: any) => <option key={o} value={o}>{o}</option>)}
            </select>
        </div>
    );
}