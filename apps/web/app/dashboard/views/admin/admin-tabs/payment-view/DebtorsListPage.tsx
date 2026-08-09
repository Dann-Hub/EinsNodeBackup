"use client";

import React, { useState, useEffect, useCallback, ComponentProps, useMemo } from 'react';
import { toast } from 'sonner';
import { Download, FileText, User, Loader2, AlertCircle, Calendar } from 'lucide-react';
import { logger } from '@/utils/logger';
import { useProgrammes } from '@/utils/programmes';

interface DebtorData {
    id: string;
    academicYear: string;
    itemName: string;
    totalAmount: string;
    amountPaid: string;
    balance: string;
    status: string;
    member: {
        id: string;
        firstName: string;
        lastName: string;
        otherNames: string;
        indexNumber: string;
        referenceNumber: string;
        level: string;
        programme: string;
        department: string;
    };
}

interface FilterSelectProps {
    label: string;
    value: string;
    options: string[];
    onChange: (value: string) => void;
}

interface FilterInputProps extends Omit<ComponentProps<'input'>, 'onChange'> {
    label: string;
    onChange: (value: string) => void;
}

interface ProgrammeLike {
    department?: string;
    programme?: string;
    title?: string;
    label?: string;
    name?: string;
}

const getProgrammeName = (p: unknown): string => {
    if (typeof p === 'string') return p;
    if (p && typeof p === 'object') {
        const item = p as ProgrammeLike;
        return item.programme || item.title || item.label || item.name || '';
    }
    return '';
};

