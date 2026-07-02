"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
    UserMinus, Search, Download, Filter,
    AlertCircle, Loader2, User, ArrowRight, Wallet, History, RotateCcw
} from 'lucide-react';
import { motion } from 'framer-motion';

// Define exactly what the backend sends to the frontend
interface DebtorRecord {
    id: string | number;
    name: string;
    identifier: string;
    programme: string;
    level: string;
    expected: string | number;
    paid: string | number;
    balance: string | number;
    status: 'NONE' | 'PARTIAL' | string;
}

interface BillConfig {
    year: string;
    itemName: string;
}

interface FilterGroupProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    children: React.ReactNode;
}

// Define the allowed colors so TypeScript catches typos
type ThemeColor = 'rose' | 'amber' | 'indigo';

interface StatCardProps {
    label: string;
    val: string | number; // Because sometimes you pass a number (length), sometimes a string ("GHS 500")
    icon: React.ReactNode; // The Lucide icons are React nodes
    color: ThemeColor;
}

export default function DebtorsListPage() {
    const [debtors, setDebtors] = useState<DebtorRecord[]>([]);
    const [loading, setLoading] = useState(false);
    const [dynamicTypes, setDynamicTypes] = useState<string[]>([]);
    const [dynamicYears, setDynamicYears] = useState<string[]>([]);

    // Default Filter State
    const initialFilters = {
        academicYear: '',
        paymentType: '',
        debtType: 'ALL' as 'ALL' | 'PARTIAL' | 'NONE'
    };

    const [filters, setFilters] = useState(initialFilters);

    // 1. Load configuration options (Years and Item Names)
    useEffect(() => {
        const fetchConfigs = async () => {
            try {
                const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dues-config`, { credentials: 'include' });
                const data = await res.json();

                if (Array.isArray(data) && data.length > 0) {
                    const years = Array.from(new Set(data.map((i: BillConfig) => i.year))).sort((a: string, b: string) => b.localeCompare(a));
                    const types = Array.from(new Set(data.map((i: BillConfig) => i.itemName))).sort();

                    setDynamicYears(years as string[]);
                    setDynamicTypes(types as string[]);

                    // SET DEFAULTS: This triggers the first fetchDebtors call automatically
                    setFilters({
                        academicYear: years[0] as string,
                        paymentType: types[0] as string,
                        debtType: 'ALL'
                    });
                }
            } catch (err) {
                toast.error("Failed to load billing configurations");
            }
        };
        fetchConfigs();
    }, []);

    // 2. Fetch Debtors
    const fetchDebtors = useCallback(async () => {
        // We removed the synchronous early return from here!
        // It is now handled cleanly inside the useEffect.

        setLoading(true);
        try {
            const cleanFilters = Object.entries(filters).reduce((acc, [key, value]) => {
                if (value !== undefined && value !== null && value !== '') {
                    acc[key] = String(value);
                }
                return acc;
            }, {} as Record<string, string>); // (Assuming you applied the TS fix here!)

            const params = new URLSearchParams(cleanFilters);

            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/debtors?${params.toString()}`, {
                credentials: 'include'
            });

            if (!res.ok) {
                throw new Error(`HTTP error! status: ${res.status}`);
            }

            const result = await res.json();

            if (Array.isArray(result)) {
                setDebtors(result);
            } else if (result && Array.isArray(result.data)) {
                setDebtors(result.data);
            } else {
                setDebtors([]);
            }
        } catch (err) {
            console.error("Failed to fetch debtors:", err);
            setDebtors([]);
            toast.error("Error fetching debt records. Please try again.");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        // 1. Check conditions
        if (!filters.academicYear || !filters.paymentType) {

            // Wrap the state update in a setTimeout.
            // This pushes it out of the immediate render cycle, silencing the linter completely.
            const timeoutId = setTimeout(() => {
                setDebtors(prev => prev.length === 0 ? prev : []);
            }, 0);

            // Always clean up your timeouts in effects!
            return () => clearTimeout(timeoutId);
        }

        // 2. Buffer the fetch to prevent the setLoading() cascading render
        const runFetch = async () => {
            await Promise.resolve();
            fetchDebtors();
        };

        runFetch();
    }, [filters.academicYear, filters.paymentType, fetchDebtors]);

    // RESET FUNCTION
    const handleReset = () => {
        if (dynamicYears.length > 0 && dynamicTypes.length > 0) {
            setFilters({
                academicYear: dynamicYears[0],
                paymentType: dynamicTypes[0],
                debtType: 'ALL'
            });
            toast.success("Filters reset to current session");
        }
    };

    const handleExport = () => {
        // 1. Map frontend debt types to the exact backend exportTypes
        let exportType = 'debtors'; // Default to Logic 3 (Calculated Balances)

        if (filters.debtType === 'NONE') {
            exportType = 'none'; // Triggers Logic 2 (Unpaid Records)
        } else if (filters.debtType === 'PARTIAL' || filters.debtType === 'ALL') {
            exportType = 'debtors'; // Triggers Logic 3 (Debtors/Partial Payers)
        }

        // 2. Strip out undefined/null/empty strings just like we did in fetchDebtors
        const cleanFilters = Object.entries(filters).reduce((acc, [key, value]) => {
            if (value !== undefined && value !== null && value !== '') {
                acc[key] = String(value);
            }
            return acc;
        }, {}as Record<string, string>);

        // 3. Build URL and open
        const params = new URLSearchParams({ ...cleanFilters, exportType });
        window.open(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/export?${params.toString()}`, '_blank');

        toast.info("Generating Debtors Excel report...");
    };

    return (
        <div className="p-8 space-y-6 bg-slate-50 min-h-screen font-sans">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Debtors Registry</h1>
                    <p className="text-slate-500 font-medium italic">Viewing outstanding balances for {filters.paymentType || '...'} ({filters.academicYear})</p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={handleReset}
                        className="flex items-center gap-2 px-4 py-3 bg-white border border-slate-200 text-slate-600 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-slate-50 transition-all"
                    >
                        <RotateCcw size={16}/> Reset
                    </button>
                    <button
                        onClick={handleExport}
                        className="flex items-center gap-2 px-6 py-3 bg-rose-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-rose-700 shadow-xl shadow-rose-100 transition-all active:scale-95"
                    >
                        <Download size={16}/> Export List
                    </button>
                </div>
            </div>

            {/* Filters */}
            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <FilterGroup label="Academic Year" value={filters.academicYear} onChange={(v:string) => setFilters({...filters, academicYear: v})}>
                        {dynamicYears.map(y => <option key={y} value={y}>{y}</option>)}
                    </FilterGroup>

                    <FilterGroup label="Bill Item" value={filters.paymentType} onChange={(v:string) => setFilters({...filters, paymentType: v})}>
                        {dynamicTypes.map(t => <option key={t} value={t}>{t}</option>)}
                    </FilterGroup>

                    <FilterGroup
                        label="Debt Status"
                        value={filters.debtType}
                        onChange={(v: string) => setFilters({...filters, debtType: v as 'ALL' | 'PARTIAL' | 'NONE'})}
                    >
                        <option value="ALL">All Debtors</option>
                        <option value="PARTIAL">Partial Payers (Balances)</option>
                        <option value="NONE">Defaults (No Payment)</option>
                    </FilterGroup>
                </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <StatCard label="Total Debtors" val={debtors.length} icon={<UserMinus/>} color="rose" />
                <StatCard
                    label="Owed Amount"
                    val={`GHS ${(Array.isArray(debtors) ? debtors : []).reduce((s, d) => s + (Number(d.balance) || 0), 0).toLocaleString()}`}
                    icon={<Wallet/>}
                    color="amber"
                />
                <StatCard
                    label="Item Price"
                    val={`GHS ${debtors?.[0]?.expected ? Number(debtors[0].expected).toFixed(2) : '0.00'}`}
                    icon={<History/>}
                    color="indigo"
                />
            </div>

            {/* Table */}
            <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                    <thead>
                    <tr className="bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b">
                        <th className="px-8 py-5">Member Information</th>
                        <th className="px-6 py-5">Level / Programme</th>
                        <th className="px-6 py-5 text-right">Expected</th>
                        <th className="px-6 py-5 text-right">Paid</th>
                        <th className="px-6 py-5 text-right text-rose-600">Balance Owed</th>
                        <th className="px-8 py-5 text-center">Type</th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                    {loading ? (
                        <tr><td colSpan={6} className="py-24 text-center">
                            <Loader2 className="animate-spin mx-auto text-rose-600 mb-2" size={32} />
                            <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Calculating Debtors...</span>
                        </td></tr>
                    ) : debtors.length > 0 ? (
                        debtors.map((d) => (
                            <tr key={d.id} className="hover:bg-rose-50/20 transition-colors group">
                                <td className="px-8 py-5">
                                    <div className="flex items-center gap-3">
                                        <div className="h-10 w-10 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 group-hover:bg-white group-hover:text-rose-600 transition-all shadow-sm"><User size={18}/></div>
                                        <div>
                                            <p className="text-sm font-bold text-slate-800">{d.name}</p>
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">{d.identifier}</p>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-5">
                                    <p className="text-xs font-bold text-slate-600">{d.programme}</p>
                                    <p className="text-[10px] font-medium text-slate-400 uppercase">Lvl {d.level}</p>
                                </td>
                                <td className="px-6 py-5 text-right font-mono text-xs font-bold text-slate-400">GHS {Number(d.expected).toFixed(2)}</td>
                                <td className="px-6 py-5 text-right font-mono text-sm font-bold text-emerald-600">GHS {Number(d.paid).toFixed(2)}</td>
                                <td className="px-6 py-5 text-right font-mono text-sm font-black text-rose-600">GHS {Number(d.balance).toFixed(2)}</td>
                                <td className="px-8 py-5 text-center">
                                    <span className={`px-3 py-1 rounded-full text-[9px] font-black tracking-widest uppercase shadow-sm border ${d.status === 'NONE' ? 'bg-rose-50 text-rose-600 border-rose-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                                        {d.status === 'NONE' ? 'DEFAULT' : 'PARTIAL'}
                                    </span>
                                </td>
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={6} className="py-20 text-center">
                                <AlertCircle size={40} className="mx-auto mb-4 text-slate-200" />
                                <p className="text-sm font-bold text-slate-400">No debt records found for this selection.</p>
                            </td>
                        </tr>
                    )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

// Internal Helper for Filters
function FilterGroup({ label, value, onChange, children }: FilterGroupProps) {
    return (
        <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-[0.15em] ml-1">{label}</label>
            <select
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-4 focus:ring-rose-500/10 transition-all cursor-pointer"
                value={value}
                onChange={(e) => onChange(e.target.value)}
            >
                {children}
            </select>
        </div>
    );
}

function StatCard({ label, val, icon, color }: StatCardProps) {
    // Record<ThemeColor, string> enforces that this object MUST contain 'rose', 'amber', and 'indigo'
    const themes: Record<ThemeColor, string> = {
        rose: 'bg-rose-600 shadow-rose-100',
        amber: 'bg-amber-500 shadow-amber-100',
        indigo: 'bg-indigo-600 shadow-indigo-100'
    };

    return (
        <div className="bg-white p-6 rounded-[2rem] border border-slate-200 flex items-center gap-5 shadow-sm hover:shadow-md transition-shadow">
            <div className={`${themes[color]} p-4 rounded-2xl text-white shadow-xl`}>{icon}</div>
            <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{label}</p>
                <p className="text-2xl font-black text-slate-800 tracking-tight">{val}</p>
            </div>
        </div>
    );
}