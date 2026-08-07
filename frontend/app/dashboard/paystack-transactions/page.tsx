'use client';

import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import {
    RefreshCw, Search, CheckCircle2, XCircle, Clock, ChevronRight,
    CreditCard, User, FilterX, ShieldCheck, UserCircle, Server, Code, ChevronDown
} from 'lucide-react';

// 1. STRICT INTERFACES (Fixes the @typescript-eslint/no-explicit-any error)
interface MemberData {
    firstName: string;
    lastName: string;
    indexNumber: string;
}

interface PaymentData {
    paymentType: string;
    academicYear: string;
    member?: MemberData;
}

interface PaystackRawPayload {
    authorization?: {
        bank?: string;
        issuer?: string;
        last4?: string;
        authorization_code?: string;
        brand?: string;
        card_type?: string;
        [key: string]: unknown;
    };
    customer?: {
        email?: string;
        phone?: string;
        customer_code?: string;
        [key: string]: unknown;
    };
    ip_address?: string;
    gateway_response?: string;
    // Paystack's payload is snake_case throughout.
    paid_at?: string;
    [key: string]: unknown;
}

interface TransactionRecord {
    id: string;
    reference: string;
    currency: string;
    amountPaid: number;
    fees: number;
    createdAt: string;
    // Null for abandoned/initialized charges, which this page exists to show.
    paidAt?: string | null;
    status: string;
    channel: string | null;
    payment?: PaymentData;
    // The list endpoint sends only this masked summary; the full payload comes
    // with the single-transaction detail fetch.
    source?: string | null;
    rawPayload?: PaystackRawPayload;
}

