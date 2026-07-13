'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import {
    Users as UsersIcon, Search, Loader2, Trash2, Inbox, Award,
    ChevronLeft, ChevronRight, ArrowUp, ArrowDown, Link2, Link2Off, ShieldAlert,
    UserPlus, Copy, X,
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
    ADMIN: 'bg-navy-950 text-ink-inverse border-navy-950',
    PATRON: 'bg-badge-blue-bg text-badge-blue-text border-line',
    MEMBER: 'bg-panel-alt text-ink-muted border-line',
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
    const [sortBy, setSortBy] = useState<SortField>('createdAt');
    const [order, setOrder] = useState<'asc' | 'desc'>('desc');
    const [page, setPage] = useState(1);

    // Row action state
    const [savingId, setSavingId] = useState<string | null>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

    // New staff account modal — patrons are staff advisors, not members,
    // so they're created here (no member record), never via registration.
    const [staffModalOpen, setStaffModalOpen] = useState(false);
    const [staffForm, setStaffForm] = useState({ userName: '', email: '', password: '', role: 'PATRON' as 'PATRON' | 'ADMIN' });
    const [staffSaving, setStaffSaving] = useState(false);
    const [issuedPassword, setIssuedPassword] = useState<string | null>(null);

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
        return params.toString();
    }, [page, tab, sortBy, order, search]);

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

    const closeStaffModal = () => {
        setStaffModalOpen(false);
        setStaffForm({ userName: '', email: '', password: '', role: 'PATRON' });
        setIssuedPassword(null);
    };

    const createStaff = async (e: React.FormEvent) => {
        e.preventDefault();
        setStaffSaving(true);
        try {
            const res = await fetch(API_BASE, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userName: staffForm.userName.trim(),
                    email: staffForm.email.trim(),
                    role: staffForm.role,
                    ...(staffForm.password ? { password: staffForm.password } : {}),
                }),
            });
            const body = await res.json().catch(() => null) as ({ generatedPassword?: string; message?: string | string[] } | null);
            if (!res.ok) {
                const msg = Array.isArray(body?.message) ? body.message.join('; ') : body?.message;
                throw new Error(msg || `Error ${res.status}`);
            }
            toast.success(`${staffForm.role} account created for ${staffForm.email}`);
            setIssuedPassword(body?.generatedPassword ?? null);
            if (!body?.generatedPassword) closeStaffModal();
            await fetchUsers();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Account creation failed');
        } finally {
            setStaffSaving(false);
        }
    };

    const sortIndicator = (field: SortField) =>
        sortBy === field ? (order === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : null;

    const headerButton = (field: SortField, label: string) => (
        <button
            onClick={() => toggleSort(field)}
            className={`inline-flex items-center gap-1 uppercase tracking-wider text-[11px] font-bold transition-colors ${
                sortBy === field ? 'text-ink' : 'text-ink-faint hover:text-ink'
            }`}
        >
            {label} {sortIndicator(field)}
        </button>
    );

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-400">
            <div className="flex items-center gap-3">
                <div className="h-11 w-11 bg-navy-950 rounded-md flex items-center justify-center text-amber-accent shrink-0">
                    <UsersIcon size={20} />
                </div>
                <div>
                    <h1 className="font-display text-3xl font-bold text-ink tracking-tight">User Accounts</h1>
                    <p className="text-[13px] text-ink-muted mt-0.5">
                        Login accounts and their access level. Executive access comes from positions — manage that on the Executives page.
                    </p>
                </div>
                <button
                    onClick={() => setStaffModalOpen(true)}
                    className="ml-auto flex items-center gap-2 bg-navy-950 border border-navy-950 rounded-md px-5 py-2.5 text-[13px] font-semibold text-ink-inverse hover:bg-navy-900 transition-all active:scale-95"
                >
                    <UserPlus size={15} /> New Staff Account
                </button>
            </div>

            {/* Quick tabs */}
            <div className="flex flex-wrap gap-1 bg-card border border-line p-1 rounded-md w-fit">
                {TABS.map((t) => (
                    <button
                        key={t.id}
                        onClick={() => changeTab(t.id)}
                        className={`flex items-center gap-2 px-4 py-2 rounded text-[11px] font-bold uppercase tracking-wider transition-all ${
                            tab === t.id
                                ? 'bg-navy-950 text-ink-inverse'
                                : 'text-ink-muted hover:bg-panel-alt hover:text-ink'
                        }`}
                    >
                        {t.label}
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            tab === t.id ? 'bg-navy-900 text-ink-inverse' : 'bg-panel-alt text-ink-faint'
                        }`}>
                            {meta?.counts[t.countKey] ?? '–'}
                        </span>
                    </button>
                ))}
            </div>

            {/* Search + filters */}
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
                    <input
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Search email, name, or index number…"
                        className="w-full bg-card border border-line rounded-md pl-9 pr-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all"
                    />
                </div>
                {loading && <Loader2 size={18} className="animate-spin text-ink-faint" />}
            </div>

            {/* Table */}
            <div className="bg-card border border-line rounded-md overflow-hidden">
                {rows.length === 0 && !loading ? (
                    <div className="flex flex-col items-center py-20 text-ink-muted">
                        <div className="bg-panel-alt w-16 h-16 rounded-full flex items-center justify-center mb-4">
                            <Inbox size={24} className="text-ink-faint" />
                        </div>
                        <p className="font-bold text-sm text-ink">No accounts match this view.</p>
                        <p className="text-xs mt-1">Adjust your search, filters, or tab.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-panel-alt">
                                    <th className="px-6 py-3.5">{headerButton('userName', 'User')}</th>
                                    <th className="px-6 py-3.5">{headerButton('email', 'Email')}</th>
                                    <th className="px-6 py-3.5">{headerButton('role', 'Role')}</th>
                                    <th className="px-6 py-3.5 text-[11px] font-bold uppercase tracking-wider text-ink-faint">Member record</th>
                                    <th className="px-6 py-3.5">{headerButton('createdAt', 'Joined')}</th>
                                    <th className="px-6 py-3.5 text-right text-[11px] font-bold uppercase tracking-wider text-ink-faint">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => {
                                    const isSelf = row.id === me?.id;
                                    const positions = row.member?.executiveTerms.map((t) => t.position.title) ?? [];
                                    return (
                                        <tr key={row.id} className="border-t border-line-soft hover:bg-panel-alt/60 transition-colors align-top">
                                            <td className="px-6 py-4">
                                                <div className="text-sm font-semibold text-ink">
                                                    {row.userName || '—'}
                                                    {isSelf && <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-badge-blue-text">you</span>}
                                                </div>
                                                {positions.length > 0 && (
                                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                                        {positions.map((p) => (
                                                            <span key={p} className="inline-flex items-center gap-1 rounded bg-badge-amber-bg px-2 py-0.5 text-[10px] font-bold uppercase text-badge-amber-text">
                                                                <Award size={10} /> {p}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 text-[13px] text-ink-muted">{row.email}</td>
                                            <td className="px-6 py-4">
                                                {row.member ? (
                                                    // Member-linked accounts can only ever be MEMBER —
                                                    // admin/patron are staff roles (created via POST /users)
                                                    <span
                                                        title="Member accounts cannot hold staff roles"
                                                        className={`inline-block rounded border px-2.5 py-1 text-[11px] font-bold uppercase ${ROLE_BADGE[row.role]}`}
                                                    >
                                                        {row.role}
                                                    </span>
                                                ) : (
                                                    <select
                                                        value={row.role}
                                                        disabled={isSelf || savingId === row.id}
                                                        onChange={(e) => void changeRole(row, e.target.value as UserRow['role'])}
                                                        title={isSelf ? 'You cannot change your own role' : 'Change role'}
                                                        className={`rounded border px-2.5 py-1 text-[11px] font-bold uppercase cursor-pointer ${ROLE_BADGE[row.role]} disabled:opacity-60 disabled:cursor-not-allowed`}
                                                    >
                                                        <option value="ADMIN">ADMIN</option>
                                                        <option value="PATRON">PATRON</option>
                                                        {/* legacy unlinked MEMBER accounts keep their current value visible */}
                                                        {row.role === 'MEMBER' && <option value="MEMBER">MEMBER</option>}
                                                    </select>
                                                )}
                                            </td>
                                            <td className="px-6 py-4">
                                                {row.member ? (
                                                    <span className="inline-flex items-center gap-1.5 text-[13px] text-ink">
                                                        <Link2 size={13} className="text-badge-green-text" />
                                                        {row.member.firstName} {row.member.lastName}
                                                        <span className="text-xs text-ink-faint">
                                                            ({row.member.indexNumber || row.member.referenceNumber || 'no ID'})
                                                        </span>
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-faint">
                                                        <Link2Off size={13} /> not linked
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 text-[13px] text-ink-muted">{fmtDate(row.createdAt)}</td>
                                            <td className="px-6 py-4 text-right">
                                                {confirmDeleteId === row.id ? (
                                                    <span className="inline-flex items-center gap-2">
                                                        <span className="text-xs font-semibold text-danger">Delete account?</span>
                                                        <button
                                                            onClick={() => void deleteUser(row)}
                                                            disabled={savingId === row.id}
                                                            className="rounded-md bg-danger px-2.5 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                                                        >
                                                            {savingId === row.id ? <Loader2 size={12} className="animate-spin" /> : 'Yes'}
                                                        </button>
                                                        <button
                                                            onClick={() => setConfirmDeleteId(null)}
                                                            className="rounded-md bg-card border border-line px-2.5 py-1 text-xs font-semibold text-ink-muted hover:border-navy-900 hover:text-ink"
                                                        >
                                                            No
                                                        </button>
                                                    </span>
                                                ) : (
                                                    <button
                                                        onClick={() => setConfirmDeleteId(row.id)}
                                                        disabled={isSelf}
                                                        title={isSelf ? 'You cannot delete your own account' : 'Delete account'}
                                                        className="rounded-md border border-line p-2 text-ink-faint hover:border-danger hover:text-danger transition-all disabled:opacity-40 disabled:cursor-not-allowed"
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
                    <div className="flex items-center justify-between border-t border-line-soft px-6 py-4">
                        <span className="text-[13px] text-ink-muted">
                            {meta.total} account{meta.total === 1 ? '' : 's'} · page {meta.page} of {Math.max(meta.totalPages, 1)}
                        </span>
                        <span className="inline-flex items-center gap-3">
                            <button
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={page <= 1 || loading}
                                className="px-4 py-2 bg-card border border-line rounded-md text-[13px] font-semibold text-ink-muted hover:border-navy-900 hover:text-ink transition-all disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1"
                            >
                                <ChevronLeft size={14} /> Prev
                            </button>
                            <button
                                onClick={() => setPage((p) => p + 1)}
                                disabled={loading || (meta ? page >= meta.totalPages : true)}
                                className="px-4 py-2 bg-navy-950 border border-navy-950 rounded-md text-[13px] font-semibold text-ink-inverse hover:bg-navy-900 transition-all disabled:bg-card disabled:border-line disabled:text-ink-faint disabled:cursor-not-allowed inline-flex items-center gap-1"
                            >
                                Next <ChevronRight size={14} />
                            </button>
                        </span>
                    </div>
                )}
            </div>

            {/* New staff account modal */}
            {staffModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                    <div className="bg-card border border-line rounded-md w-full max-w-md shadow-2xl">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-line-soft">
                            <h3 className="font-display text-lg font-bold text-ink">New Staff Account</h3>
                            <button onClick={closeStaffModal} className="text-ink-faint hover:text-ink transition-colors">
                                <X size={18} />
                            </button>
                        </div>
                        {issuedPassword ? (
                            <div className="p-6 space-y-4">
                                <p className="text-[13px] text-ink-muted">
                                    Account created. This generated password is shown <strong className="text-ink">only once</strong> — hand it to the staff member securely; they can change it after logging in.
                                </p>
                                <div className="flex items-center gap-2 bg-panel-alt border border-line rounded-md px-4 py-3">
                                    <code className="font-display text-sm font-bold text-ink flex-1 break-all select-text">{issuedPassword}</code>
                                    <button
                                        onClick={() => { void navigator.clipboard.writeText(issuedPassword); toast.success('Password copied'); }}
                                        className="p-2 border border-line rounded-md text-ink-faint hover:text-ink hover:border-navy-900 transition-all"
                                        title="Copy password"
                                    >
                                        <Copy size={14} />
                                    </button>
                                </div>
                                <button
                                    onClick={closeStaffModal}
                                    className="w-full bg-navy-950 border border-navy-950 rounded-md px-5 py-2.5 text-[13px] font-semibold text-ink-inverse hover:bg-navy-900 transition-all"
                                >
                                    Done — I&apos;ve saved the password
                                </button>
                            </div>
                        ) : (
                            <form onSubmit={createStaff} className="p-6 space-y-4">
                                <p className="text-xs text-ink-muted">
                                    Patrons are staff advisors, not members — this account has no member record. Member accounts always come from self-registration.
                                </p>
                                <label className="block">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Full name</span>
                                    <input
                                        value={staffForm.userName}
                                        onChange={(e) => setStaffForm({ ...staffForm, userName: e.target.value })}
                                        required
                                        placeholder="e.g. Dr. Kwabena Asante"
                                        className="mt-1.5 w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all"
                                    />
                                </label>
                                <label className="block">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Email</span>
                                    <input
                                        type="email"
                                        value={staffForm.email}
                                        onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                                        required
                                        placeholder="patron@school.edu"
                                        className="mt-1.5 w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all"
                                    />
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    <label className="block">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Role</span>
                                        <select
                                            value={staffForm.role}
                                            onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as 'PATRON' | 'ADMIN' })}
                                            className="mt-1.5 w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all appearance-none cursor-pointer"
                                        >
                                            <option value="PATRON">PATRON</option>
                                            <option value="ADMIN">ADMIN</option>
                                        </select>
                                    </label>
                                    <label className="block">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Password (optional)</span>
                                        <input
                                            type="password"
                                            value={staffForm.password}
                                            onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                                            placeholder="Blank = generate (min 8 chars)"
                                            minLength={staffForm.password ? 8 : undefined}
                                            className="mt-1.5 w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all"
                                        />
                                    </label>
                                </div>
                                <button
                                    type="submit"
                                    disabled={staffSaving}
                                    className="w-full flex items-center justify-center gap-2 bg-navy-950 border border-navy-950 rounded-md px-5 py-2.5 text-[13px] font-semibold text-ink-inverse hover:bg-navy-900 transition-all active:scale-95 disabled:opacity-50"
                                >
                                    {staffSaving ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />}
                                    Create account
                                </button>
                            </form>
                        )}
                    </div>
                </div>
            )}

            <p className="flex items-center gap-1.5 text-xs text-ink-faint">
                <ShieldAlert size={13} />
                Role changes take effect on the user&apos;s next request. You cannot change your own role or delete your own account.
            </p>
        </div>
    );
}
