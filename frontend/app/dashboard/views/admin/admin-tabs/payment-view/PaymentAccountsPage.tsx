"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Banknote,
    CheckCircle2,
    ChevronRight,
    Landmark,
    Loader2,
    Pencil,
    PlusCircle,
    ShieldCheck,
    ShieldAlert,
    Smartphone,
    Power,
    X,
} from 'lucide-react';
import { logger } from '@/utils/logger';
import { useAuth } from '@/context/AuthContext';
import { isAdmin } from '@/utils/permissions';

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

export default function PaymentAccountsPage() {
    const { user } = useAuth();
    const router = useRouter();
    // payment-accounts.view holders (e.g. the President) get a read-only
    // page: creating accounts and toggling their status stay admin-only, and
    // the backend enforces the same on POST/PATCH.
    const canManage = isAdmin(user);

    const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
    const [loading, setLoading] = useState(true);
    const [togglingId, setTogglingId] = useState<string | null>(null);
    const [modalOpen, setModalOpen] = useState(false);
    // The modal doubles as the edit form: null = creating, otherwise the
    // account being edited.
    const [editing, setEditing] = useState<PaymentAccount | null>(null);
    // Settlement details stay read-only in edit mode until explicitly
    // unlocked, so a routine rename can't accidentally repoint the money.
    const [changeSettlement, setChangeSettlement] = useState(false);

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

    // Auto-resolve via the Paystack bank-resolve API (proxied by the backend,
    // which holds the secret key): once a channel and a plausible number are
    // in place, confirm the account name without an explicit button press.
    // Debounced so we don't hit the resolver on every keystroke; aborted when
    // the inputs change under it.
    useEffect(() => {
        if (!modalOpen || !form.settlementBank) return;
        if (form.accountNumber.replace(/\D/g, '').length < 10) return;

        const controller = new AbortController();
        const timer = setTimeout(async () => {
            setResolving(true);
            try {
                const query = new URLSearchParams({
                    account_number: form.accountNumber,
                    bank_code: form.settlementBank,
                });
                const res = await fetch(
                    `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts/resolve?${query.toString()}`,
                    { credentials: 'include', signal: controller.signal },
                );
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
        setEditing(null);
        setChangeSettlement(false);
        setResolvedName(null);
        setResolveError(null);
        setChannel('mobile_money');
        setModalOpen(true);
    };

    const openEdit = (account: PaymentAccount) => {
        // Settlement fields start empty: they're only sent when the admin
        // unlocks them and a fresh resolve confirms the new destination.
        setForm({
            businessName: account.businessName,
            description: account.description ?? '',
            settlementBank: '',
            accountNumber: '',
        });
        setEditing(account);
        setChangeSettlement(false);
        setResolvedName(null);
        setResolveError(null);
        setChannel('mobile_money');
        setModalOpen(true);
    };

    const toggleChangeSettlement = (next: boolean) => {
        setChangeSettlement(next);
        setChannel('mobile_money');
        updateForm({ settlementBank: '', accountNumber: '' });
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
        const sendingSettlement = !editing || changeSettlement;
        if (sendingSettlement && !resolvedName) {
            toast.error('Wait for the account name to be confirmed first');
            return;
        }
        const bank = banks.find((b) => b.code === form.settlementBank);
        const settlementFields = sendingSettlement
            ? {
                settlementBank: form.settlementBank,
                bankName: bank?.name ?? form.settlementBank,
                accountNumber: form.accountNumber,
            }
            : {};
        setSubmitting(true);
        try {
            const res = await fetch(
                `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts${editing ? `/${editing.id}` : ''}`,
                {
                    method: editing ? 'PATCH' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        businessName: form.businessName,
                        // On create an empty description is simply omitted; on
                        // edit it's sent so clearing the field clears the value.
                        description: editing ? form.description : form.description || undefined,
                        ...settlementFields,
                    }),
                },
            );
            if (!res.ok) throw await errorFromResponse(res);
            toast.success(editing ? 'Payment account updated' : 'Payment account created');
            setModalOpen(false);
            fetchAccounts();
        } catch (err) {
            logger.error(editing ? 'Payment Accounts Update Error:' : 'Payment Accounts Create Error:', err);
            toast.error(
                err instanceof Error
                    ? err.message
                    : `Failed to ${editing ? 'update' : 'create'} payment account`,
            );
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
        'w-full bg-panel border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all';
    const labelClass =
        'text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-0.5';

    return (
        <div className="space-y-5">
            {/* Accounts list */}
            <div className="bg-card rounded-md border border-line overflow-hidden">
                <div className="flex items-center justify-between px-6 py-6 border-b border-line-soft">
                    <div>
                        <h2 className="font-display text-2xl font-bold text-ink">
                            Payment Accounts
                        </h2>
                        <p className="text-sm text-ink-muted mt-1.5">
                            Settlement destinations for split payments.
                        </p>
                    </div>
                    {canManage && (
                        <button
                            onClick={openModal}
                            className="flex items-center gap-2 px-5 py-2.5 bg-navy-950 text-ink-inverse rounded-md text-[13px] font-bold hover:bg-navy-900 transition-all active:scale-95"
                        >
                            <PlusCircle size={14} />
                            Add Account
                        </button>
                    )}
                </div>
                <table className="w-full text-left">
                    <thead>
                    <tr className="bg-panel-alt text-[11px] font-bold text-ink-faint uppercase tracking-wider">
                        <th className="px-6 py-3.5">Business</th>
                        <th className="px-6 py-3.5">Settlement Account</th>
                        <th className="px-6 py-3.5">Status</th>
                        <th className="px-6 py-3.5 text-right">Action</th>
                    </tr>
                    </thead>
                    <tbody>
                    {loading ? (
                        <tr>
                            <td colSpan={4} className="text-center py-24">
                                <Loader2 className="animate-spin mx-auto mb-4 text-ink-faint" size={28} />
                                <p className="text-[13px] font-semibold text-ink-muted">Synchronizing accounts…</p>
                            </td>
                        </tr>
                    ) : accounts.length > 0 ? (
                        accounts.map((account) => (
                            <tr
                                key={account.id}
                                onClick={() => router.push(`/dashboard/payment/payment-accounts/${account.id}`)}
                                className="border-t border-line-soft hover:bg-panel-alt/60 transition-colors group cursor-pointer"
                            >
                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className="h-9 w-9 bg-panel-alt rounded-md flex items-center justify-center text-ink-faint shrink-0">
                                            <Banknote size={16} />
                                        </div>
                                        <div>
                                            <p className="text-sm font-semibold text-ink">{account.businessName}</p>
                                            {account.description && (
                                                <p className="text-xs text-ink-faint mt-0.5">{account.description}</p>
                                            )}
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <p className="text-[13px] text-ink">{account.bankName}</p>
                                    <p className="text-xs text-ink-faint mt-0.5">
                                        {maskAccountNumber(account.accountNumber)} &middot; {account.accountName}
                                    </p>
                                </td>
                                <td className="px-6 py-4">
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
                                </td>
                                <td className="px-6 py-4 text-right">
                                    <div className="flex items-center justify-end gap-2">
                                        {canManage ? (
                                            <>
                                            <button
                                                onClick={(e) => {
                                                    // The row itself navigates to the detail page.
                                                    e.stopPropagation();
                                                    openEdit(account);
                                                }}
                                                className="p-2.5 border border-line rounded-md text-ink-faint hover:text-ink hover:border-navy-900 transition-all"
                                                title="Edit account"
                                            >
                                                <Pencil size={18} />
                                            </button>
                                            <button
                                                onClick={(e) => {
                                                    // The row itself navigates to the detail page.
                                                    e.stopPropagation();
                                                    handleToggleActive(account);
                                                }}
                                                disabled={togglingId === account.id}
                                                className="p-2.5 border border-line rounded-md text-ink-faint hover:text-ink hover:border-navy-900 transition-all disabled:opacity-40"
                                                title={account.isActive ? 'Deactivate' : 'Activate'}
                                            >
                                                {togglingId === account.id ? (
                                                    <Loader2 size={18} className="animate-spin" />
                                                ) : (
                                                    <Power size={18} />
                                                )}
                                            </button>
                                            </>
                                        ) : (
                                            <span className="text-xs text-ink-faint">View only</span>
                                        )}
                                        <ChevronRight size={16} className="text-ink-faint group-hover:text-ink transition-colors" />
                                    </div>
                                </td>
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={4} className="text-center py-20 text-ink-muted">
                                <div className="bg-panel-alt w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <Banknote size={24} className="text-ink-faint" />
                                </div>
                                <p className="font-bold text-sm text-ink">No payment accounts yet.</p>
                                <p className="text-xs">
                                    {canManage
                                        ? <>Use &ldquo;Add Account&rdquo; to register a settlement destination.</>
                                        : 'An admin can register a settlement destination.'}
                                </p>
                            </td>
                        </tr>
                    )}
                    </tbody>
                </table>
            </div>

            {/* Add Account modal */}
            <AnimatePresence>
                {modalOpen && (
                    <motion.div
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="fixed inset-0 z-100 flex items-center justify-center p-6 bg-navy-950/40 backdrop-blur-md"
                        onClick={closeModal}
                    >
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0, y: 20 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.95, opacity: 0, y: 20 }}
                            className="bg-card border border-line p-8 rounded-md w-full max-w-lg shadow-2xl relative"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                onClick={closeModal}
                                className="absolute top-8 right-8 text-ink-faint hover:text-ink transition-colors"
                            >
                                <X size={18} />
                            </button>

                            <div className="mb-6">
                                <h2 className="font-display text-lg font-bold text-ink">
                                    {editing ? 'Edit Payment Account' : 'Add Payment Account'}
                                </h2>
                                <p className="text-sm text-ink-muted mt-1">
                                    {editing
                                        ? 'Update the account details or repoint its settlement destination.'
                                        : 'Register a settlement destination for split payments.'}
                                </p>
                            </div>

                            <form onSubmit={handleSubmit} className="space-y-5">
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

                                {editing && !changeSettlement ? (
                                    /* Locked settlement summary: repointing the
                                       money is a deliberate, separate unlock. */
                                    <div className="flex items-center justify-between gap-4 bg-panel-alt border border-line rounded-md px-4 py-3.5">
                                        <div>
                                            <p className="text-[11px] font-bold uppercase text-ink-faint tracking-wider">
                                                Settlement Account
                                            </p>
                                            <p className="text-[13px] text-ink mt-1">
                                                {editing.bankName} &middot; {maskAccountNumber(editing.accountNumber)} &middot; {editing.accountName}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => toggleChangeSettlement(true)}
                                            className="shrink-0 px-3.5 py-2 border border-line rounded-md text-xs font-bold text-ink-muted hover:text-ink hover:border-navy-900 transition-all"
                                        >
                                            Change
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        {editing && (
                                            <div className="flex items-center justify-between gap-4">
                                                <p className="text-xs font-medium text-ink-faint">
                                                    Replacing {editing.bankName} &middot; {maskAccountNumber(editing.accountNumber)}. The new account must be confirmed before saving.
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() => toggleChangeSettlement(false)}
                                                    className="shrink-0 text-xs font-bold text-ink-muted hover:text-ink transition-colors"
                                                >
                                                    Keep current
                                                </button>
                                            </div>
                                        )}

                                        {/* Channel switch */}
                                        <div className="grid grid-cols-2 gap-2 bg-panel-alt border border-line rounded-md p-1.5">
                                            {CHANNELS.map((c) => (
                                                <button
                                                    key={c.value}
                                                    type="button"
                                                    onClick={() => switchChannel(c.value)}
                                                    className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded text-[13px] font-bold transition-all ${
                                                        channel === c.value
                                                            ? 'bg-navy-950 text-ink-inverse'
                                                            : 'text-ink-faint hover:text-ink'
                                                    }`}
                                                >
                                                    {c.icon}
                                                    {c.label}
                                                </button>
                                            ))}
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
                                            <span className="flex items-center gap-2 text-xs font-bold text-ink-muted">
                                                <Loader2 size={14} className="animate-spin" />
                                                Confirming account name…
                                            </span>
                                        ) : resolvedName ? (
                                            <span className="flex items-center gap-2 text-xs font-bold text-badge-green-text">
                                                <CheckCircle2 size={16} />
                                                Settles to &ldquo;{resolvedName}&rdquo;
                                            </span>
                                        ) : resolveError ? (
                                            <span className="flex items-center gap-2 text-xs font-bold text-danger">
                                                <ShieldAlert size={16} />
                                                {resolveError}
                                            </span>
                                        ) : (
                                            <span className="block text-xs font-medium text-ink-faint">
                                                The account name is confirmed automatically once the number is entered.
                                            </span>
                                        )}
                                    </>
                                )}

                                <div className="flex items-center pt-2 border-t border-line-soft">
                                    <button
                                        type="submit"
                                        disabled={submitting || ((!editing || changeSettlement) && !resolvedName)}
                                        className="ml-auto flex items-center gap-2 px-5 py-2.5 bg-navy-950 text-ink-inverse rounded-md text-[13px] font-bold hover:bg-navy-900 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                        {submitting
                                            ? <Loader2 size={14} className="animate-spin" />
                                            : editing ? <Pencil size={14} /> : <PlusCircle size={14} />}
                                        {editing ? 'Save Changes' : 'Create Account'}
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