export default function DebtorsListPage() {
    // Programmes/departments are association-configured (Settings → Programmes).
    const { programmes: PROGRAMMES, departments: DEPARTMENTS, departmentForProgramme } = useProgrammes();
    const [debtors, setDebtors] = useState<DebtorData[]>([]);
    const [loading, setLoading] = useState(true); // Initial load state
    const [loadError, setLoadError] = useState<string | null>(null);

    // Master state to hold all configurations so we can derive tabs dynamically
    const [allConfigs, setAllConfigs] = useState<{ itemName: string; year: string }[]>([]);
    const [dynamicAcademicYear, setDynamicAcademicYear] = useState<string[]>([]);
    const [meta, setMeta] = useState({ total: 0, page: 1, limit: 50, totalPages: 1 });

    const [filters, setFilters] = useState({
        search: '',
        academicYear: '', // Defaults to empty string for "Select Academic Year"
        paymentType: '',
        level: '',
        department: '',
        programme: '',
        page: 1,
        limit: 50
    });

    // Derive available payment tabs based ONLY on the currently selected academic year
    const dynamicPaymentTypes = useMemo(() => {
        if (!filters.academicYear) return [];
        const typesForYear = allConfigs
            .filter(c => c.year === filters.academicYear)
            .map(c => c.itemName);
        return Array.from(new Set(typesForYear)).sort();
    }, [filters.academicYear, allConfigs]);

    const availableProgrammes = useMemo(() => {
        const allNames = PROGRAMMES.map(getProgrammeName).filter(Boolean);
        if (!filters.department) {
            return allNames;
        }
        return PROGRAMMES
            .filter(p => (p as ProgrammeLike).department === filters.department)
            .map(getProgrammeName)
            .filter(Boolean);
    }, [filters.department, PROGRAMMES]);

    // 1. Fetch configs (payment types and academic years) first
    useEffect(() => {
        const fetchConfigs = async () => {
            try {
                const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dues-config`, {
                    credentials: 'include'
                });

                const rawJson = await res.json();
                const data = Array.isArray(rawJson) ? rawJson : (rawJson?.data || []);

                if (!data || data.length === 0) {
                    setLoading(false);
                    return;
                }

                // Save all configurations to master state
                setAllConfigs(data);

                // Extract and sort unique academic years
                // 1. Explicitly type 'years' as string[]
                const years: string[] = Array.from(
                    new Set(data.map((item: { year: string }) => item.year))
                );

                // 2. Explicitly type 'a' and 'b' as strings in the sort function
                const sortedYears = years.sort((a: string, b: string) => b.localeCompare(a));

                setDynamicAcademicYear(sortedYears);

                // We stop loading here and wait for the user to select an Academic Year
                setLoading(false);
            } catch (err) {
                logger.error("Dues configs load error:", err);
                toast.error("Failed to load bill configurations.");
                setLoading(false);
            }
        };

        void fetchConfigs();
    }, []);

    // 2. Fetch Debtors list when filters or tabs change
    const fetchList = useCallback(async () => {
        // Prevent fetching if the user hasn't selected the required primary filters
        if (!filters.paymentType || !filters.academicYear) {
            return;
        }

        setLoading(true);
        try {
            const params = new URLSearchParams();

            Object.entries(filters).forEach(([key, value]) => {
                if (value !== undefined && value !== null && value !== '' && value !== 'undefined') {
                    params.append(key, value.toString());
                }
            });

            const queryString = params.toString();
            const url = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/debtors${queryString ? `?${queryString}` : ''}`;

            const res = await fetch(url, { credentials: 'include' });

            // Without this check a 403/500 error body falls through the
            // Array.isArray guard below and renders as "all members settled".
            if (!res.ok) {
                throw new Error(`Request failed with status ${res.status}`);
            }

            const result = await res.json();

            const fetchedDebtors = Array.isArray(result?.data) ? result.data : (Array.isArray(result) ? result : []);

            setDebtors(fetchedDebtors);
            setMeta(result.meta || { total: 0, page: 1, limit: filters.limit, totalPages: 1 });
            setLoadError(null);

        } catch (err) {
            logger.error("Debtors List Load Error:", err);
            setDebtors([]);
            setMeta({ total: 0, page: 1, limit: filters.limit, totalPages: 1 });
            setLoadError("Could not load the debtors list. Please retry.");
            toast.error("Could not sync Debtors List");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    // Debounced: filters.search updates on every keystroke, and an unguarded
    // effect fires one request per character with no ordering guarantee.
    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchList();
        }, 300);
        return () => clearTimeout(timer);
    }, [fetchList]);

    const handleExport = () => {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== '' && value !== 'undefined') {
                params.append(key, value.toString());
            }
        });
        // There is no /payments/debtors/export route — the debtors sheet comes
        // from the shared export endpoint's 'debtors' slice.
        params.set('exportType', 'debtors');

        const url = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/export?${params.toString()}`;
        window.open(url, '_blank');
        toast.success("Preparing your Debtors Excel report...");
    };

    // Handler for when the user selects a new Academic Year
    const handleAcademicYearChange = (year: string) => {
        // Find the bills associated with this newly selected year
        const typesForYear = Array.from(
            new Set(allConfigs.filter(c => c.year === year).map(c => c.itemName))
        ).sort();

        // Update the filters, auto-selecting the first bill tab available for that year
        setFilters(prev => ({
            ...prev,
            academicYear: year,
            paymentType: typesForYear[0] || '',
            page: 1
        }));
    };

    return (
        <div className="space-y-6">

            {/* Header & Primary Academic Year Filter */}
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 bg-card border border-line rounded-xl p-5 shadow-sm">
                <div>
                    <h1 className="font-display text-xl font-bold text-ink">Debtors Management</h1>
                    <p className="text-[13px] text-ink-muted mt-1">Track outstanding balances across configured bill items.</p>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 w-full lg:w-auto">
                    <div className="flex items-center gap-3 w-full sm:w-auto bg-panel-alt p-1.5 rounded-lg border border-line-soft">
                        <label className="text-[12px] font-bold uppercase tracking-wider text-ink-faint pl-2 whitespace-nowrap flex items-center gap-1.5">
                            <Calendar size={14} /> Academic Year:
                        </label>
                        <select
                            value={filters.academicYear}
                            onChange={(e) => handleAcademicYearChange(e.target.value)}
                            className="w-full sm:w-48 bg-card border border-line rounded-md px-3 py-2 text-[13px] font-semibold text-ink outline-none focus:border-navy-900 transition-all cursor-pointer shadow-sm"
                        >
                            <option value="" disabled>-- Select Academic Year --</option>
                            {dynamicAcademicYear.map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </div>

                    <button
                        onClick={handleExport}
                        disabled={!filters.academicYear || debtors.length === 0}
                        className="flex items-center justify-center gap-2 px-5 py-2.5 w-full sm:w-auto bg-success text-white rounded-md text-[13px] font-bold hover:opacity-90 transition-all active:scale-95 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                    >
                        <Download size={14} />
                        Export
                    </button>
                </div>
            </div>

            {/* Payment Type Tabs (Only shows if an Academic Year is selected) */}
            {filters.academicYear && dynamicPaymentTypes.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-line-soft animate-in fade-in slide-in-from-top-2 duration-300">
                    {dynamicPaymentTypes.map((type) => {
                        const isActive = filters.paymentType === type;
                        return (
                            <button
                                key={type}
                                onClick={() => setFilters({ ...filters, paymentType: type, page: 1 })}
                                className={`px-4 py-2 rounded-md text-[13px] font-bold whitespace-nowrap transition-all ${
                                    isActive
                                        ? 'bg-navy-950 text-ink-inverse shadow-sm scale-100'
                                        : 'bg-card border border-line text-ink-muted hover:text-ink hover:border-navy-900 hover:bg-panel'
                                }`}
                            >
                                {type}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Expanded Filter Bar */}
            <div className={`bg-card border border-line rounded-md p-6 space-y-4 transition-opacity duration-300 ${!filters.academicYear ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <FilterInput
                        label="Global Search"
                        value={filters.search}
                        placeholder="Name, Index, Ref..."
                        onChange={(v: string) => setFilters({...filters, search: v, page: 1})}
                    />
                    <FilterSelect
                        label="Level"
                        value={filters.level}
                        options={['100', '200', '300', '400', '500']}
                        onChange={(v: string) => setFilters({...filters, level: v, page: 1})}
                    />
                    <FilterSelect
                        label="Department"
                        value={filters.department}
                        options={DEPARTMENTS}
                        onChange={(v: string) => {
                            const newDept = v;
                            const isProgrammeValid = !filters.programme || PROGRAMMES.some(p => {
                                const pName = getProgrammeName(p);
                                const pDept = (p as ProgrammeLike).department;
                                return pName === filters.programme && (!newDept || pDept === newDept);
                            });
                            setFilters({
                                ...filters,
                                department: newDept,
                                programme: isProgrammeValid ? filters.programme : '',
                                page: 1
                            });
                        }}
                    />
                    <FilterSelect
                        label="Programme"
                        value={filters.programme}
                        options={availableProgrammes}
                        onChange={(v: string) => {
                            const inferredDept = v ? departmentForProgramme(v) || filters.department : filters.department;
                            setFilters({
                                ...filters,
                                programme: v,
                                department: inferredDept,
                                page: 1
                            });
                        }}
                    />
                </div>

                <div className="flex justify-between items-center pt-4 border-t border-line-soft">
                    <div className="flex items-center gap-4">
                        <p className="text-[13px] text-ink-muted">
                            Showing {debtors?.length ?? 0} of {meta.total} outstanding debtors {filters.paymentType && <span>for <span className="font-semibold text-ink">{filters.paymentType}</span></span>}
                        </p>
                        <button
                            onClick={() => setFilters({
                                ...filters,
                                search: '',
                                level: '',
                                department: '',
                                programme: '',
                                page: 1
                            })}
                            className="text-[13px] font-semibold text-danger hover:underline"
                        >
                            Reset filters
                        </button>
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="bg-card rounded-md border border-line overflow-hidden">
                <table className="w-full text-left">
                    <thead>
                    <tr className="bg-panel-alt text-[11px] font-bold text-ink-faint uppercase tracking-wider">
                        <th className="px-6 py-3.5">Member Information</th>
                        <th className="px-6 py-3.5">Session &amp; Item</th>
                        <th className="px-6 py-3.5">Total Expected</th>
                        <th className="px-6 py-3.5">Amount Paid</th>
                        <th className="px-6 py-3.5">Balance Due</th>
                        <th className="px-6 py-3.5 text-right">Action</th>
                    </tr>
                    </thead>
                    <tbody>
                    {!filters.academicYear ? (
                        <tr>
                            <td colSpan={6} className="text-center py-24 text-ink-muted">
                                <div className="bg-panel-alt w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border border-line-soft">
                                    <Calendar size={24} className="text-ink-faint" />
                                </div>
                                <p className="font-bold text-sm text-ink">Select an Academic Year</p>
                                <p className="text-xs max-w-sm mx-auto mt-1">Please select an academic year from the top dropdown to view available bills and track debtors.</p>
                            </td>
                        </tr>
                    ) : loading ? (
                        <tr>
                            <td colSpan={6} className="text-center py-24">
                                <Loader2 className="animate-spin mx-auto mb-4 text-ink-faint" size={28} />
                                <p className="text-[13px] font-semibold text-ink-muted">Loading debtors records…</p>
                            </td>
                        </tr>
                    ) : debtors?.length > 0 ? (
                        debtors.map((d: DebtorData) => (
                            <tr key={d.id} className="border-t border-line-soft hover:bg-panel-alt/60 transition-colors group">
                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className="h-9 w-9 bg-panel-alt rounded-md flex items-center justify-center text-ink-faint shrink-0">
                                            <User size={16}/>
                                        </div>
                                        <div>
                                            <p className="text-sm font-semibold text-ink">
                                                {d.member.firstName} {d.member.otherNames ?? ''} {d.member.lastName}
                                            </p>
                                            <p className="text-xs text-ink-faint mt-0.5">
                                                {d.member.indexNumber || d.member.referenceNumber} • Level {d.member.level || 'N/A'}
                                            </p>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <p className="text-[13px] font-semibold text-ink">{d.itemName}</p>
                                    <p className="text-xs text-ink-faint mt-0.5">{d.academicYear}</p>
                                </td>
                                <td className="px-6 py-4">
                                        <span className="font-display text-sm font-bold text-ink">
                                            GHS {Number(d.totalAmount).toFixed(2)}
                                        </span>
                                </td>
                                <td className="px-6 py-4">
                                        <span className="font-display text-sm font-semibold text-success">
                                            GHS {Number(d.amountPaid).toFixed(2)}
                                        </span>
                                </td>
                                <td className="px-6 py-4">
                                        <span className="font-display text-sm font-bold text-danger">
                                            GHS {Number(d.balance).toFixed(2)}
                                        </span>
                                </td>
                                <td className="px-6 py-4 text-right">
                                    <button
                                        onClick={() => window.open(`/members/${d.member.id}`, '_blank')}
                                        className="p-2.5 border border-line rounded-md text-ink-faint hover:text-ink hover:border-navy-900 transition-all"
                                        title="View Member Profile"
                                    >
                                        <FileText size={18}/>
                                    </button>
                                </td>
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={6} className="text-center py-20 text-ink-muted">
                                <div className="bg-panel-alt w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <AlertCircle size={24} className={loadError ? 'text-danger' : 'text-ink-faint'} />
                                </div>
                                {loadError ? (
                                    <>
                                        <p className="font-bold text-sm text-ink">Could not load debtors.</p>
                                        <p className="text-xs mt-1">{loadError}</p>
                                    </>
                                ) : (
                                    <>
                                        <p className="font-bold text-sm text-ink">No debtors found.</p>
                                        <p className="text-xs mt-1">All members are fully settled or filters match no records for this bill item.</p>
                                    </>
                                )}
                            </td>
                        </tr>
                    )}
                    </tbody>
                </table>

                {/* Pagination */}
                <div className={`flex justify-between items-center px-6 py-4 border-t border-line-soft transition-opacity duration-300 ${!filters.academicYear ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                    <p className="text-[13px] text-ink-muted">
                        {meta.total > 0
                            ? `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total} debtors`
                            : 'Showing 0 of 0 debtors'}
                    </p>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
                            disabled={filters.page <= 1}
                            className="px-4 py-2 bg-card border border-line rounded-md text-[13px] font-semibold text-ink-muted hover:border-navy-900 hover:text-ink transition-all disabled:opacity-40 disabled:cursor-not-allowed"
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
interface FilterFieldWrapperProps {
    label: string;
    children: React.ReactNode;
}

function FilterFieldWrapper({ label, children }: FilterFieldWrapperProps) {
    return (
        <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-0.5">
                {label}
            </label>
            {children}
        </div>
    );
}

function FilterInput({ label, value, type = "text", ...props }: FilterInputProps) {
    return (
        <FilterFieldWrapper label={label}>
            <div className="relative">
                <input
                    {...props}
                    type={type}
                    value={value}
                    className="w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all"
                    onChange={(e) => props.onChange(e.target.value)}
                />
            </div>
        </FilterFieldWrapper>
    );
}

function FilterSelect({ label, value, options, onChange }: FilterSelectProps) {
    return (
        <FilterFieldWrapper label={label}>
            <select
                value={value}
                className="w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all appearance-none cursor-pointer"
                onChange={(e) => onChange(e.target.value)}
            >
                <option value="">All {label}s</option>
                {options.map((o) => (
                    <option key={o} value={o}>
                        {o}
                    </option>
                ))}
            </select>
        </FilterFieldWrapper>
    );
}