'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
    Award, Loader2, Plus, UserMinus, AlertTriangle, Inbox, History, Trash2,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { isAdmin, isPatron } from '@/utils/permissions';

// Executive appointments (patron/admin, plus positions granted
// executives.appoint — e.g. the President). Permissions live on POSITIONS —
// appointing someone to a position is what grants them access, and ending the
// term is what removes it. The "End all current terms" action below is the
// handover step: it is deliberately explicit, never happens as a side effect
// of activating a new academic year, and stays staff-only (hidden from
// permission-based appointers; the backend enforces the same).

interface Position {
    id: string;
    title: string;
    description?: string | null;
    permissions: string[];
}

interface ExecutiveTerm {
    id: string;
    startDate: string;
    endDate?: string | null;
    isCurrent: boolean;
    member: {
        id: string;
        firstName: string;
        lastName: string;
        otherNames?: string | null;
        indexNumber?: string | null;
        referenceNumber?: string | null;
    };
    position: Position;
}

const API = process.env.NEXT_PUBLIC_BACKEND_API_URL;

const memberName = (t: ExecutiveTerm) =>
    [t.member.firstName, t.member.otherNames, t.member.lastName].filter(Boolean).join(' ');
const memberIdent = (t: ExecutiveTerm) =>
    t.member.indexNumber || t.member.referenceNumber || '—';
