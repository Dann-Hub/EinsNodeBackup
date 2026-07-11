'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
    Users as UsersIcon, Search, Loader2, Trash2, Inbox, Award,
    ChevronLeft, ChevronRight, ArrowUp, ArrowDown, Link2, Link2Off, ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

// Admin-only account management. Role changes and deletion hit the
// admin-only /users API; the backend refuses self-demotion/self-deletion,
// and the UI disables those controls on your own row to match.

interface UserRow {
    id: string;
    email: string;
    userName: string | null;
    role: 'ADMIN' | 'PATRON' | 'MEMBER';
    memberId: string | null;
    photoUrl: string | null;
    createdAt: string;
    member: {
        id: string;
        firstName: string;
        lastName: string;
        indexNumber: string | null;
        referenceNumber: string | null;
        executiveTerms: { position: { title: string } }[];
    } | null;
}

interface UsersResponse {
    data: UserRow[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        counts: {
            all: number;
            admins: number;
            patrons: number;
            members: number;
            executives: number;
            unlinked: number;
        };
    };
}

type Tab = 'all' | 'admins' | 'patrons' | 'executives' | 'members' | 'unlinked';
type SortField = 'createdAt' | 'email' | 'userName' | 'role';

const API_BASE = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/users`;
const PAGE_SIZE = 15;

const TABS: { id: Tab; label: string; countKey: keyof UsersResponse['meta']['counts'] }[] = [
    { id: 'all', label: 'All', countKey: 'all' },
    { id: 'admins', label: 'Admins', countKey: 'admins' },
    { id: 'patrons', label: 'Patrons', countKey: 'patrons' },
    { id: 'executives', label: 'Executives', countKey: 'executives' },
    { id: 'members', label: 'Members', countKey: 'members' },
    { id: 'unlinked', label: 'Unlinked', countKey: 'unlinked' },
];

const ROLE_BADGE: Record<UserRow['role'], string> = {
    ADMIN: 'bg-red-50 text-red-700 border-red-200',
    PATRON: 'bg-purple-50 text-purple-700 border-purple-200',
    MEMBER: 'bg-slate-50 text-slate-600 border-slate-200',
};

const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default function UsersPage() {
    const { user: me } = useAuth();

    const [rows, setRows] = useState<UserRow[]>([]);
    const [meta, setMeta] = useState<UsersResponse['meta'] | null>(null);
    const [loading, setLoading] = useState(true);

    // Query state
    const [tab, setTab] = useState<Tab>('all');
    const [searchInput, setSearchInput] = useState('');
    const [search, setSearch] = useState('');
    const [linked, setLinked] = useState<'any' | 'linked' | 'unlinked'>('any');
    const [sortBy, setSortBy] = useState<SortField>('createdAt');
    const [order, setOrder] = useState<'asc' | 'desc'>('desc');
    const [page, setPage] = useState(1);

    // Row action state
    const [savingId, setSavingId] = useState<string | null>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

    // Debounce the search box into the actual query param
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(searchInput.trim());
            setPage(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const queryString = useMemo(() => {
        const params = new URLSearchParams({
            page: String(page),
            limit: String(PAGE_SIZE),
            tab,
            sortBy,
            order,
        });
        if (search) params.set('search', search);
        if (linked !== 'any') params.set('linked', linked);
        return params.toString();
    }, [page, tab, sortBy, order, search, linked]);

    const fetchUsers = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}?${queryString}`, { credentials: 'include' });
            if (!res.ok) throw new Error(`Error ${res.status}: failed to load users`);
            const body = (await res.json()) as UsersResponse;
            setRows(body.data);
            setMeta(body.meta);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Network error loading users');
        } finally {
            setLoading(false);
        }
    }, [queryString]);

    useEffect(() => {
        const timer = setTimeout(() => { void fetchUsers(); }, 0);
        return () => clearTimeout(timer);
    }, [fetchUsers]);

    const changeTab = (next: Tab) => {
        setTab(next);
        setPage(1);
        setConfirmDeleteId(null);
    };

    const toggleSort = (field: SortField) => {
        if (sortBy === field) {
            setOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortBy(field);
            setOrder(field === 'createdAt' ? 'desc' : 'asc');
        }
        setPage(1);
    };

    const changeRole = async (row: UserRow, role: UserRow['role']) => {
        setSavingId(row.id);
        try {
            const res = await fetch(`${API_BASE}/${row.id}`, {
                method: 'PATCH',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as { message?: string } | null;
                throw new Error(data?.message || `Error ${res.status}`);
            }
            toast.success(`${row.email} is now ${role}`);
            await fetchUsers();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Role change failed');
        } finally {
            setSavingId(null);
        }
    };

    const deleteUser = async (row: UserRow) => {
        setSavingId(row.id);
        try {
            const res = await fetch(`${API_BASE}/${row.id}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as { message?: string } | null;
                throw new Error(data?.message || `Error ${res.status}`);
            }
            toast.success(`Deleted account ${row.email}`);
            setConfirmDeleteId(null);
            await fetchUsers();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Delete failed');
        } finally {
            setSavingId(null);
        }
    };

    const sortIndicator = (field: SortField) =>
        sortBy === field ? (order === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : null;

    const headerButton = (field: SortField, label: string) => (
        <button
            onClick={() => toggleSort(field)}
            className={`inline-flex items-center gap-1 uppercase tracking-wider text-xs font-bold ${
                sortBy === field ? 'text-indigo-600' : 'text-slate-400 hover:text-slate-600'
            }`}
        >
            {label} {sortIndicator(field)}
        </button>
    );

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-400">
            <div className="flex items-center gap-3">
                <UsersIcon className="text-indigo-600" size={28} />
                <div>
                    <h1 className="text-3xl font-extrabold text-[#091530] tracking-tight">User Accounts</h1>
                    <p className="text-slate-500 text-sm">
                        Login accounts and their access level. Executive access comes from positions — manage that on the Executives page.
                    </p>
                </div>
            </div>

            {/* Quick tabs */}
            <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl w-fit">
                {TABS.map((t) => (
                    <button
                        key={t.id}
                        onClick={() => changeTab(t.id)}
                        className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${
                            tab === t.id
                                ? 'bg-white text-indigo-600 shadow-sm'
                                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'
                        }`}
                    >
                        {t.label}
                        <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                            tab === t.id ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-200 text-slate-500'
                        }`}>
                            {meta?.counts[t.countKey] ?? '–'}
                        </span>
                    </button>
                ))}
            </div>

            {/* Search + filters */}
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Search email, name, or index number…"
                        className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                </div>
                <select
                    value={linked}
                    onChange={(e) => { setLinked(e.target.value as typeof linked); setPage(1); }}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                    <option value="any">Member link: any</option>
                    <option value="linked">Linked to a member</option>
                    <option value="unlinked">No member record</option>
                </select>
                {loading && <Loader2 size={18} className="animate-spin text-slate-400" />}
            </div>

            {/* Table */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                {rows.length === 0 && !loading ? (
                    <div className="flex flex-col items-center py-16 text-slate-400">
                        <Inbox size={32} />
                        <p className="mt-2 text-sm">No accounts match this view.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left border-b border-slate-100">
                                    <th className="px-6 py-3">{headerButton('userName', 'User')}</th>
                                    <th className="px-6 py-3">{headerButton('email', 'Email')}</th>
                                    <th className="px-6 py-3">{headerButton('role', 'Role')}</th>
                                    <th className="px-6 py-3 text-xs font-bold uppercase tracking-wider text-slate-400">Member record</th>
                                    <th className="px-6 py-3">{headerButton('createdAt', 'Joined')}</th>
                                    <th className="px-6 py-3 text-right text-xs font-bold uppercase tracking-wider text-slate-400">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => {
                                    const isSelf = row.id === me?.id;
                                    const positions = row.member?.executiveTerms.map((t) => t.position.title) ?? [];
                                    return (
                                        <tr key={row.id} className="border-b border-slate-50 hover:bg-slate-50/60 align-top">
                                            <td className="px-6 py-3">
                                                <div className="font-semibold text-slate-800">
                                                    {row.userName || '—'}
                                                    {isSelf && <span className="ml-2 text-[10px] font-black uppercase text-indigo-500">you</span>}
                                                </div>
                                                {positions.length > 0 && (
                                                    <div className="mt-1 flex flex-wrap gap-1">
                                                        {positions.map((p) => (
                                                            <span key={p} className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                                                                <Award size={10} /> {p}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-6 py-3 text-slate-500">{row.email}</td>
                                            <td className="px-6 py-3">
                                                <select
                                                    value={row.role}
                                                    disabled={isSelf || savingId === row.id}
                                                    onChange={(e) => void changeRole(row, e.target.value as UserRow['role'])}
                                                    title={isSelf ? 'You cannot change your own role' : 'Change role'}
                                                    className={`rounded-full border px-2.5 py-1 text-xs font-bold ${ROLE_BADGE[row.role]} disabled:opacity-60 disabled:cursor-not-allowed`}
                                                >
                                                    <option value="ADMIN">ADMIN</option>
                                                    <option value="PATRON">PATRON</option>
                                                    <option value="MEMBER">MEMBER</option>
                                                </select>
                                            </td>
                                            <td className="px-6 py-3">
                                                {row.member ? (
                                                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                                                        <Link2 size={13} className="text-emerald-500" />
                                                        {row.member.firstName} {row.member.lastName}
                                                        <span className="text-slate-400 text-xs">
                                                            ({row.member.indexNumber || row.member.referenceNumber || 'no ID'})
                                                        </span>
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1.5 text-slate-400">
                                                        <Link2Off size={13} /> not linked
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-6 py-3 text-slate-500">{fmtDate(row.createdAt)}</td>
                                            <td className="px-6 py-3 text-right">
                                                {confirmDeleteId === row.id ? (
                                                    <span className="inline-flex items-center gap-2">
                                                        <span className="text-xs font-semibold text-red-600">Delete account?</span>
                                                        <button
                                                            onClick={() => void deleteUser(row)}
                                                            disabled={savingId === row.id}
                                                            className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                                                        >
                                                            {savingId === row.id ? <Loader2 size={12} className="animate-spin" /> : 'Yes'}
                                                        </button>
                                                        <button
                                                            onClick={() => setConfirmDeleteId(null)}
                                                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-500 hover:bg-slate-50"
                                                        >
                                                            No
                                                        </button>
                                                    </span>
                                                ) : (
                                                    <button
                                                        onClick={() => setConfirmDeleteId(row.id)}
                                                        disabled={isSelf}
                                                        title={isSelf ? 'You cannot delete your own account' : 'Delete account'}
                                                        className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-red-300 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Pagination */}
                {meta && meta.totalPages > 0 && (
                    <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3 text-xs text-slate-500">
                        <span>
                            {meta.total} account{meta.total === 1 ? '' : 's'} · page {meta.page} of {Math.max(meta.totalPages, 1)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <button
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={page <= 1 || loading}
                                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
                            >
                                <ChevronLeft size={14} />
                            </button>
                            <button
                                onClick={() => setPage((p) => p + 1)}
                                disabled={loading || (meta ? page >= meta.totalPages : true)}
                                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
                            >
                                <ChevronRight size={14} />
                            </button>
                        </span>
                    </div>
                )}
            </div>

            <p className="flex items-center gap-1.5 text-xs text-slate-400">
                <ShieldAlert size={13} />
                Role changes take effect on the user&apos;s next request. You cannot change your own role or delete your own account.
            </p>
        </div>
    );
}
