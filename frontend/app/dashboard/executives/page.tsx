'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
    Award, Loader2, Plus, UserMinus, AlertTriangle, Inbox, History,
} from 'lucide-react';

// Executive appointments (patron/admin only). Permissions live on POSITIONS —
// appointing someone to a position is what grants them access, and ending the
// term is what removes it. The "End all current terms" action below is the
// handover step: it is deliberately explicit and never happens as a side
// effect of activating a new academic year.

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
    const [terms, setTerms] = useState<ExecutiveTerm[]>([]);
    const [positions, setPositions] = useState<Position[]>([]);
    const [loading, setLoading] = useState(true);
    const [showPast, setShowPast] = useState(false);

    // Appoint form
    const [identifier, setIdentifier] = useState('');
    const [positionId, setPositionId] = useState('');
    const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [appointing, setAppointing] = useState(false);

    // Per-row end-term + global handover confirm state
    const [endingId, setEndingId] = useState<string | null>(null);
    const [confirmHandover, setConfirmHandover] = useState(false);
    const [handoverLoading, setHandoverLoading] = useState(false);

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
                }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as { message?: string } | null;
                throw new Error(data?.message || `Error ${res.status}`);
            }
            toast.success('Executive appointed');
            setIdentifier('');
            setPositionId('');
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
            <div className="flex items-center justify-center py-24 text-slate-400">
                <Loader2 className="animate-spin mr-2" size={20} /> Loading executives…
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <div className="flex items-center gap-3">
                <Award className="text-amber-500" size={28} />
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Executives</h1>
                    <p className="text-sm text-slate-500">
                        Appointments grant the position&apos;s permissions; ending a term removes them automatically.
                    </p>
                </div>
            </div>

            {/* Appoint */}
            <form onSubmit={appoint} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                <h2 className="text-sm font-black uppercase tracking-widest text-slate-400 mb-4">Appoint executive</h2>
                <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto_auto] items-end">
                    <label className="block">
                        <span className="text-xs font-semibold text-slate-600">Member index / reference no.</span>
                        <input
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            placeholder="e.g. UEB0912321"
                            required
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </label>
                    <label className="block">
                        <span className="text-xs font-semibold text-slate-600">Position</span>
                        <select
                            value={positionId}
                            onChange={(e) => setPositionId(e.target.value)}
                            required
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                            <option value="">Select position…</option>
                            {positions.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.title}{p.permissions.length === 0 ? ' (display-only)' : ''}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="block">
                        <span className="text-xs font-semibold text-slate-600">Start date</span>
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            required
                            className="mt-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </label>
                    <button
                        type="submit"
                        disabled={appointing}
                        className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                        {appointing ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                        Appoint
                    </button>
                </div>
                {positionId && (
                    <p className="mt-3 text-xs text-slate-500">
                        Grants:{' '}
                        {positions.find((p) => p.id === positionId)?.permissions.join(', ') || 'no permissions (display-only)'}
                    </p>
                )}
            </form>

            {/* Current executives */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-sm font-black uppercase tracking-widest text-slate-400">
                        Current executives ({current.length})
                    </h2>
                </div>
                {current.length === 0 ? (
                    <div className="flex flex-col items-center py-12 text-slate-400">
                        <Inbox size={32} />
                        <p className="mt-2 text-sm">No current executive terms.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left text-xs uppercase tracking-wider text-slate-400 border-b border-slate-100">
                                    <th className="px-6 py-3">Member</th>
                                    <th className="px-6 py-3">Identifier</th>
                                    <th className="px-6 py-3">Position</th>
                                    <th className="px-6 py-3">Since</th>
                                    <th className="px-6 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {current.map((t) => (
                                    <tr key={t.id} className="border-b border-slate-50 hover:bg-slate-50/60">
                                        <td className="px-6 py-3 font-semibold text-slate-800">{memberName(t)}</td>
                                        <td className="px-6 py-3 text-slate-500">{memberIdent(t)}</td>
                                        <td className="px-6 py-3">
                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
                                                <Award size={12} /> {t.position.title}
                                            </span>
                                        </td>
                                        <td className="px-6 py-3 text-slate-500">{fmtDate(t.startDate)}</td>
                                        <td className="px-6 py-3 text-right">
                                            <button
                                                onClick={() => void endTerm(t)}
                                                disabled={endingId === t.id}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:border-red-300 hover:text-red-600 disabled:opacity-50"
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

            {/* Handover */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
                <div className="flex items-start gap-3">
                    <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={20} />
                    <div className="flex-1">
                        <h2 className="font-bold text-slate-900">Handover: end all current terms</h2>
                        <p className="mt-1 text-sm text-slate-600">
                            Ends every current executive term at once — access drops immediately for all of them.
                            Activating a new academic year does <strong>not</strong> do this automatically;
                            handover is always this explicit action, taken when the new executives are actually elected.
                            Afterwards, appoint the new slate above.
                        </p>
                        {!confirmHandover ? (
                            <button
                                onClick={() => setConfirmHandover(true)}
                                disabled={current.length === 0}
                                className="mt-4 rounded-lg bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-40"
                            >
                                End all {current.length} current term{current.length === 1 ? '' : 's'}…
                            </button>
                        ) : (
                            <div className="mt-4 flex items-center gap-3">
                                <span className="text-sm font-semibold text-slate-800">
                                    This ends {current.length} term{current.length === 1 ? '' : 's'}. Are you sure?
                                </span>
                                <button
                                    onClick={() => void endAllTerms()}
                                    disabled={handoverLoading}
                                    className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                    {handoverLoading ? <Loader2 size={14} className="animate-spin inline" /> : null}
                                    {' '}Yes, end all terms
                                </button>
                                <button
                                    onClick={() => setConfirmHandover(false)}
                                    disabled={handoverLoading}
                                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-white"
                                >
                                    Cancel
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Past terms */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                <button
                    onClick={() => setShowPast((v) => !v)}
                    className="w-full px-6 py-4 flex items-center gap-2 text-sm font-black uppercase tracking-widest text-slate-400 hover:text-slate-600"
                >
                    <History size={14} /> Past terms ({past.length}) {showPast ? '▾' : '▸'}
                </button>
                {showPast && past.length > 0 && (
                    <div className="overflow-x-auto border-t border-slate-100">
                        <table className="w-full text-sm">
                            <tbody>
                                {past.map((t) => (
                                    <tr key={t.id} className="border-b border-slate-50 text-slate-500">
                                        <td className="px-6 py-2.5">{memberName(t)}</td>
                                        <td className="px-6 py-2.5">{t.position.title}</td>
                                        <td className="px-6 py-2.5">{fmtDate(t.startDate)} – {fmtDate(t.endDate)}</td>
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
