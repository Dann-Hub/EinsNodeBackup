"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { format } from 'date-fns';
import {
    ArrowLeft,
    ArrowLeftRight,
    Banknote,
    Loader2,
    ShieldAlert,
    ShieldCheck,
    User,
} from 'lucide-react';
import { logger } from '@/utils/logger';

interface PaymentAccount {
    id: string;
    subaccountCode: string;
    businessName: string;
    description: string | null;
    bankName: string;
    accountNumber: string;
    accountName: string;
    isActive: boolean;
    isVerified: boolean;
    settlementSchedule: string | null;
    createdAt: string;
}

interface AccountStats {
    totalReceived: number; // gross charge volume
    netReceived: number; // what the subaccount actually received
    gatewayFees: number;
    platformShare: number;
    // True when some rows predate stored splits and were estimated from the
    // account's percentage.
    hasEstimates: boolean;
    transactionCount: number;
    // Null when the backend couldn't reach Paystack's settlement API.
    settlements: {
        totalSettled: number;
        settledCount: number;
        pendingSettlement: number;
        pendingCount: number;
        lastSettlementDate: string | null;
    } | null;
}

interface TransactionSplit {
    gatewayFee: number | null;
    platformShare: number;
    subaccountShare: number;
    estimated: boolean;
}

interface Settlement {
    id: number;
    status: string;
    currency: string;
    totalAmount: number;
    totalFees: number;
    effectiveAmount: number;
    settlementDate: string | null;
    settledBy: string | null;
    domain: string;
    createdAt: string | null;
}

interface AccountTransaction {
    id: string;
    receiptNumber: string | null;
    paymentType: string;
    academicYear: string;
    paymentChannel: string | null;
    amount: string; // Prisma Decimal serializes as a string
    split: TransactionSplit | null;
    paymentDate: string;
    member: {
        firstName: string;
        lastName: string;
        indexNumber: string | null;
        referenceNumber: string | null;
    };
}

interface PageMeta {
    total: number;
    page: number;
    perPage: number;
    pageCount: number;
}

type TabKey = 'settlements' | 'transactions';

const PER_PAGE = 20;
const EMPTY_META: PageMeta = { total: 0, page: 1, perPage: PER_PAGE, pageCount: 1 };

function maskAccountNumber(accountNumber: string) {
    if (accountNumber.length <= 4) return accountNumber;
    return `•••• ${accountNumber.slice(-4)}`;
}