const fmtDate = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export default function ExecutivesPage() {
    const { user } = useAuth();
    // Staff (admin/patron) vs. a permission-based appointer like the
    // President. Cosmetic — the backend re-checks on every call: only staff
    // may run the handover or touch terms of positions that themselves grant
    // executives.appoint.
    const isStaff = isAdmin(user) || isPatron(user);
    const isAppointerPosition = (p: Position) => p.permissions.includes('executives.appoint');

    const [terms, setTerms] = useState<ExecutiveTerm[]>([]);
    const [positions, setPositions] = useState<Position[]>([]);
    const [loading, setLoading] = useState(true);
    const [showPast, setShowPast] = useState(false);

    // Appoint form
    const [identifier, setIdentifier] = useState('');
    const [positionId, setPositionId] = useState('');
    const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [linkedinUrl, setLinkedinUrl] = useState('');
    const [xUrl, setXUrl] = useState('');
    const [appointing, setAppointing] = useState(false);

    // Per-row end-term + global handover confirm state
    const [endingId, setEndingId] = useState<string | null>(null);
    const [confirmHandover, setConfirmHandover] = useState(false);
    const [handoverLoading, setHandoverLoading] = useState(false);

    // Past-term deletion: two-step inline confirm, then in-flight id
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const fetchAll = useCallback(async () => {
        try {
            const [execRes, posRes] = await Promise.all([
                fetch(`${API}/executives`, { credentials: 'include' }),
                fetch(`${API}/positions`, { credentials: 'include' }),
            ]);
            if (!execRes.ok || !posRes.ok) throw new Error('Failed to load executives');
            setTerms(await execRes.json());
            setPositions(await posRes.json());
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Network error loading executives');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => { void fetchAll(); }, 0);
        return () => clearTimeout(timer);
    }, [fetchAll]);

    const current = terms.filter((t) => t.isCurrent);
    const past = terms.filter((t) => !t.isCurrent);

    const appoint = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!identifier.trim() || !positionId) return;
        setAppointing(true);
        try {
            const res = await fetch(`${API}/executives`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    memberIdentifier: identifier.trim(),
                    positionId,
                    startDate: new Date(startDate).toISOString(),
                    isCurrent: true,
                    ...(linkedinUrl.trim() && { linkedinUrl: linkedinUrl.trim() }),
                    ...(xUrl.trim() && { xUrl: xUrl.trim() }),
                }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as { message?: string } | null;
                throw new Error(data?.message || `Error ${res.status}`);
            }
            toast.success('Executive appointed');
            setIdentifier('');
            setPositionId('');
            setLinkedinUrl('');
            setXUrl('');
            await fetchAll();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Appointment failed');
        } finally {
            setAppointing(false);
        }
    };

    // End ONE term: keeps the row as history (isCurrent=false, endDate=now).
    const endTerm = async (term: ExecutiveTerm) => {
        setEndingId(term.id);
        try {
            const res = await fetch(`${API}/executives/${encodeURIComponent(memberIdent(term))}`, {
                method: 'PATCH',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ isCurrent: false, endDate: new Date().toISOString() }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as { message?: string } | null;
                throw new Error(data?.message || `Error ${res.status}`);
            }
            toast.success(`Ended ${term.position.title} term for ${memberName(term)}`);
            await fetchAll();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to end term');
        } finally {
            setEndingId(null);
        }
    };

    // Delete ONE past term permanently (removes it from the public archive
    // too). Addressed by the term's own id — a member identifier would
    // resolve to their latest term, not this one.
    const deleteTerm = async (term: ExecutiveTerm) => {
        setDeletingId(term.id);
        try {
            const res = await fetch(`${API}/executives/${term.id}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as { message?: string } | null;
                throw new Error(data?.message || `Error ${res.status}`);
            }
            toast.success(`Deleted past ${term.position.title} term of ${memberName(term)}`);
            await fetchAll();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to delete term');
        } finally {
            setDeletingId(null);
            setConfirmDeleteId(null);
        }
    };

    const endAllTerms = async () => {
        setHandoverLoading(true);
        try {
            const res = await fetch(`${API}/executives/end-current-terms`, {
                method: 'POST',
                credentials: 'include',
            });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as { message?: string } | null;
                throw new Error(data?.message || `Error ${res.status}`);
            }
            const { ended } = await res.json() as { ended: number };
            toast.success(`Handover: ended ${ended} executive term${ended === 1 ? '' : 's'}`);
            setConfirmHandover(false);
            await fetchAll();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Handover failed');
        } finally {
            setHandoverLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="text-center py-24">
                <Loader2 className="animate-spin mx-auto mb-4 text-ink-faint" size={28} />
                <p className="text-[13px] font-semibold text-ink-muted">Loading executives…</p>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <div className="flex items-center gap-3">
                <div className="h-11 w-11 bg-navy-950 rounded-md flex items-center justify-center text-amber-accent shrink-0">
                    <Award size={20} />
                </div>
                <div>
                    <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Executives</h1>
                    <p className="text-[13px] text-ink-muted mt-0.5">
                        Appointments grant the position&apos;s permissions; ending a term removes them automatically.
                    </p>
                </div>
            </div>

            {/* Appoint */}
            <form onSubmit={appoint} className="bg-card border border-line rounded-md p-6">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-ink-faint mb-4">Appoint executive</h2>
                <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto_auto] items-end">
                    <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Member index / reference no.</span>
                        <input
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
                            placeholder="e.g. UEB0912321"
                            required
                            className="mt-1.5 w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all"
                        />
                    </label>
                    <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Position</span>
                        <select
                            value={positionId}
                            onChange={(e) => setPositionId(e.target.value)}
                            required
                            className="mt-1.5 w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all appearance-none cursor-pointer"
                        >
                            <option value="">Select position…</option>
                            {positions.map((p) => (
                                <option key={p.id} value={p.id} disabled={!isStaff && isAppointerPosition(p)}>
                                    {p.title}
                                    {p.permissions.length === 0 ? ' (display-only)' : ''}
                                    {!isStaff && isAppointerPosition(p) ? ' (staff only — carries appointment power)' : ''}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">Start date</span>
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            required
                            className="mt-1.5 bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all"
                        />
                    </label>
                    <button
                        type="submit"
                        disabled={appointing}
                        className="flex items-center gap-2 bg-navy-950 border border-navy-950 rounded-md px-5 py-2.5 text-[13px] font-semibold text-ink-inverse hover:bg-navy-900 transition-all active:scale-95 disabled:opacity-50"
                    >
                        {appointing ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                        Appoint
                    </button>
                </div>
                {/* Public-card social links (optional) */}
                <div className="grid gap-4 md:grid-cols-2 mt-4">
                    <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">LinkedIn URL (optional)</span>
                        <input
                            type="url"
                            value={linkedinUrl}
                            onChange={(e) => setLinkedinUrl(e.target.value)}
                            placeholder="https://www.linkedin.com/in/…"
                            className="mt-1.5 w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all"
                        />
                    </label>
                    <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">X (Twitter) URL (optional)</span>
                        <input
                            type="url"
                            value={xUrl}
                            onChange={(e) => setXUrl(e.target.value)}
                            placeholder="https://x.com/…"
                            className="mt-1.5 w-full bg-card border border-line rounded-md px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-navy-900 transition-all"
                        />
                    </label>
                </div>
                {positionId && (
                    <p className="mt-3 text-xs text-ink-muted">
                        Grants:{' '}
                        {positions.find((p) => p.id === positionId)?.permissions.join(', ') || 'no permissions (display-only)'}
                    </p>
                )}
            </form>

            {/* Current executives */}
            <div className="bg-card border border-line rounded-md overflow-hidden">
                <div className="px-6 py-4 border-b border-line-soft flex items-center justify-between">
                    <h2 className="text-[11px] font-bold uppercase tracking-wider text-ink-faint">
                        Current executives ({current.length})
                    </h2>
                </div>
                {current.length === 0 ? (
                    <div className="flex flex-col items-center py-16 text-ink-muted">
                        <div className="bg-panel-alt w-16 h-16 rounded-full flex items-center justify-center mb-4">
                            <Inbox size={24} className="text-ink-faint" />
                        </div>
                        <p className="font-bold text-sm text-ink">No current executive terms.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-panel-alt text-[11px] font-bold text-ink-faint uppercase tracking-wider">
                                    <th className="px-6 py-3.5">Member</th>
                                    <th className="px-6 py-3.5">Identifier</th>
                                    <th className="px-6 py-3.5">Position</th>
                                    <th className="px-6 py-3.5">Since</th>
                                    <th className="px-6 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {current.map((t) => (
                                    <tr key={t.id} className="border-t border-line-soft hover:bg-panel-alt/60 transition-colors">
                                        <td className="px-6 py-4 text-sm font-semibold text-ink">{memberName(t)}</td>
                                        <td className="px-6 py-4 text-[13px] uppercase text-ink-muted">{memberIdent(t)}</td>
                                        <td className="px-6 py-4">
                                            <span className="inline-flex items-center gap-1.5 rounded bg-badge-amber-bg px-2.5 py-1 text-[11px] font-bold uppercase text-badge-amber-text">
                                                <Award size={12} /> {t.position.title}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-[13px] text-ink-muted">{fmtDate(t.startDate)}</td>
                                        <td className="px-6 py-4 text-right">
                                            <button
                                                onClick={() => void endTerm(t)}
                                                disabled={endingId === t.id || (!isStaff && isAppointerPosition(t.position))}
                                                title={!isStaff && isAppointerPosition(t.position)
                                                    ? 'Only an admin or patron can end this term — the position carries appointment power.'
                                                    : undefined}
                                                className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-2 text-xs font-semibold text-ink-muted hover:border-danger hover:text-danger transition-all disabled:opacity-50"
                                            >
                                                {endingId === t.id
                                                    ? <Loader2 size={12} className="animate-spin" />
                                                    : <UserMinus size={12} />}
                                                End term
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Handover — staff only; the backend keeps this @Roles(ADMIN, PATRON) */}
            {isStaff && (
            <div className="bg-card border border-line border-l-4 border-l-amber-accent rounded-md p-6">
                <div className="flex items-start gap-3">
                    <AlertTriangle className="text-badge-amber-text shrink-0 mt-0.5" size={20} />
                    <div className="flex-1">
                        <h2 className="font-display text-lg font-bold text-ink">Handover: end all current terms</h2>
                        <p className="mt-1 text-[13px] text-ink-muted">
                            Ends every current executive term at once — access drops immediately for all of them.
                            Activating a new academic year does <strong>not</strong> do this automatically;
                            handover is always this explicit action, taken when the new executives are actually elected.
                            Afterwards, appoint the new slate above.
                        </p>
                        {!confirmHandover ? (
                            <button
                                onClick={() => setConfirmHandover(true)}
                                disabled={current.length === 0}
                                className="mt-4 bg-navy-950 border border-navy-950 rounded-md px-5 py-2.5 text-[13px] font-semibold text-ink-inverse hover:bg-navy-900 transition-all active:scale-95 disabled:opacity-40"
                            >
                                End all {current.length} current term{current.length === 1 ? '' : 's'}…
                            </button>
                        ) : (
                            <div className="mt-4 flex items-center gap-3">
                                <span className="text-[13px] font-semibold text-ink">
                                    This ends {current.length} term{current.length === 1 ? '' : 's'}. Are you sure?
                                </span>
                                <button
                                    onClick={() => void endAllTerms()}
                                    disabled={handoverLoading}
                                    className="bg-danger rounded-md px-4 py-2 text-[13px] font-bold text-white hover:opacity-90 transition-all disabled:opacity-50"
                                >
                                    {handoverLoading ? <Loader2 size={14} className="animate-spin inline" /> : null}
                                    {' '}Yes, end all terms
                                </button>
                                <button
                                    onClick={() => setConfirmHandover(false)}
                                    disabled={handoverLoading}
                                    className="bg-card border border-line rounded-md px-4 py-2 text-[13px] font-semibold text-ink-muted hover:border-navy-900 hover:text-ink transition-all"
                                >
                                    Cancel
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
            )}

            {/* Past terms */}
            <div className="bg-card border border-line rounded-md overflow-hidden">
                <button
                    onClick={() => setShowPast((v) => !v)}
                    className="w-full px-6 py-4 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-ink-faint hover:text-ink transition-colors"
                >
                    <History size={14} /> Past terms ({past.length}) {showPast ? '▾' : '▸'}
                </button>
                {showPast && past.length > 0 && (
                    <div className="overflow-x-auto border-t border-line-soft">
                        <table className="w-full text-left">
                            <tbody>
                                {past.map((t) => (
                                    <tr key={t.id} className="border-t border-line-soft first:border-t-0 text-[13px] text-ink-muted">
                                        <td className="px-6 py-3">{memberName(t)}</td>
                                        <td className="px-6 py-3">{t.position.title}</td>
                                        <td className="px-6 py-3">{fmtDate(t.startDate)} – {fmtDate(t.endDate)}</td>
                                        <td className="px-6 py-3 text-right whitespace-nowrap">
                                            {confirmDeleteId === t.id ? (
                                                <span className="inline-flex items-center gap-2">
                                                    <span className="text-xs font-semibold text-ink">Delete permanently?</span>
                                                    <button
                                                        onClick={() => void deleteTerm(t)}
                                                        disabled={deletingId === t.id}
                                                        className="rounded-md bg-danger px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 transition-all disabled:opacity-50"
                                                    >
                                                        {deletingId === t.id
                                                            ? <Loader2 size={12} className="animate-spin inline" />
                                                            : 'Yes, delete'}
                                                    </button>
                                                    <button
                                                        onClick={() => setConfirmDeleteId(null)}
                                                        disabled={deletingId === t.id}
                                                        className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink transition-all"
                                                    >
                                                        Cancel
                                                    </button>
                                                </span>
                                            ) : (
                                                <button
                                                    onClick={() => setConfirmDeleteId(t.id)}
                                                    disabled={!isStaff && isAppointerPosition(t.position)}
                                                    title={!isStaff && isAppointerPosition(t.position)
                                                        ? 'Only an admin or patron can delete this term — the position carries appointment power.'
                                                        : 'Delete this past term permanently (removes it from the public archive)'}
                                                    className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-ink-muted hover:border-danger hover:text-danger transition-all disabled:opacity-50"
                                                >
                                                    <Trash2 size={12} /> Delete
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