interface ListMeta {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

const INITIAL_FILTERS = {
    status: '',
    paymentType: '',
    channel: '',
    year: '',
    month: '',
    day: '',
    search: ''
};

const InfoRow =({ label, value, highlight = false }: { label: string, value: string | number | undefined | null, highlight?: boolean }) => (
    <div className="flex justify-between items-center py-2.5 border-b border-line-soft last:border-0">
        <span className="text-[12px] font-semibold text-ink-faint">{label}</span>
        <span className={`text-[13px] text-right font-medium ${highlight ? 'text-ink font-bold' : 'text-ink-muted'}`}>
            {value || '—'}
        </span>
    </div>
);

export default function TransactionsPage() {
    const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
    const [showRawJson, setShowRawJson] = useState(false);

    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [availableTypes, setAvailableTypes] = useState<string[]>([]);
    const [fetchTrigger, setFetchTrigger] = useState(0);
    const [page, setPage] = useState(1);
    const [meta, setMeta] = useState<ListMeta>({ total: 0, page: 1, limit: 25, totalPages: 1 });

    const currentYear = new Date().getFullYear();
    const years = Array.from({ length: 5 }, (_, i) => (currentYear - i).toString());
    const months = Array.from({ length: 12 }, (_, i) => (i + 1).toString().padStart(2, '0'));
    const days = Array.from({ length: 31 }, (_, i) => (i + 1).toString().padStart(2, '0'));

    useEffect(() => {
        let isMounted = true;

        const fetchTransactions = async () => {
            setLoading(true);
            try {
                const params = new URLSearchParams();
                Object.entries(filters).forEach(([key, value]) => {
                    if (value) params.append(key, value.trim());
                });

                params.append('_t', new Date().getTime().toString());

                params.set('page', String(page));

                const res = await axios.get(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/paystack?${params.toString()}`);

                if (isMounted) {
                    const rows: TransactionRecord[] = Array.isArray(res.data?.data) ? res.data.data : [];
                    setTransactions(rows);
                    setMeta(res.data?.meta ?? { total: rows.length, page: 1, limit: rows.length, totalPages: 1 });
                    const types = Array.from(new Set(rows.map((tx) => tx.payment?.paymentType).filter(Boolean))) as string[];
                    setAvailableTypes(prev => types.length > prev.length ? types : prev);
                }
            } catch {
                if (isMounted) toast.error("Failed to load transactions.");
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        void fetchTransactions();
        return () => { isMounted = false; };
    }, [filters, page, fetchTrigger]);

    const triggerSearch = () => setFetchTrigger(prev => prev + 1);

    // Narrowing the result set has to return to page 1 — otherwise the fetch
    // asks for a page the new filter no longer has and the table reads empty.
    const updateFilters = (patch: Partial<typeof INITIAL_FILTERS>) => {
        setFilters(prev => ({ ...prev, ...patch }));
        setPage(1);
    };

    const handleSync = async () => {
        setSyncing(true);
        try {
            const res = await axios.post(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/paystack/sync`);
            toast.success(res.data.message);
            triggerSearch();
        } catch {
            toast.error("Failed to sync with Paystack.");
        } finally {
            setSyncing(false);
        }
    };

    const handleResetFilters = () => {
        setFilters(INITIAL_FILTERS);
        setPage(1);
        triggerSearch();
    };

    const fetchTxDetails = async (id: string) => {
        try {
            const res = await axios.get(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/paystack/${id}`);
            setSelectedTx(res.data);
            setShowRawJson(false); // Reset JSON toggle on new view
        } catch {
            toast.error("Could not load transaction details.");
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status?.toLowerCase()) {
            case 'success': return <span className="flex items-center gap-1 text-xs font-bold text-success bg-success/10 px-2.5 py-1 rounded-full w-max"><CheckCircle2 size={12}/> Success</span>;
            case 'failed': return <span className="flex items-center gap-1 text-xs font-bold text-danger bg-danger/10 px-2.5 py-1 rounded-full w-max"><XCircle size={12}/> Failed</span>;
            default: return <span className="flex items-center gap-1 text-xs font-bold text-badge-amber-text bg-badge-amber-bg px-2.5 py-1 rounded-full w-max"><Clock size={12}/> {status}</span>;
        }
    };

    // List rows carry only the masked `source` the API projects for them; the
    // detail fetch is the only response with the full payload.
    const getPaymentSource = (tx: TransactionRecord) => {
        if (tx.source) return tx.source;

        const auth = tx.rawPayload?.authorization;
        const cust = tx.rawPayload?.customer;

        if (auth?.last4) return `**** ${auth.last4}`;
        if (cust?.phone) return `${cust.phone}`;
        return 'N/A';
    };

    return (
        <div className="w-full space-y-6">
            <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-card p-6 border border-line rounded-xl">
                <div>
                    <h1 className="font-display text-2xl font-bold text-ink">Paystack Transactions</h1>
                    <p className="text-[13px] text-ink-muted mt-1">Real-time sync and detailed logs of all online payments.</p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center bg-panel border border-line rounded-md p-1 gap-1">
                        <select value={filters.year} onChange={(e) => updateFilters({ year: e.target.value})} className="bg-transparent text-[12px] font-semibold text-ink px-2 py-1.5 outline-none cursor-pointer">
                            <option value="">Year</option>
                            {years.map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                        <div className="w-px h-4 bg-line-soft"></div>
                        <select value={filters.month} onChange={(e) => updateFilters({ month: e.target.value})} className="bg-transparent text-[12px] font-semibold text-ink px-2 py-1.5 outline-none cursor-pointer">
                            <option value="">Month</option>
                            {months.map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                        <div className="w-px h-4 bg-line-soft"></div>
                        <select value={filters.day} onChange={(e) => updateFilters({ day: e.target.value})} className="bg-transparent text-[12px] font-semibold text-ink px-2 py-1.5 outline-none cursor-pointer">
                            <option value="">Day</option>
                            {days.map(d => <option key={d} value={d}>{d}</option>)}
                        </select>
                    </div>

                    <button
                        onClick={handleSync}
                        disabled={syncing}
                        className="flex items-center gap-2 bg-navy-950 text-ink-inverse px-5 py-2 rounded-md text-[13px] font-bold tracking-wide hover:bg-navy-900 disabled:opacity-50 transition-all shrink-0"
                    >
                        <RefreshCw size={14} className={syncing ? "animate-spin" : ""} />
                        {syncing ? 'Syncing...' : 'Sync'}
                    </button>
                </div>
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 bg-card p-5 border border-line rounded-xl items-end">
                <div>
                    <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-0.5">Status</label>
                    <select
                        value={filters.status}
                        onChange={(e) => updateFilters({ status: e.target.value })}
                        className="w-full bg-panel border border-line rounded-md px-3 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 mt-1"
                    >
                        <option value="">All Statuses</option>
                        <option value="success">Success</option>
                        <option value="failed">Failed</option>
                        <option value="abandoned">Abandoned</option>
                    </select>
                </div>
                <div>
                    <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-0.5">Payment Purpose</label>
                    <select
                        value={filters.paymentType}
                        onChange={(e) => updateFilters({ paymentType: e.target.value })}
                        className="w-full bg-panel border border-line rounded-md px-3 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 mt-1"
                    >
                        <option value="">All Purposes</option>
                        {availableTypes.map(type => <option key={type} value={type}>{type}</option>)}
                    </select>
                </div>
                <div>
                    <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-0.5">Source Channel</label>
                    <select
                        value={filters.channel}
                        onChange={(e) => updateFilters({ channel: e.target.value })}
                        className="w-full bg-panel border border-line rounded-md px-3 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 mt-1"
                    >
                        <option value="">All Channels</option>
                        <option value="card">Card</option>
                        <option value="mobile_money">Mobile Money</option>
                        <option value="bank">Bank Transfer</option>
                    </select>
                </div>
                <div className="lg:col-span-2 flex gap-2">
                    <div className="flex-1">
                        <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-0.5">Search Name, Index or Acct/MoMo</label>
                        <div className="relative mt-1">
                            <input
                                type="text"
                                placeholder="Press Enter to search..."
                                value={filters.search}
                                onChange={(e) => updateFilters({ search: e.target.value })}
                                onKeyDown={(e) => e.key === 'Enter' && triggerSearch()}
                                className="w-full bg-panel border border-line rounded-md px-3 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 pr-10"
                            />
                            <button onClick={triggerSearch} className="absolute right-2 top-2.5 text-ink-faint hover:text-ink">
                                <Search size={16} />
                            </button>
                        </div>
                    </div>
                    <button
                        onClick={handleResetFilters}
                        title="Reset Filters"
                        className="mb-0 mt-auto h-10.5 px-4 border border-line rounded-md text-ink-muted hover:text-danger hover:border-danger hover:bg-danger/5 transition-all flex items-center justify-center shrink-0"
                    >
                        <FilterX size={18} />
                    </button>
                </div>
            </div>

            <div className="bg-card border border-line rounded-xl overflow-hidden">
                <table className="w-full text-left">
                    <thead className="bg-panel-alt border-b border-line">
                    <tr>
                        <th className="px-6 py-4 text-[11px] font-bold text-ink-faint uppercase tracking-wider">Reference / Purpose</th>
                        <th className="px-6 py-4 text-[11px] font-bold text-ink-faint uppercase tracking-wider">Payment Source</th>
                        <th className="px-6 py-4 text-[11px] font-bold text-ink-faint uppercase tracking-wider">Member</th>
                        <th className="px-6 py-4 text-[11px] font-bold text-ink-faint uppercase tracking-wider">Amount</th>
                        <th className="px-6 py-4 text-[11px] font-bold text-ink-faint uppercase tracking-wider">Date</th>
                        <th className="px-6 py-4 text-[11px] font-bold text-ink-faint uppercase tracking-wider">Status</th>
                        <th className="px-6 py-4 text-right"></th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-line-soft">
                    {loading ? (
                        <tr><td colSpan={7} className="text-center py-10 text-ink-muted text-sm">Loading transactions...</td></tr>
                    ) : transactions.length === 0 ? (
                        <tr><td colSpan={7} className="text-center py-10 text-ink-muted text-sm">No transactions found.</td></tr>
                    ) : (
                        transactions.map(tx => (
                            <tr key={tx.id} className="hover:bg-panel-alt/50 transition-colors cursor-pointer" onClick={() => fetchTxDetails(tx.id)}>
                                <td className="px-6 py-4">
                                    <p className="text-[13px] font-mono font-bold text-ink">{tx.reference}</p>
                                    {tx.payment?.member ? (
                                        <p className="text-[11px] text-ink-faint mt-0.5">{tx.payment.paymentType}</p>
                                    ) : (
                                        <p className="text-[12px] text-ink-faint italic mt-0.5">Unlinked</p>
                                    )}
                                </td>

                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] font-bold uppercase tracking-wide bg-panel border border-line px-1.5 py-0.5 rounded text-ink-muted shrink-0">
                                            {tx.channel?.replace('_', ' ') ?? '—'}
                                        </span>
                                        <p className="text-[13px] font-semibold text-ink whitespace-nowrap">{getPaymentSource(tx)}</p>
                                    </div>
                                </td>

                                <td className="px-6 py-4">
                                    {tx.payment?.member ? (
                                        <>
                                            <p className="text-[13px] font-semibold text-ink">{tx.payment.member.firstName} {tx.payment.member.lastName}</p>
                                            <p className="text-[11px] text-ink-faint mt-0.5">{tx.payment.member.indexNumber}</p>
                                        </>
                                    ) : (
                                        <p className="text-[12px] text-ink-faint italic">Unlinked</p>
                                    )}
                                </td>
                                <td className="px-6 py-4">
                                    <p className="text-[13px] font-bold text-ink">{tx.currency} {(tx.amountPaid / 100).toFixed(2)}</p>
                                    <p className="text-[11px] text-ink-faint mt-0.5">Fee: {(tx.fees / 100).toFixed(2)}</p>
                                </td>
                                <td className="px-6 py-4">
                                    <p className="text-[12px] font-semibold text-ink-muted">
                                        {new Date(tx.createdAt).toLocaleDateString()}
                                    </p>
                                    <p className="text-[11px] text-ink-faint mt-0.5">
                                        {new Date(tx.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                    </p>
                                </td>
                                <td className="px-6 py-4">{getStatusBadge(tx.status)}</td>
                                <td className="px-6 py-4 text-right">
                                    <ChevronRight size={18} className="text-ink-faint inline-block" />
                                </td>
                            </tr>
                        ))
                    )}
                    </tbody>
                </table>

                {/* Pagination */}
                <div className="flex items-center justify-between px-6 py-4 border-t border-line">
                    <p className="text-[12px] text-ink-muted">
                        {meta.total > 0
                            ? `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total} transactions`
                            : 'Showing 0 of 0 transactions'}
                    </p>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                            disabled={meta.page <= 1 || loading}
                            className="px-3 py-1.5 text-[12px] font-semibold rounded-lg border border-line text-ink disabled:opacity-40 disabled:cursor-not-allowed hover:bg-panel-alt"
                        >
                            Previous
                        </button>
                        <span className="text-[12px] text-ink-muted">Page {meta.page} of {meta.totalPages}</span>
                        <button
                            onClick={() => setPage(p => Math.min(meta.totalPages, p + 1))}
                            disabled={meta.page >= meta.totalPages || loading}
                            className="px-3 py-1.5 text-[12px] font-semibold rounded-lg border border-line text-ink disabled:opacity-40 disabled:cursor-not-allowed hover:bg-panel-alt"
                        >
                            Next
                        </button>
                    </div>
                </div>
            </div>

            {/* SLIDE-OVER MODAL */}
            {selectedTx && (
                <div className="fixed inset-0 bg-navy-950/40 z-50 flex justify-end animate-in fade-in">
                    <div className="w-full max-w-2xl bg-card h-full shadow-2xl overflow-y-auto animate-in slide-in-from-right-8 border-l border-line flex flex-col">

                        <div className="sticky top-0 bg-card border-b border-line p-6 flex justify-between items-center z-10">
                            <div>
                                <h2 className="font-display font-bold text-xl text-ink">Transaction Details</h2>
                                <p className="text-[13px] font-mono text-ink-muted mt-1">{selectedTx.reference}</p>
                            </div>
                            <button onClick={() => setSelectedTx(null)} className="p-2 bg-panel rounded-full text-ink-muted hover:text-ink hover:bg-line transition-all">
                                <XCircle size={24} />
                            </button>
                        </div>

                        <div className="p-6 space-y-6 flex-1">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-panel border border-line rounded-lg p-4">
                                    <div className="flex items-center gap-2 text-ink-faint mb-3">
                                        <CreditCard size={16} /> <span className="text-[11px] font-bold uppercase tracking-wider">Payment Summary</span>
                                    </div>
                                    <p className="text-2xl font-display font-bold text-ink">{selectedTx.currency} {(selectedTx.amountPaid / 100).toFixed(2)}</p>
                                    <div className="mt-3 flex items-center justify-between">
                                        <span className="text-[13px] text-ink-muted">Status:</span>
                                        {getStatusBadge(selectedTx.status)}
                                    </div>
                                    <div className="mt-2 flex items-center justify-between">
                                        <span className="text-[13px] text-ink-muted">Channel:</span>
                                        <span className="text-[13px] font-semibold text-ink capitalize">{selectedTx.channel?.replace('_', ' ') ?? '—'}</span>
                                    </div>
                                </div>
                                <div className="bg-panel border border-line rounded-lg p-4">
                                    <div className="flex items-center gap-2 text-ink-faint mb-3">
                                        <User size={16} /> <span className="text-[11px] font-bold uppercase tracking-wider">Internal Assignment</span>
                                    </div>
                                    <p className="text-[15px] font-bold text-ink leading-tight">{selectedTx.payment?.paymentType || 'Unlinked Payment'}</p>
                                    <p className="text-[12px] text-ink-faint mt-1">{selectedTx.payment?.academicYear || 'N/A'}</p>
                                    <div className="mt-3 pt-3 border-t border-line-soft">
                                        <p className="text-[13px] font-semibold text-ink">{selectedTx.payment?.member ? `${selectedTx.payment.member.firstName} ${selectedTx.payment.member.lastName}` : 'Guest / Abandoned'}</p>
                                        <p className="text-[12px] text-ink-faint mt-0.5">{selectedTx.payment?.member?.indexNumber || 'No Index Linked'}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="border border-line rounded-lg overflow-hidden">
                                <div className="bg-panel px-4 py-3 border-b border-line flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-navy-900" />
                                    <h3 className="text-[13px] font-bold uppercase tracking-wide text-ink">Authorization Source</h3>
                                </div>
                                <div className="px-4 py-1">
                                    <InfoRow label="Bank / Provider" value={selectedTx.rawPayload?.authorization?.bank || selectedTx.rawPayload?.authorization?.issuer} highlight />
                                    <InfoRow label={selectedTx.channel === 'card' ? 'Card Number' : 'Mobile Number'} value={getPaymentSource(selectedTx)} highlight />
                                    <InfoRow label="Authorization Code" value={selectedTx.rawPayload?.authorization?.authorization_code} />
                                    {selectedTx.channel === 'card' && (
                                        <InfoRow label="Card Brand & Type" value={`${selectedTx.rawPayload?.authorization?.brand || ''} ${selectedTx.rawPayload?.authorization?.card_type || ''}`.trim()} />
                                    )}
                                </div>
                            </div>

                            <div className="border border-line rounded-lg overflow-hidden">
                                <div className="bg-panel px-4 py-3 border-b border-line flex items-center gap-2">
                                    <UserCircle size={16} className="text-navy-900" />
                                    <h3 className="text-[13px] font-bold uppercase tracking-wide text-ink">Customer Information</h3>
                                </div>
                                <div className="px-4 py-1">
                                    <InfoRow label="Email Address" value={selectedTx.rawPayload?.customer?.email} highlight />
                                    <InfoRow label="Phone Number" value={selectedTx.rawPayload?.customer?.phone} />
                                    <InfoRow label="Paystack Customer Code" value={selectedTx.rawPayload?.customer?.customer_code} />
                                </div>
                            </div>

                            <div className="border border-line rounded-lg overflow-hidden">
                                <div className="bg-panel px-4 py-3 border-b border-line flex items-center gap-2">
                                    <Server size={16} className="text-navy-900" />
                                    <h3 className="text-[13px] font-bold uppercase tracking-wide text-ink">Gateway & System</h3>
                                </div>
                                <div className="px-4 py-1">
                                    <InfoRow label="IP Address" value={selectedTx.rawPayload?.ip_address} />
                                    <InfoRow label="Gateway Message" value={selectedTx.rawPayload?.gateway_response} />
                                    <InfoRow label="Total Processing Fees" value={`${selectedTx.currency} ${(selectedTx.fees / 100).toFixed(2)}`} />
                                    <InfoRow label="Paid At" value={selectedTx.paidAt ? new Date(selectedTx.paidAt).toLocaleString() : 'N/A'} />
                                </div>
                            </div>

                            <div className="mt-8 pt-6 border-t border-line-soft">
                                <button
                                    onClick={() => setShowRawJson(!showRawJson)}
                                    className="w-full flex items-center justify-between p-3 bg-panel border border-line rounded-md text-ink-muted hover:text-ink transition-colors"
                                >
                                    <div className="flex items-center gap-2">
                                        <Code size={16} />
                                        <span className="text-[13px] font-bold tracking-wide">Developer: View Raw JSON</span>
                                    </div>
                                    <ChevronDown size={16} className={`transition-transform ${showRawJson ? 'rotate-180' : ''}`} />
                                </button>

                                {showRawJson && (
                                    <div className="mt-2 bg-navy-950 rounded-lg p-4 overflow-x-auto border border-navy-800 shadow-inner animate-in fade-in slide-in-from-top-2">
                                        <pre className="text-[11px] text-success font-mono leading-relaxed">
                                            {JSON.stringify(selectedTx.rawPayload, null, 2)}
                                        </pre>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}