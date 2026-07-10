"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Banknote,
    CheckCircle2,
    Landmark,
    Loader2,
    PlusCircle,
    ShieldCheck,
    ShieldAlert,
    Smartphone,
    Power,
    X,
} from 'lucide-react';
import { logger } from '@/utils/logger';

type Channel = 'mobile_money' | 'bank';

interface Bank {
    name: string;
    code: string;
}

interface PaymentAccount {
    id: string;
    subaccountCode: string;
    businessName: string;
    description: string | null;
    settlementBank: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    isActive: boolean;
    isVerified: boolean;
}

const initialForm = {
    businessName: '',
    description: '',
    settlementBank: '',
    accountNumber: '',
};

const CHANNELS: { value: Channel; label: string; icon: React.ReactNode }[] = [
    { value: 'mobile_money', label: 'Mobile Money', icon: <Smartphone size={14} /> },
    { value: 'bank', label: 'Bank Account', icon: <Landmark size={14} /> },
];

// Ghana mobile-money channels use alphabetic Paystack codes (MTN, ATL,
// VOD); GhIPSS bank codes are purely numeric — that difference is the
// only channel marker persisted on an account.
function isBankChannelAccount(account: PaymentAccount) {
    return /^\d+$/.test(account.settlementBank);
}

function maskAccountNumber(accountNumber: string) {
    if (accountNumber.length <= 4) return accountNumber;
    return `•••• ${accountNumber.slice(-4)}`;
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

interface AccountsSectionProps {
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    accounts: PaymentAccount[];
    emptyText: string;
    togglingId: string | null;
    onToggle: (account: PaymentAccount) => void;
}

function AccountsSection({
    title,
    subtitle,
    icon,
    accounts,
    emptyText,
    togglingId,
    onToggle,
}: AccountsSectionProps) {
    return (
        <div className="bg-white rounded-4xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="flex items-center gap-3 px-8 py-6 border-b border-slate-100">
                <div className="h-10 w-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                    {icon}
                </div>
                <div>
                    <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">
                        {title}
                    </h2>
                    <p className="text-xs text-slate-400">{subtitle}</p>
                </div>
                <span className="ml-auto px-3 py-1 bg-slate-50 border border-slate-200 rounded-full text-[9px] font-black text-slate-500 tracking-widest uppercase">
                    {accounts.length} {accounts.length === 1 ? 'Account' : 'Accounts'}
                </span>
            </div>
            {accounts.length > 0 ? (
                <table className="w-full text-left">
                    <thead>
                    <tr className="bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                        <th className="px-8 py-5">Business</th>
                        <th className="px-6 py-5">Settlement Account</th>
                        <th className="px-6 py-5">Status</th>
                        <th className="px-8 py-5 text-right">Action</th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                    {accounts.map((account) => (
                        <tr key={account.id} className="hover:bg-indigo-50/20 transition-colors group">
                            <td className="px-8 py-5">
                                <div className="flex items-center gap-3">
                                    <div className="h-9 w-9 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 group-hover:bg-white group-hover:text-indigo-600 transition-all shadow-sm">
                                        <Banknote size={16} />
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-slate-700">{account.businessName}</p>
                                        {account.description && (
                                            <p className="text-[10px] font-medium text-slate-400">{account.description}</p>
                                        )}
                                    </div>
                                </div>
                            </td>
                            <td className="px-6 py-5">
                                <p className="text-xs font-bold text-slate-600">{account.bankName}</p>
                                <p className="text-[10px] font-black text-slate-400 uppercase font-mono">
                                    {maskAccountNumber(account.accountNumber)} · {account.accountName}
                                </p>
                            </td>
                            <td className="px-6 py-5">
                                <div className="flex flex-col gap-1.5 items-start">
                                    <span className={`px-3 py-1 rounded-full text-[9px] font-black tracking-widest uppercase shadow-sm border ${
                                        account.isActive
                                            ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                                            : 'bg-slate-50 text-slate-500 border-slate-200'
                                    }`}>
                                        {account.isActive ? 'Active' : 'Inactive'}
                                    </span>
                                    <span className={`flex items-center gap-1 px-3 py-1 rounded-full text-[9px] font-black tracking-widest uppercase shadow-sm border ${
                                        account.isVerified
                                            ? 'bg-indigo-50 text-indigo-600 border-indigo-100'
                                            : 'bg-amber-50 text-amber-600 border-amber-100'
                                    }`}>
                                        {account.isVerified ? <ShieldCheck size={10} /> : <ShieldAlert size={10} />}
                                        {account.isVerified ? 'Verified' : 'Pending'}
                                    </span>
                                </div>
                            </td>
                            <td className="px-8 py-5 text-right">
                                <button
                                    onClick={() => onToggle(account)}
                                    disabled={togglingId === account.id}
                                    className="p-3 bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-indigo-600 hover:border-indigo-200 hover:shadow-lg transition-all disabled:opacity-40"
                                    title={account.isActive ? 'Deactivate' : 'Activate'}
                                >
                                    {togglingId === account.id ? (
                                        <Loader2 size={18} className="animate-spin" />
                                    ) : (
                                        <Power size={18} />
                                    )}
                                </button>
                            </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
            ) : (
                <p className="px-8 py-10 text-center text-xs font-medium text-slate-400">
                    {emptyText}
                </p>
            )}
        </div>
    );
}

export default function PaymentAccountsPage() {
    const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
    const [loading, setLoading] = useState(true);
    const [togglingId, setTogglingId] = useState<string | null>(null);
    const [modalOpen, setModalOpen] = useState(false);

    const [channel, setChannel] = useState<Channel>('mobile_money');
    const [bankLists, setBankLists] = useState<Record<Channel, Bank[]>>({
        mobile_money: [],
        bank: [],
    });
    const [banksLoading, setBanksLoading] = useState(false);
    const [form, setForm] = useState(initialForm);
    const [resolvedName, setResolvedName] = useState<string | null>(null);
    const [resolveError, setResolveError] = useState<string | null>(null);
    const [resolving, setResolving] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const banks = bankLists[channel];
    const momoAccounts = accounts.filter((a) => !isBankChannelAccount(a));
    const bankAccounts = accounts.filter(isBankChannelAccount);

    const fetchAccounts = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts`, {
                credentials: 'include',
            });
            if (!res.ok) throw await errorFromResponse(res);
            const data = await res.json();
            setAccounts(data);
        } catch (err) {
            logger.error('Payment Accounts Load Error:', err);
            toast.error('Could not sync payment accounts');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchAccounts();
    }, [fetchAccounts]);

    // Each channel's list is fetched once, the first time the modal is open
    // on it, then reused from state.
    useEffect(() => {
        if (!modalOpen || bankLists[channel].length > 0) return;
        let cancelled = false;
        const fetchBanks = async () => {
            setBanksLoading(true);
            try {
                const res = await fetch(
                    `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts/banks?channel=${channel}`,
                    { credentials: 'include' },
                );
                if (!res.ok) throw await errorFromResponse(res);
                const data = await res.json();
                if (!cancelled) setBankLists((prev) => ({ ...prev, [channel]: data }));
            } catch (err) {
                logger.error('Payment Accounts Bank List Error:', err);
                if (!cancelled) toast.error('Could not load settlement channels');
            } finally {
                if (!cancelled) setBanksLoading(false);
            }
        };
        fetchBanks();
        return () => {
            cancelled = true;
        };
    }, [modalOpen, channel, bankLists]);

    // Auto-resolve: once a channel and a plausible number are in place,
    // confirm the account name without an explicit button press. Debounced
    // so we don't hit the resolver on every keystroke; aborted when the
    // inputs change under it.
    useEffect(() => {
        if (!modalOpen || !form.settlementBank) return;
        if (form.accountNumber.replace(/\D/g, '').length < 10) return;

        const controller = new AbortController();
        const timer = setTimeout(async () => {
            setResolving(true);
            try {
                const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts/resolve`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    signal: controller.signal,
                    body: JSON.stringify({
                        accountNumber: form.accountNumber,
                        bankCode: form.settlementBank,
                    }),
                });
                if (!res.ok) throw await errorFromResponse(res);
                const data = await res.json();
                setResolvedName(data.account_name);
                setResolveError(null);
            } catch (err) {
                if (err instanceof DOMException && err.name === 'AbortError') return;
                logger.error('Payment Accounts Resolve Error:', err);
                setResolvedName(null);
                setResolveError('Could not resolve this account. Check the number and channel.');
            } finally {
                setResolving(false);
            }
        }, 600);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [modalOpen, form.settlementBank, form.accountNumber]);

    const openModal = () => {
        setForm(initialForm);
        setResolvedName(null);
        setResolveError(null);
        setChannel('mobile_money');
        setModalOpen(true);
    };

    const closeModal = () => {
        if (submitting) return;
        setModalOpen(false);
    };

    const updateForm = (patch: Partial<typeof initialForm>) => {
        setForm((prev) => ({ ...prev, ...patch }));
        // Any change to the bank/account number invalidates the previous
        // resolve — the confirmed name must always match what's submitted.
        if (patch.settlementBank !== undefined || patch.accountNumber !== undefined) {
            setResolvedName(null);
            setResolveError(null);
        }
    };

    const switchChannel = (next: Channel) => {
        if (next === channel) return;
        setChannel(next);
        updateForm({ settlementBank: '', accountNumber: '' });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!resolvedName) {
            toast.error('Wait for the account name to be confirmed first');
            return;
        }
        const bank = banks.find((b) => b.code === form.settlementBank);
        setSubmitting(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    businessName: form.businessName,
                    description: form.description || undefined,
                    settlementBank: form.settlementBank,
                    bankName: bank?.name ?? form.settlementBank,
                    accountNumber: form.accountNumber,
                }),
            });
            if (!res.ok) throw await errorFromResponse(res);
            toast.success('Payment account created');
            setModalOpen(false);
            fetchAccounts();
        } catch (err) {
            logger.error('Payment Accounts Create Error:', err);
            toast.error(err instanceof Error ? err.message : 'Failed to create payment account');
        } finally {
            setSubmitting(false);
        }
    };

    const handleToggleActive = async (account: PaymentAccount) => {
        setTogglingId(account.id);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts/${account.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ isActive: !account.isActive }),
            });
            if (!res.ok) throw await errorFromResponse(res);
            const updated = await res.json();
            setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
            toast.success(`${updated.businessName} ${updated.isActive ? 'activated' : 'deactivated'}`);
        } catch (err) {
            logger.error('Payment Accounts Toggle Error:', err);
            toast.error('Could not update payment account status');
        } finally {
            setTogglingId(null);
        }
    };

    const inputClass =
        'w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all';
    const labelClass =
        'text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1';

    return (
        <div className="p-0 space-y-6 bg-slate-50 min-h-screen">
            {/* Page header */}
            <div className="bg-white rounded-4xl border border-slate-200 shadow-sm flex items-center justify-between px-8 py-6">
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                        <Banknote size={18} />
                    </div>
                    <div>
                        <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">
                            Payment Accounts
                        </h2>
                        <p className="text-xs text-slate-400">
                            Settlement destinations for split payments.
                        </p>
                    </div>
                </div>
                <button
                    onClick={openModal}
                    className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all active:scale-95"
                >
                    <PlusCircle size={14} />
                    Add Account
                </button>
            </div>

            {loading ? (
                <div className="bg-white rounded-4xl border border-slate-200 shadow-sm text-center py-24">
                    <Loader2 className="animate-spin mx-auto mb-4 text-indigo-600" size={32} />
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Synchronizing Accounts...</p>
                </div>
            ) : (
                <>
                    <AccountsSection
                        title="Mobile Money Accounts"
                        subtitle="Settlements to mobile money wallets."
                        icon={<Smartphone size={18} />}
                        accounts={momoAccounts}
                        emptyText="No mobile money accounts yet."
                        togglingId={togglingId}
                        onToggle={handleToggleActive}
                    />
                    <AccountsSection
                        title="Bank Accounts"
                        subtitle="Settlements to bank accounts."
                        icon={<Landmark size={18} />}
                        accounts={bankAccounts}
                        emptyText="No bank accounts yet."
                        togglingId={togglingId}
                        onToggle={handleToggleActive}
                    />
                </>
            )}

            {/* Add Account modal */}
            <AnimatePresence>
                {modalOpen && (
                    <motion.div
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="fixed inset-0 z-100 flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-md"
                        onClick={closeModal}
                    >
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0, y: 20 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.95, opacity: 0, y: 20 }}
                            className="bg-white border border-white p-8 rounded-[2.5rem] w-full max-w-lg shadow-2xl relative"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                onClick={closeModal}
                                className="absolute top-8 right-8 text-slate-300 hover:text-slate-900 transition-colors"
                            >
                                <X size={18} />
                            </button>

                            <div className="mb-6">
                                <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">
                                    Add Payment Account
                                </h2>
                                <p className="text-xs text-slate-400">
                                    Register a settlement destination for split payments.
                                </p>
                            </div>

                            <form onSubmit={handleSubmit} className="space-y-5">
                                {/* Channel switch */}
                                <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-1.5">
                                    {CHANNELS.map((c) => (
                                        <button
                                            key={c.value}
                                            type="button"
                                            onClick={() => switchChannel(c.value)}
                                            className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                                                channel === c.value
                                                    ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100'
                                                    : 'text-slate-400 hover:text-slate-600'
                                            }`}
                                        >
                                            {c.icon}
                                            {c.label}
                                        </button>
                                    ))}
                                </div>

                                <div className="space-y-1.5">
                                    <label className={labelClass}>Business Name</label>
                                    <input
                                        required
                                        value={form.businessName}
                                        onChange={(e) => updateForm({ businessName: e.target.value })}
                                        placeholder="e.g. Association Dues Account"
                                        className={inputClass}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className={labelClass}>Description (optional)</label>
                                    <input
                                        value={form.description}
                                        onChange={(e) => updateForm({ description: e.target.value })}
                                        placeholder="e.g. Primary settlement account"
                                        className={inputClass}
                                    />
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label className={labelClass}>
                                            {channel === 'bank' ? 'Bank' : 'Mobile Money Network'}
                                        </label>
                                        <select
                                            required
                                            value={form.settlementBank}
                                            onChange={(e) => updateForm({ settlementBank: e.target.value })}
                                            disabled={banksLoading}
                                            className={`${inputClass} appearance-none cursor-pointer disabled:opacity-50`}
                                        >
                                            <option value="">
                                                {banksLoading
                                                    ? 'Loading…'
                                                    : channel === 'bank' ? 'Select bank' : 'Select network'}
                                            </option>
                                            {banks.map((b) => (
                                                <option key={b.code} value={b.code}>{b.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className={labelClass}>
                                            {channel === 'bank' ? 'Account Number' : 'Wallet Number'}
                                        </label>
                                        <input
                                            required
                                            value={form.accountNumber}
                                            onChange={(e) => updateForm({ accountNumber: e.target.value })}
                                            placeholder={channel === 'bank' ? 'e.g. 1441000000000' : 'e.g. 0551234567'}
                                            className={inputClass}
                                        />
                                    </div>
                                </div>

                                {resolving ? (
                                    <span className="flex items-center gap-2 text-xs font-bold text-slate-500">
                                        <Loader2 size={14} className="animate-spin" />
                                        Confirming account name…
                                    </span>
                                ) : resolvedName ? (
                                    <span className="flex items-center gap-2 text-xs font-bold text-emerald-600">
                                        <CheckCircle2 size={16} />
                                        Settles to &ldquo;{resolvedName}&rdquo;
                                    </span>
                                ) : resolveError ? (
                                    <span className="flex items-center gap-2 text-xs font-bold text-rose-500">
                                        <ShieldAlert size={16} />
                                        {resolveError}
                                    </span>
                                ) : (
                                    <span className="block text-xs font-medium text-slate-400">
                                        The account name is confirmed automatically once the number is entered.
                                    </span>
                                )}

                                <div className="flex items-center pt-2 border-t border-slate-100">
                                    <button
                                        type="submit"
                                        disabled={!resolvedName || submitting}
                                        className="ml-auto flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                        {submitting ? <Loader2 size={14} className="animate-spin" /> : <PlusCircle size={14} />}
                                        Create Account
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
