"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
    Banknote,
    CheckCircle2,
    Loader2,
    PlusCircle,
    ShieldCheck,
    ShieldAlert,
    Power,
} from 'lucide-react';
import { logger } from '@/utils/logger';

interface Bank {
    name: string;
    code: string;
}

interface PaymentAccount {
    id: string;
    subaccountCode: string;
    businessName: string;
    description: string | null;
    bankName: string;
    accountNumber: string;
    accountName: string;
    percentageCharge: number;
    isActive: boolean;
    isVerified: boolean;
}

const initialForm = {
    businessName: '',
    description: '',
    settlementBank: '',
    accountNumber: '',
    percentageCharge: '',
};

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
    const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
    const [loading, setLoading] = useState(true);
    const [banks, setBanks] = useState<Bank[]>([]);
    const [form, setForm] = useState(initialForm);
    const [resolvedName, setResolvedName] = useState<string | null>(null);
    const [resolving, setResolving] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [togglingId, setTogglingId] = useState<string | null>(null);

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

    useEffect(() => {
        const fetchBanks = async () => {
            try {
                const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts/banks`, {
                    credentials: 'include',
                });
                if (!res.ok) throw await errorFromResponse(res);
                const data = await res.json();
                setBanks(data);
            } catch (err) {
                logger.error('Payment Accounts Bank List Error:', err);
                toast.error('Could not load mobile money networks');
            }
        };
        fetchBanks();
    }, []);

    const updateForm = (patch: Partial<typeof initialForm>) => {
        setForm((prev) => ({ ...prev, ...patch }));
        // Any change to the bank/account number invalidates the previous
        // resolve — the confirmed name must always match what's submitted.
        if (patch.settlementBank !== undefined || patch.accountNumber !== undefined) {
            setResolvedName(null);
        }
    };

    const handleResolve = async () => {
        if (!form.settlementBank || !form.accountNumber) {
            toast.error('Select a network and enter an account number first');
            return;
        }
        setResolving(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payment-accounts/resolve`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    accountNumber: form.accountNumber,
                    bankCode: form.settlementBank,
                }),
            });
            if (!res.ok) throw await errorFromResponse(res);
            const data = await res.json();
            setResolvedName(data.account_name);
            toast.success(`Account confirmed: ${data.account_name}`);
        } catch (err) {
            logger.error('Payment Accounts Resolve Error:', err);
            setResolvedName(null);
            toast.error('Could not resolve this account. Check the number and network.');
        } finally {
            setResolving(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!resolvedName) {
            toast.error('Resolve the account before creating this payment account');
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
                    percentageCharge: Number(form.percentageCharge),
                }),
            });
            if (!res.ok) throw await errorFromResponse(res);
            toast.success('Payment account created');
            setForm(initialForm);
            setResolvedName(null);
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

    return (
        <div className="p-0 space-y-6 bg-slate-50 min-h-screen">
            {/* Create Form */}
            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                    <div className="h-10 w-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                        <PlusCircle size={18} />
                    </div>
                    <div>
                        <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">
                            Create Payment Account
                        </h2>
                        <p className="text-xs text-slate-400">
                            Register a Ghana mobile money settlement destination for split payments.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">
                                Business Name
                            </label>
                            <input
                                required
                                value={form.businessName}
                                onChange={(e) => updateForm({ businessName: e.target.value })}
                                placeholder="e.g. Association Dues Account"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">
                                Description (optional)
                            </label>
                            <input
                                value={form.description}
                                onChange={(e) => updateForm({ description: e.target.value })}
                                placeholder="e.g. Primary settlement account"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">
                                Mobile Money Network
                            </label>
                            <select
                                required
                                value={form.settlementBank}
                                onChange={(e) => updateForm({ settlementBank: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold outline-none focus:ring-4 focus:ring-indigo-500/10 transition-all appearance-none cursor-pointer"
                            >
                                <option value="">Select network</option>
                                {banks.map((b) => (
                                    <option key={b.code} value={b.code}>{b.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">
                                Account Number
                            </label>
                            <input
                                required
                                value={form.accountNumber}
                                onChange={(e) => updateForm({ accountNumber: e.target.value })}
                                placeholder="e.g. 0551234567"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">
                                Percentage Charge
                            </label>
                            <input
                                required
                                type="number"
                                min={0}
                                max={100}
                                step="0.01"
                                value={form.percentageCharge}
                                onChange={(e) => updateForm({ percentageCharge: e.target.value })}
                                placeholder="e.g. 2"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-4 pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={handleResolve}
                            disabled={resolving || !form.settlementBank || !form.accountNumber}
                            className="flex items-center gap-2 px-5 py-2.5 bg-slate-800 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-900 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            {resolving ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                            Resolve Account
                        </button>

                        {resolvedName ? (
                            <span className="flex items-center gap-2 text-xs font-bold text-emerald-600">
                                <CheckCircle2 size={16} />
                                Confirm this is &ldquo;{resolvedName}&rdquo;?
                            </span>
                        ) : (
                            <span className="text-xs font-medium text-slate-400">
                                Resolve the account before you can create it.
                            </span>
                        )}

                        <button
                            type="submit"
                            disabled={!resolvedName || submitting}
                            className="ml-auto flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            {submitting ? <Loader2 size={14} className="animate-spin" /> : <PlusCircle size={14} />}
                            Create Payment Account
                        </button>
                    </div>
                </form>
            </div>

            {/* Table */}
            <div className="bg-white rounded-4xl border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                    <thead>
                    <tr className="bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                        <th className="px-8 py-5">Business</th>
                        <th className="px-6 py-5">Settlement Account</th>
                        <th className="px-6 py-5">Charge</th>
                        <th className="px-6 py-5">Status</th>
                        <th className="px-8 py-5 text-right">Action</th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                    {loading ? (
                        <tr>
                            <td colSpan={5} className="text-center py-24">
                                <Loader2 className="animate-spin mx-auto mb-4 text-indigo-600" size={32} />
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Synchronizing Accounts...</p>
                            </td>
                        </tr>
                    ) : accounts.length > 0 ? (
                        accounts.map((account) => (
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
                                    <span className="font-mono text-sm font-black text-slate-900">
                                        {account.percentageCharge}%
                                    </span>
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
                                        onClick={() => handleToggleActive(account)}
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
                        ))
                    ) : (
                        <tr>
                            <td colSpan={5} className="text-center py-20 text-slate-400">
                                <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <Banknote size={24} className="text-slate-200" />
                                </div>
                                <p className="font-bold text-sm text-slate-600">No payment accounts yet.</p>
                                <p className="text-xs">Create one above to start splitting settlements.</p>
                            </td>
                        </tr>
                    )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
