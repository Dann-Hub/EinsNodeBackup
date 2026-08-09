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

// Reusable helper to build URLSearchParams from any filter object
const buildQueryParams = (filterObj: Record<string, unknown>) => {
    const params = new URLSearchParams();
    Object.entries(filterObj).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '' && value !== 'undefined') {
            params.append(key, String(value));
        }
    });
    return params;
};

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
        // 1. Map all active filters to the query string using the helper
        const params = buildQueryParams(filters);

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
        <div className="space-y-5">
            <div className="flex justify-end">
                <button
                    onClick={handleExport}
                    className="flex items-center gap-2 px-5 py-2.5 bg-success text-white rounded-md text-[13px] font-bold hover:opacity-90 transition-all active:scale-95"
                >
                    <Download size={14} />
                    Export Filtered List
                </button>
            </div>
            {/* Expanded Filter Bar */}
            <div className="bg-card border border-line rounded-md p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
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

                <div className="flex justify-between items-center pt-4 border-t border-line-soft">
                    <div className="flex items-center gap-4">
                        <p className="text-[13px] text-ink-muted">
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
                            className="text-[13px] font-semibold text-danger hover:underline"
                        >
                            Reset all filters
                        </button>
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="bg-card rounded-md border border-line overflow-hidden">
                <table className="w-full text-left">
                    <thead>
                    <tr className="bg-panel-alt text-[11px] font-bold text-ink-faint uppercase tracking-wider">
                        <th className="px-6 py-3.5">Receipt &amp; Session</th>
                        <th className="px-6 py-3.5">Member Information</th>
                        <th className="px-6 py-3.5">Payment Type</th>
                        <th className="px-6 py-3.5">Amount</th>
                        <th className="px-6 py-3.5">Status</th>
                        <th className="px-6 py-3.5 text-right">Action</th>
                    </tr>
                    </thead>
                    <tbody>
                    {loading ? (
                        <tr>
                            <td colSpan={6} className="text-center py-24">
                                <Loader2 className="animate-spin mx-auto mb-4 text-ink-faint" size={28} />
                                <p className="text-[13px] font-semibold text-ink-muted">Synchronizing records…</p>
                            </td>
                        </tr>
                    ) : payments?.length > 0 ? (
                        payments.map((p: PaymentsData) => (
                            <tr key={p.id} className="border-t border-line-soft hover:bg-panel-alt/60 transition-colors group">
                                <td className="px-6 py-4">
                                    <p className="font-display text-sm font-semibold text-ink">{p.receiptNumber}</p>
                                    <p className="text-xs text-ink-faint mt-0.5">{p.academicYear}</p>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className="h-9 w-9 bg-panel-alt rounded-md flex items-center justify-center text-ink-faint shrink-0">
                                            <User size={16}/>
                                        </div>
                                        <div>
                                            <p className="text-sm font-semibold text-ink">
                                                {p.member.firstName} {p.member.otherNames ?? ''} {p.member.lastName}
                                            </p>
                                            <p className="text-xs text-ink-faint mt-0.5">
                                                {p.member.indexNumber || p.member.referenceNumber}
                                            </p>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <p className="text-[13px] text-ink">{p.paymentType}</p>
                                    <p className="text-xs text-ink-faint mt-0.5">{format(new Date(p.paymentDate), 'MMM dd, yyyy')}</p>
                                </td>
                                <td className="px-6 py-4">
                                        <span className="font-display text-sm font-bold text-ink">
                                            GHS {Number(p.amount).toFixed(2)}
                                        </span>
                                </td>
                                <td className="px-6 py-4">
                                        <span className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase ${
                                            p.paymentStatus === 'FULL'
                                                ? 'bg-badge-green-bg text-badge-green-text'
                                                : 'bg-badge-amber-bg text-badge-amber-text'
                                        }`}>
                                            {p.paymentStatus}
                                        </span>
                                </td>
                                <td className="px-6 py-4 text-right">
                                    <button
                                        onClick={() => window.open(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/${p.member.indexNumber || p.member.referenceNumber}/receipt`, '_blank')}
                                        className="p-2.5 border border-line rounded-md text-ink-faint hover:text-ink hover:border-navy-900 transition-all"
                                        title="View Receipt"
                                    >
                                        <FileSpreadsheet size={18}/>
                                    </button>
                                </td>
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={6} className="text-center py-20 text-ink-muted">
                                <div className="bg-panel-alt w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <Search size={24} className="text-ink-faint" />
                                </div>
                                <p className="font-bold text-sm text-ink">No transactions found.</p>
                                <p className="text-xs">Adjust your search or filters to find records.</p>
                            </td>
                        </tr>
                    )}
                    </tbody>
                </table>

                {/* Pagination */}
                <div className="flex justify-between items-center px-6 py-4 border-t border-line-soft">
                    <p className="text-[13px] text-ink-muted">
                        {meta.total > 0
                            ? `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total} transactions`
                            : 'Showing 0 of 0 transactions'}
                    </p>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
                            disabled={filters.page <= 1}
                            className="px-4 py-2 bg-card border border-line rounded-md text-[13px] font-semibold text-ink-muted hover:border-navy-900 hover:text-ink transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-line disabled:hover:text-ink-muted"
                        >
                            Prev
                        </button>
                        <p className="text-[13px] text-ink-muted">
                            Page {meta.page} of {meta.totalPages}
                        </p>
                        <button
                            onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
                            disabled={filters.page >= meta.totalPages}
                            className="px-4 py-2 bg-navy-950 border border-navy-950 rounded-md text-[13px] font-semibold text-ink-inverse hover:bg-navy-900 transition-all disabled:bg-card disabled:border-line disabled:text-ink-faint disabled:cursor-not-allowed"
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
            <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-0.5">
                {label}
            </label>
            <div className="relative">
                <input
                    {...props} // Other standard props (placeholder, maxLength) safely spread here
                    type={type}
                    value={value}
                    className="w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all"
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
            <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-0.5">{label}</label>
            <select
                value={value}
                className="w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all appearance-none cursor-pointer"
                onChange={(e) => onChange(e.target.value)}
            >
                <option value="">All {label}s</option>
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
        </div>
    );
}