function formatAmount(value: number) {
    return value.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

async function errorFromResponse(res: Response) {
    const body = await res.json().catch(() => null);
    const message = Array.isArray(body?.message)
        ? body.message.join(', ')
        : body?.message;
    return new Error(
        typeof message === 'string' && message
            ? `HTTP ${res.status}: ${message}`
            : `HTTP ${res.status}`,
    );
}

export default function PaymentAccountDetailPage() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();

    const [account, setAccount] = useState<PaymentAccount | null>(null);
    const [stats, setStats] = useState<AccountStats | null>(null);
    const [headerLoading, setHeaderLoading] = useState(true);

    const [tab, setTab] = useState<TabKey>('settlements');

    const [settlements, setSettlements] = useState<Settlement[]>([]);
    const [settlementsMeta, setSettlementsMeta] = useState<PageMeta>(EMPTY_META);
    const [settlementsPage, setSettlementsPage] = useState(1);
    const [settlementsLoading, setSettlementsLoading] = useState(true);
    const [settlementsError, setSettlementsError] = useState(false);

    const [transactions, setTransactions] = useState<AccountTransaction[]>([]);
    const [transactionsMeta, setTransactionsMeta] = useState<PageMeta>(EMPTY_META);
    const [transactionsPage, setTransactionsPage] = useState(1);
    const [transactionsLoading, setTransactionsLoading] = useState(true);

    // Account identity + the stat tiles load together, independently of the
    // tab tables, so the header never blocks on a slow Paystack page.
    const fetchHeader = useCallback(async () => {
        setHeaderLoading(true);
        try {
            const base = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts/${id}`;
            const [accountRes, statsRes] = await Promise.all([
                fetch(base, { credentials: 'include' }),
                fetch(`${base}/stats`, { credentials: 'include' }),
            ]);
            if (!accountRes.ok) throw await errorFromResponse(accountRes);
            if (!statsRes.ok) throw await errorFromResponse(statsRes);
            setAccount(await accountRes.json());
            setStats(await statsRes.json());
        } catch (err) {
            logger.error('Payment Account Detail Load Error:', err);
            toast.error('Could not load this payment account');
        } finally {
            setHeaderLoading(false);
        }
    }, [id]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchHeader();
    }, [fetchHeader]);

    useEffect(() => {
        let cancelled = false;
        const fetchSettlements = async () => {
            setSettlementsLoading(true);
            try {
                const res = await fetch(
                    `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts/${id}/settlements?page=${settlementsPage}&perPage=${PER_PAGE}`,
                    { credentials: 'include' },
                );
                if (!res.ok) throw await errorFromResponse(res);
                const result = await res.json();
                if (cancelled) return;
                setSettlements(result.data ?? []);
                setSettlementsMeta(result.meta ?? EMPTY_META);
                setSettlementsError(false);
            } catch (err) {
                logger.error('Payment Account Settlements Load Error:', err);
                if (!cancelled) {
                    setSettlements([]);
                    setSettlementsError(true);
                }
            } finally {
                if (!cancelled) setSettlementsLoading(false);
            }
        };
        fetchSettlements();
        return () => {
            cancelled = true;
        };
    }, [id, settlementsPage]);

    useEffect(() => {
        let cancelled = false;
        const fetchTransactions = async () => {
            setTransactionsLoading(true);
            try {
                const res = await fetch(
                    `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts/${id}/transactions?page=${transactionsPage}&perPage=${PER_PAGE}`,
                    { credentials: 'include' },
                );
                if (!res.ok) throw await errorFromResponse(res);
                const result = await res.json();
                if (cancelled) return;
                setTransactions(result.data ?? []);
                setTransactionsMeta(result.meta ?? EMPTY_META);
            } catch (err) {
                logger.error('Payment Account Transactions Load Error:', err);
                if (!cancelled) {
                    setTransactions([]);
                    toast.error('Could not load transactions for this account');
                }
            } finally {
                if (!cancelled) setTransactionsLoading(false);
            }
        };
        fetchTransactions();
        return () => {
            cancelled = true;
        };
    }, [id, transactionsPage]);

    const settlementBadge = (status: string) => {
        if (status === 'success') return 'bg-badge-green-bg text-badge-green-text';
        if (status === 'failed') return 'bg-badge-amber-bg text-danger';
        return 'bg-badge-amber-bg text-badge-amber-text';
    };

    const tabButton = (key: TabKey, label: string, icon: React.ReactNode) => (
        <button
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded text-[13px] font-bold transition-all ${
                tab === key
                    ? 'bg-navy-950 text-ink-inverse'
                    : 'text-ink-faint hover:text-ink'
            }`}
        >
            {icon}
            {label}
        </button>
    );

    if (headerLoading) {
        return (
            <div className="bg-card rounded-md border border-line text-center py-32">
                <Loader2 className="animate-spin mx-auto mb-4 text-ink-faint" size={28} />
                <p className="text-[13px] font-semibold text-ink-muted">Loading account…</p>
            </div>
        );
    }

    if (!account) {
        return (
            <div className="bg-card rounded-md border border-line text-center py-32">
                <p className="font-bold text-sm text-ink">Payment account not found.</p>
                <button
                    onClick={() => router.push('/dashboard/payment/payment-accounts')}
                    className="mt-4 inline-flex items-center gap-2 px-4 py-2 border border-line rounded-md text-[13px] font-semibold text-ink-muted hover:text-ink hover:border-navy-900 transition-all"
                >
                    <ArrowLeft size={14} />
                    Back to payment accounts
                </button>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            {/* Identity header */}
            <div className="bg-card rounded-md border border-line px-6 py-6">
                <button
                    onClick={() => router.push('/dashboard/payment/payment-accounts')}
                    className="flex items-center gap-1.5 text-xs font-bold text-ink-faint hover:text-ink transition-colors mb-4"
                >
                    <ArrowLeft size={13} />
                    Payment Accounts
                </button>
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <div className="h-12 w-12 bg-panel-alt rounded-md flex items-center justify-center text-ink-faint shrink-0">
                            <Banknote size={20} />
                        </div>
                        <div>
                            <h1 className="font-display text-2xl font-bold text-ink">
                                {account.businessName}
                            </h1>
                            <p className="text-sm text-ink-muted mt-1">
                                {account.bankName} &middot; {maskAccountNumber(account.accountNumber)} &middot; {account.accountName}
                            </p>
                            {account.description && (
                                <p className="text-xs text-ink-faint mt-1">{account.description}</p>
                            )}
                        </div>
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                        <span className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase ${
                            account.isActive
                                ? 'bg-badge-green-bg text-badge-green-text'
                                : 'bg-panel-alt text-ink-faint'
                        }`}>
                            {account.isActive ? 'Active' : 'Inactive'}
                        </span>
                        <span className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold uppercase ${
                            account.isVerified
                                ? 'bg-badge-blue-bg text-badge-blue-text'
                                : 'bg-badge-amber-bg text-badge-amber-text'
                        }`}>
                            {account.isVerified ? <ShieldCheck size={10} /> : <ShieldAlert size={10} />}
                            {account.isVerified ? 'Verified' : 'Pending'}
                        </span>
                    </div>
                </div>
                <div className="flex flex-wrap gap-x-8 gap-y-2 mt-5 pt-4 border-t border-line-soft text-xs text-ink-faint">
                    <span>Subaccount <span className="font-semibold text-ink-muted">{account.subaccountCode}</span></span>
                    {account.settlementSchedule && (
                        <span>Settlement schedule <span className="font-semibold text-ink-muted">{account.settlementSchedule}</span></span>
                    )}
                    <span>Created <span className="font-semibold text-ink-muted">{format(new Date(account.createdAt), 'MMM dd, yyyy')}</span></span>
                </div>
            </div>

            {/* Stat tiles */}
            <div>
                <div className="grid grid-cols-1 gap-px bg-line border border-line rounded-md overflow-hidden sm:grid-cols-2 lg:grid-cols-4">
                    <StatTile
                        title="Received (Net to Account)"
                        value={`GH₵${formatAmount(stats?.netReceived ?? 0)}`}
                        hint={`of GH₵${formatAmount(stats?.totalReceived ?? 0)} gross · ${stats?.transactionCount ?? 0} transaction${(stats?.transactionCount ?? 0) === 1 ? '' : 's'}`}
                    />
                    <StatTile
                        title="Total Settled"
                        value={stats?.settlements ? `GH₵${formatAmount(stats.settlements.totalSettled)}` : '—'}
                        hint={stats?.settlements
                            ? `${stats.settlements.settledCount} payout${stats.settlements.settledCount === 1 ? '' : 's'}`
                            : 'Unavailable'}
                    />
                    <StatTile
                        title="Pending Settlement"
                        value={stats?.settlements ? `GH₵${formatAmount(stats.settlements.pendingSettlement)}` : '—'}
                        hint={stats?.settlements
                            ? `${stats.settlements.pendingCount} batch${stats.settlements.pendingCount === 1 ? '' : 'es'} awaiting payout`
                            : 'Unavailable'}
                    />
                    <StatTile
                        title="Last Payout"
                        value={stats?.settlements?.lastSettlementDate
                            ? format(new Date(stats.settlements.lastSettlementDate), 'MMM dd, yyyy')
                            : '—'}
                        hint={stats?.settlements ? 'Most recent settlement' : 'Unavailable'}
                    />
                </div>
                <p className="text-xs text-ink-faint mt-2 ml-0.5">
                    {stats && stats.transactionCount > 0 && (
                        <>Of GH₵{formatAmount(stats.totalReceived)} gross, GH₵{formatAmount(stats.gatewayFees)} went to gateway fees and GH₵{formatAmount(stats.platformShare)} to the platform share.{' '}</>
                    )}
                    {stats?.hasEstimates && (
                        <>Older transactions without a recorded breakdown are estimated from the account&rsquo;s current percentage (marked ≈).{' '}</>
                    )}
                    {!stats?.settlements && 'Settlement figures are unavailable right now — Paystack could not be reached.'}
                </p>
            </div>

            {/* Tabs */}
            <div className="bg-card rounded-md border border-line overflow-hidden">
                <div className="flex items-center justify-between px-6 py-4 border-b border-line-soft">
                    <div className="flex gap-1 bg-panel-alt border border-line rounded-md p-1">
                        {tabButton('settlements', 'Settlements', <Banknote size={14} />)}
                        {tabButton('transactions', 'Transactions', <ArrowLeftRight size={14} />)}
                    </div>
                </div>

                {tab === 'settlements' ? (
                    <>
                        <table className="w-full text-left">
                            <thead>
                            <tr className="bg-panel-alt text-[11px] font-bold text-ink-faint uppercase tracking-wider">
                                <th className="px-6 py-3.5">Settlement</th>
                                <th className="px-6 py-3.5">Status</th>
                                <th className="px-6 py-3.5">Gross</th>
                                <th className="px-6 py-3.5">Fees</th>
                                <th className="px-6 py-3.5 text-right">Paid Out</th>
                            </tr>
                            </thead>
                            <tbody>
                            {settlementsLoading ? (
                                <LoadingRow colSpan={5} label="Fetching settlements from Paystack…" />
                            ) : settlements.length > 0 ? (
                                settlements.map((s) => (
                                    <tr key={s.id} className="border-t border-line-soft hover:bg-panel-alt/60 transition-colors">
                                        <td className="px-6 py-4">
                                            <p className="font-display text-sm font-semibold text-ink">
                                                {s.settlementDate
                                                    ? format(new Date(s.settlementDate), 'MMM dd, yyyy')
                                                    : '—'}
                                            </p>
                                            <p className="text-xs text-ink-faint mt-0.5">#{s.id}{s.domain !== 'live' ? ` · ${s.domain}` : ''}</p>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase ${settlementBadge(s.status)}`}>
                                                {s.status}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-[13px] text-ink tabular-nums">
                                            GHS {formatAmount(s.totalAmount)}
                                        </td>
                                        <td className="px-6 py-4 text-[13px] text-ink-muted tabular-nums">
                                            GHS {formatAmount(s.totalFees)}
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <span className="font-display text-sm font-bold text-ink tabular-nums">
                                                GHS {formatAmount(s.effectiveAmount)}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <EmptyRow
                                    colSpan={5}
                                    title={settlementsError ? 'Could not load settlements.' : 'No settlements yet.'}
                                    subtitle={settlementsError
                                        ? 'Paystack could not be reached — try again shortly.'
                                        : 'Payouts appear here once Paystack settles money into this account.'}
                                />
                            )}
                            </tbody>
                        </table>
                        <Pagination meta={settlementsMeta} page={settlementsPage} onPage={setSettlementsPage} noun="settlements" />
                    </>
                ) : (
                    <>
                        <table className="w-full text-left">
                            <thead>
                            <tr className="bg-panel-alt text-[11px] font-bold text-ink-faint uppercase tracking-wider">
                                <th className="px-6 py-3.5">Receipt</th>
                                <th className="px-6 py-3.5">Member</th>
                                <th className="px-6 py-3.5">Type</th>
                                <th className="px-6 py-3.5 text-right">Gross</th>
                                <th className="px-6 py-3.5 text-right">Charges</th>
                                <th className="px-6 py-3.5 text-right">To Account</th>
                            </tr>
                            </thead>
                            <tbody>
                            {transactionsLoading ? (
                                <LoadingRow colSpan={6} label="Synchronizing transactions…" />
                            ) : transactions.length > 0 ? (
                                transactions.map((t) => (
                                    <tr key={t.id} className="border-t border-line-soft hover:bg-panel-alt/60 transition-colors">
                                        <td className="px-6 py-4">
                                            <p className="font-display text-sm font-semibold text-ink">{t.receiptNumber ?? '—'}</p>
                                            <p className="text-xs text-ink-faint mt-0.5">{t.academicYear}</p>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <div className="h-9 w-9 bg-panel-alt rounded-md flex items-center justify-center text-ink-faint shrink-0">
                                                    <User size={16} />
                                                </div>
                                                <div>
                                                    <p className="text-sm font-semibold text-ink">
                                                        {t.member.firstName} {t.member.lastName}
                                                    </p>
                                                    <p className="text-xs text-ink-faint mt-0.5">
                                                        {t.member.indexNumber || t.member.referenceNumber}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <p className="text-[13px] text-ink">{t.paymentType}</p>
                                            <p className="text-xs text-ink-faint mt-0.5 capitalize">
                                                {format(new Date(t.paymentDate), 'MMM dd, yyyy')}
                                                {t.paymentChannel ? ` · ${t.paymentChannel.replace(/_/g, ' ')}` : ''}
                                            </p>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <span className="text-[13px] text-ink tabular-nums">
                                                GHS {formatAmount(Number(t.amount))}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            {t.split ? (
                                                <>
                                                    <p className="text-xs text-ink-muted tabular-nums">
                                                        Gateway {t.split.gatewayFee !== null ? `GHS ${formatAmount(t.split.gatewayFee)}` : '—'}
                                                    </p>
                                                    <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                                                        Platform GHS {formatAmount(t.split.platformShare)}
                                                    </p>
                                                </>
                                            ) : (
                                                <span className="text-xs text-ink-faint">—</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <span
                                                className="font-display text-sm font-bold text-ink tabular-nums"
                                                title={t.split?.estimated ? 'Estimated from the account’s current percentage — no breakdown was recorded for this charge' : undefined}
                                            >
                                                {t.split
                                                    ? `${t.split.estimated ? '≈ ' : ''}GHS ${formatAmount(t.split.subaccountShare)}`
                                                    : `GHS ${formatAmount(Number(t.amount))}`}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <EmptyRow
                                    colSpan={6}
                                    title="No transactions yet."
                                    subtitle="Online payments split into this account will appear here."
                                />
                            )}
                            </tbody>
                        </table>
                        <Pagination meta={transactionsMeta} page={transactionsPage} onPage={setTransactionsPage} noun="transactions" />
                    </>
                )}
            </div>
        </div>
    );
}

function StatTile({ title, value, hint }: { title: string; value: string; hint: string }) {
    return (
        <div className="bg-card p-5">
            <p className="text-[11px] font-bold uppercase text-ink-faint tracking-wider">{title}</p>
            <p className="font-display mt-1.5 text-[28px] font-bold text-ink">{value}</p>
            <p className="text-xs text-ink-faint mt-0.5">{hint}</p>
        </div>
    );
}

function LoadingRow({ colSpan, label }: { colSpan: number; label: string }) {
    return (
        <tr>
            <td colSpan={colSpan} className="text-center py-24">
                <Loader2 className="animate-spin mx-auto mb-4 text-ink-faint" size={28} />
                <p className="text-[13px] font-semibold text-ink-muted">{label}</p>
            </td>
        </tr>
    );
}

function EmptyRow({ colSpan, title, subtitle }: { colSpan: number; title: string; subtitle: string }) {
    return (
        <tr>
            <td colSpan={colSpan} className="text-center py-20 text-ink-muted">
                <div className="bg-panel-alt w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Banknote size={24} className="text-ink-faint" />
                </div>
                <p className="font-bold text-sm text-ink">{title}</p>
                <p className="text-xs">{subtitle}</p>
            </td>
        </tr>
    );
}

function Pagination({
    meta,
    page,
    onPage,
    noun,
}: {
    meta: PageMeta;
    page: number;
    onPage: (page: number) => void;
    noun: string;
}) {
    return (
        <div className="flex justify-between items-center px-6 py-4 border-t border-line-soft">
            <p className="text-[13px] text-ink-muted">
                {meta.total > 0
                    ? `Showing ${(meta.page - 1) * meta.perPage + 1}–${Math.min(meta.page * meta.perPage, meta.total)} of ${meta.total} ${noun}`
                    : `Showing 0 of 0 ${noun}`}
            </p>
            <div className="flex items-center gap-3">
                <button
                    onClick={() => onPage(page - 1)}
                    disabled={page <= 1}
                    className="px-4 py-2 bg-card border border-line rounded-md text-[13px] font-semibold text-ink-muted hover:border-navy-900 hover:text-ink transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-line disabled:hover:text-ink-muted"
                >
                    Prev
                </button>
                <p className="text-[13px] text-ink-muted">
                    Page {meta.page} of {meta.pageCount}
                </p>
                <button
                    onClick={() => onPage(page + 1)}
                    disabled={page >= meta.pageCount}
                    className="px-4 py-2 bg-navy-950 border border-navy-950 rounded-md text-[13px] font-semibold text-ink-inverse hover:bg-navy-900 transition-all disabled:bg-card disabled:border-line disabled:text-ink-faint disabled:cursor-not-allowed"
                >
                    Next
                </button>
            </div>
        </div>
    );
}
