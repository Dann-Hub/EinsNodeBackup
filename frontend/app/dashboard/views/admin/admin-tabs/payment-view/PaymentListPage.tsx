"use client";

import React, {useState, useEffect, useCallback, ComponentProps} from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { Search, Download, FileSpreadsheet, User, Loader2 } from 'lucide-react';
import { logger } from '@/utils/logger';

interface PaymentsData{
    id: string;
    paymentStatus:string;
    paymentType:string;
    academicYear:string;
    itemName:string;
    receiptNumber:string;
    year: number;
    amount: string;
    paymentDate: string;
    member: {
        firstName: string;
        lastName: string;
        otherNames: string;
        indexNumber: string;
        referenceNumber: string;
    };
}
interface FilterSelectProps {
    label: string;
    value: string; // Or 'number' if your values are IDs
    options: string[]; // This tells TS "this is an array of strings"
    onChange: (value: string) => void; // This matches your inline onChange handler!
}

interface FilterInputProps extends Omit<ComponentProps<'input'>, 'onChange'> {
    label: string;
    // 2. Define our custom onChange that expects a string
    onChange: (value: string) => void;
}

export default function PaymentListPage() {
    const [payments, setPayments] = useState<PaymentsData[]>([]);
    const [loading, setLoading] = useState(true);
    const [dynamicPaymentTypes, setDynamicPaymentTypes] = useState<string[]>([]);
    const [dynamicAcademicYear, setDynamicAcademicYear] = useState<string[]>([]);
    const [meta, setMeta] = useState({ total: 0, page: 1, limit: 50, totalPages: 1 });
    const [filters, setFilters] = useState({
        search: '',
        academicYear: '',
        paymentType: '',
        paymentStatus: '',
        level: '',
        department: '',
        programme: '',
        startDate: '',
        endDate: '',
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

            // console.log("Final Fetch URL:", url); // <--- Check this in your F12 console

            const res = await fetch(url, { credentials: 'include' });
            const result = await res.json();

            // Check if the structure is correct
            setPayments(result.data || []);
            setMeta(result.meta || { total: 0, page: 1, limit: filters.limit, totalPages: 1 });

        } catch (err) {
            logger.error("Payment List Load Error:", err);
            setPayments([]);
            setMeta({ total: 0, page: 1, limit: filters.limit, totalPages: 1 });
            toast.error("Could not sync Payment List");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchList();
    }, [fetchList]);

    const handleExport = () => {
        const params = new URLSearchParams();

        // 1. Map all active filters to the query string
        Object.entries(filters).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== '' && value !== 'undefined') {
                params.append(key, value.toString());
            }
        });

        // 2. Specify the export type (using 'all' to get everything matching filters)
        params.append('exportType', 'all');

        const url = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/export?${params.toString()}`;

        // 3. Trigger download
        window.open(url, '_blank');
        toast.success("Preparing your Excel report...");
    };

    useEffect(() => {
        const fetchConfigs = async () => {
            try {
                const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dues-config`, {
                    credentials: 'include'
                });
                const data = await res.json();
                const types = Array.from(new Set(data.map((item: PaymentsData) => item.itemName))) as string[];
                const year = Array.from(new Set(data.map((item:PaymentsData)=>item.year))) as string[];
                // Optional: Manually add "DONATION" if it's a common type not in dues-config
                if (!types.includes("DONATION")) types.push("DONATION");

                setDynamicPaymentTypes(types.sort());
                setDynamicAcademicYear(year.sort((a, b) => b.localeCompare(a)));
            } catch (err) {
                logger.error("Payment types load error:", err);
                toast.error("Failed to load payment types. Please refresh the page.");
            }
        };

        fetchConfigs();
    }, []);
    return (
        <div className="p-0 space-y-6 bg-slate-50 min-h-screen">
            {/* --- NEW DOWNLOAD BUTTON --- */}
            <div className="place-items-end pr-4 mb-1">
                <button
                    onClick={handleExport}
                    className="flex items-center self gap-2 px-6 py-2.5 bg-emerald-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-700 shadow-lg shadow-emerald-100 transition-all active:scale-95"
                >
                    <Download size={14} />
                    Export Filtered List
                </button>
            </div>
            {/* Expanded Filter Bar */}
            <div className="bg-white p-4 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6 mt-0">
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
                    {/* Row 1 */}
                    <FilterInput label="Global Search" value={filters.search} placeholder="Name, Receipt, ID..." onChange={(v:string) => setFilters({...filters, search: v, page: 1})} />
                    <FilterSelect
                        label="Academic Year"
                        value={filters.academicYear}
                        options={dynamicAcademicYear}
                        onChange={(v:string) => setFilters({...filters, academicYear: v, page: 1})} />

                    {/* Row 2: Dynamic Selects */}
                    <FilterSelect
                        label="Payment Type"
                        value={filters.paymentType}
                        options={dynamicPaymentTypes}
                        onChange={(v:string) => setFilters({...filters, paymentType: v, page: 1})}
                    />
                    <FilterSelect
                        label="Payment Status"
                        value={filters.paymentStatus}
                        options={['FULL', 'PARTIAL']}
                        onChange={(v:string) => setFilters({...filters, paymentStatus: v, page: 1})}
                    />

                    {/* Row 3: Student Specifics */}
                    <FilterSelect
                        label="Level"
                        value={filters.level}
                        options={['100', '200', '300', '400']}
                        onChange={(v: string) => setFilters({...filters, level: v, page: 1})}
                    />
                    <FilterInput label="Programme" value={filters.programme} placeholder="e.g. BSc Computer Engineering" onChange={(v:string) => setFilters({...filters, programme: v, page: 1})} />
                    <FilterInput label="Department" value={filters.department} placeholder="e.g. Computer and Electrical" onChange={(v:string) => setFilters({...filters, department: v, page: 1})} />
                    <FilterInput label="Start Date" type="date" value={filters.startDate} placeholder="" onChange={(v:string) => setFilters({...filters, startDate: v, page: 1})} />
                    <FilterInput label="End Date" type="date" value={filters.endDate} placeholder="" onChange={(v:string) => setFilters({...filters, endDate: v, page: 1})} />
                </div>

                <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                    <div className="flex items-center gap-4">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            Refining {payments?.length ?? 0} of {meta.total} total transactions
                        </p>
                        <button
                            onClick={() => setFilters({
                                ...filters,
                                search: '',
                                academicYear: '',
                                paymentType: '',
                                paymentStatus: '',
                                level: '',
                                department: '',
                                programme: '',
                                startDate: '',
                                endDate: '',
                                page: 1,
                                limit: 50
                            })}
                            className="text-[10px] font-black text-rose-500 uppercase tracking-widest hover:underline"
                        >
                            Reset All Filters
                        </button>
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-4xl border border-slate-200 shadow-sm overflow-hidden">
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
                        payments.map((p: PaymentsData) => (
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

                {/* Pagination */}
                <div className="flex justify-between items-center px-8 py-5 border-t border-slate-100">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        {meta.total > 0
                            ? `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total} transactions`
                            : 'Showing 0 of 0 transactions'}
                    </p>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
                            disabled={filters.page <= 1}
                            className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-600 hover:border-indigo-200 hover:text-indigo-600 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-slate-200 disabled:hover:text-slate-600"
                        >
                            Prev
                        </button>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            Page {meta.page} of {meta.totalPages}
                        </p>
                        <button
                            onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
                            disabled={filters.page >= meta.totalPages}
                            className="px-4 py-2 bg-indigo-600 border border-indigo-600 rounded-xl text-[10px] font-black uppercase tracking-widest text-white hover:bg-indigo-700 transition-all disabled:bg-white disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:bg-white"
                        >
                            Next
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Helpers
function FilterInput({ label, value, type = "text", ...props }: FilterInputProps) {
    return (
        <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">
                {label}
            </label>
            <div className="relative">
                <input
                    {...props} // Other standard props (placeholder, maxLength) safely spread here
                    type={type}
                    value={value}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                    // 3. Now TypeScript perfectly understands what you are doing here!
                    onChange={(e) => props.onChange(e.target.value)}
                />
            </div>
        </div>
    );
}

function FilterSelect({ label, value, options, onChange }: FilterSelectProps) {
    return (
        <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">{label}</label>
            <select
                value={value}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold outline-none focus:ring-4 focus:ring-indigo-500/10 transition-all appearance-none cursor-pointer"
                onChange={(e) => onChange(e.target.value)}
            >
                <option value="">All {label}s</option>
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
        </div>
    );
}