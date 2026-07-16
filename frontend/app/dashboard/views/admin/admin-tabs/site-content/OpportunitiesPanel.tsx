'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
    Plus, Pencil, Trash2, X, AlertCircle,
    Loader2, Eye, EyeOff, CalendarClock, Inbox, Link2,
} from 'lucide-react';

type Category = 'SCHOLARSHIP' | 'INTERNSHIP' | 'GRADUATE' | 'GRANT';

interface Opportunity {
    id: string;
    title: string;
    category: Category;
    org: string | null;
    description: string;
    deadline: string | null;
    link: string | null;
    published: boolean;
    createdAt: string;
}

interface FormValues {
    title: string;
    category: Category;
    org: string;
    description: string;
    deadline: string; // yyyy-mm-dd or ''
    link: string;
    published: boolean;
}

const EMPTY_FORM: FormValues = {
    title: '', category: 'SCHOLARSHIP', org: '', description: '', deadline: '', link: '', published: true,
};

const API_BASE = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/opportunities`;

const CATEGORY_LABELS: Record<Category, string> = {
    SCHOLARSHIP: 'Scholarship',
    INTERNSHIP: 'Internship',
    GRADUATE: 'Graduate',
    GRANT: 'Grant',
};

const CATEGORY_BADGES: Record<Category, string> = {
    SCHOLARSHIP: 'bg-badge-amber-bg text-badge-amber-text',
    INTERNSHIP: 'bg-badge-green-bg text-badge-green-text',
    GRADUATE: 'bg-panel-alt text-ink-muted',
    GRANT: 'bg-badge-blue-bg text-badge-blue-text',
};

export default function OpportunitiesPanel() {
    const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editing, setEditing] = useState<Opportunity | null>(null);
    const [formValues, setFormValues] = useState<FormValues>(EMPTY_FORM);
    const [formLoading, setFormLoading] = useState(false);

    const [toDelete, setToDelete] = useState<Opportunity | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [togglingId, setTogglingId] = useState<string | null>(null);

    const fetchOpportunities = useCallback(async () => {
        try {
            const res = await fetch(API_BASE, { credentials: 'include' });
            if (!res.ok) throw new Error(`Error ${res.status}: Failed to load opportunities`);
            setOpportunities((await res.json()) as Opportunity[]);
            setError(null);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Network error loading opportunities.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => void fetchOpportunities(), 0);
        return () => clearTimeout(timer);
    }, [fetchOpportunities]);

    const openCreateModal = () => {
        setEditing(null);
        setFormValues(EMPTY_FORM);
        setIsFormOpen(true);
    };

    const openEditModal = (item: Opportunity) => {
        setEditing(item);
        setFormValues({
            title: item.title,
            category: item.category,
            org: item.org ?? '',
            description: item.description,
            deadline: item.deadline ? item.deadline.slice(0, 10) : '',
            link: item.link ?? '',
            published: item.published,
        });
        setIsFormOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormLoading(true);

        const isEdit = Boolean(editing);
        try {
            const res = await fetch(isEdit ? `${API_BASE}/${editing!.id}` : API_BASE, {
                method: isEdit ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    title: formValues.title.trim(),
                    category: formValues.category,
                    org: formValues.org.trim() || null,
                    description: formValues.description.trim(),
                    deadline: formValues.deadline ? new Date(formValues.deadline).toISOString() : null,
                    link: formValues.link.trim() || undefined,
                    published: formValues.published,
                }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Request failed`);
            }
            toast.success(isEdit ? 'Opportunity updated' : 'Opportunity created');
            setIsFormOpen(false);
            void fetchOpportunities();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        } finally {
            setFormLoading(false);
        }
    };

    const handleTogglePublish = async (item: Opportunity) => {
        setTogglingId(item.id);
        try {
            const res = await fetch(`${API_BASE}/${item.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ published: !item.published }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Update failed`);
            }
            toast.success(item.published ? 'Hidden from the public site' : 'Opportunity published');
            void fetchOpportunities();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to update status.');
        } finally {
            setTogglingId(null);
        }
    };

    const handleDelete = async () => {
        if (!toDelete) return;
        setDeleteLoading(true);
        try {
            const res = await fetch(`${API_BASE}/${toDelete.id}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Delete failed`);
            }
            toast.success('Opportunity deleted');
            setToDelete(null);
            void fetchOpportunities();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to delete opportunity.');
        } finally {
            setDeleteLoading(false);
        }
    };

    const publishedCount = opportunities.filter((o) => o.published).length;

    return (
        <div>
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-5 gap-4">
                <p className="text-ink-muted text-sm">
                    Scholarships, internships, and graduate programmes listed on the public site, nearest
                    deadline first.
                </p>
                <button
                    onClick={openCreateModal}
                    className="bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all flex items-center gap-2 w-fit shrink-0"
                >
                    <Plus className="h-4 w-4" /> New Opportunity
                </button>
            </div>

            {!loading && !error && opportunities.length > 0 && (
                <div className="flex flex-wrap gap-3 mb-5">
                    <div className="bg-card border border-line rounded-md px-4 py-2 text-xs font-semibold text-ink-muted">
                        Total: <span className="text-ink">{opportunities.length}</span>
                    </div>
                    <div className="bg-badge-green-bg rounded-md px-4 py-2 text-xs font-bold text-badge-green-text">
                        Published: {publishedCount}
                    </div>
                    <div className="bg-badge-amber-bg rounded-md px-4 py-2 text-xs font-bold text-badge-amber-text">
                        Hidden: {opportunities.length - publishedCount}
                    </div>
                </div>
            )}

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-md mb-5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <AlertCircle className="h-5 w-5 shrink-0" />
                        <span className="text-sm font-medium">{error}</span>
                    </div>
                    <button
                        onClick={() => {
                            setLoading(true);
                            setError(null);
                            void fetchOpportunities();
                        }}
                        className="text-xs font-bold uppercase tracking-wider text-red-700 hover:text-red-900 transition-colors shrink-0"
                    >
                        Retry
                    </button>
                </div>
            )}

            {loading ? (
                <div className="space-y-4">
                    {[...Array(3)].map((_, i) => (
                        <div key={i} className="bg-card rounded-md border border-line p-6 animate-pulse">
                            <div className="h-4 bg-panel-alt rounded w-1/3 mb-3" />
                            <div className="h-3 bg-panel-alt rounded w-full mb-2" />
                            <div className="h-3 bg-panel-alt rounded w-2/3" />
                        </div>
                    ))}
                </div>
            ) : !error && opportunities.length === 0 ? (
                <div className="py-20 text-center bg-card rounded-md border border-dashed border-line">
                    <Inbox className="h-10 w-10 text-ink-faint/40 mx-auto mb-4" />
                    <p className="text-ink-muted font-bold text-sm">No opportunities yet.</p>
                    <p className="text-ink-faint text-xs mt-1">
                        The public site shows placeholder cards until the first one is published.
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {opportunities.map((item) => (
                        <div
                            key={item.id}
                            className="bg-card rounded-md border border-line p-6 hover:border-navy-900/30 transition-colors"
                        >
                            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-3 flex-wrap mb-2">
                                        <h2 className="text-[15px] font-bold text-ink truncate">{item.title}</h2>
                                        <span className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-tight ${CATEGORY_BADGES[item.category]}`}>
                                            {CATEGORY_LABELS[item.category]}
                                        </span>
                                        {!item.published && (
                                            <span className="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-tight bg-panel-alt text-ink-faint">
                                                Hidden
                                            </span>
                                        )}
                                    </div>
                                    {item.org && (
                                        <div className="text-xs font-semibold text-ink-muted mb-1">{item.org}</div>
                                    )}
                                    <p className="text-sm text-ink-muted leading-relaxed">{item.description}</p>
                                    <div className="flex items-center gap-4 mt-3 text-[11px] text-ink-faint font-medium">
                                        <span className="flex items-center gap-1.5">
                                            <CalendarClock className="h-3.5 w-3.5" />
                                            {item.deadline
                                                ? `Deadline ${new Date(item.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
                                                : 'Open application'}
                                        </span>
                                        {item.link && (
                                            <a
                                                href={item.link}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center gap-1.5 hover:text-ink transition-colors"
                                            >
                                                <Link2 className="h-3.5 w-3.5" /> External link
                                            </a>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                        onClick={() => handleTogglePublish(item)}
                                        disabled={togglingId !== null}
                                        title={item.published ? 'Hide from the public site' : 'Publish now'}
                                        className="p-2 border border-transparent hover:border-line rounded-md transition-all text-ink-faint hover:text-badge-green-text disabled:opacity-30 disabled:cursor-not-allowed"
                                    >
                                        {togglingId === item.id ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : item.published ? (
                                            <EyeOff className="h-4 w-4" />
                                        ) : (
                                            <Eye className="h-4 w-4" />
                                        )}
                                    </button>
                                    <button
                                        onClick={() => openEditModal(item)}
                                        title="Edit"
                                        className="p-2 border border-transparent hover:border-line rounded-md transition-all text-ink-faint hover:text-ink"
                                    >
                                        <Pencil className="h-4 w-4" />
                                    </button>
                                    <button
                                        onClick={() => setToDelete(item)}
                                        title="Delete"
                                        className="p-2 border border-transparent hover:border-line rounded-md transition-all text-ink-faint hover:text-danger"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* CREATE / EDIT MODAL */}
            {isFormOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        onClick={() => !formLoading && setIsFormOpen(false)}
                    />
                    <div className="relative w-full max-w-lg bg-card rounded-lg border border-line shadow-2xl p-8 max-h-[90vh] overflow-y-auto">
                        <button
                            onClick={() => setIsFormOpen(false)}
                            disabled={formLoading}
                            className="absolute top-6 right-6 p-2 hover:bg-panel-alt rounded-full transition-colors text-ink-faint hover:text-ink disabled:opacity-30"
                        >
                            <X className="h-5 w-5" />
                        </button>

                        <div className="flex items-center gap-3 mb-6">
                            <div className="h-10 w-10 bg-navy-950 text-amber-accent flex items-center justify-center rounded-md">
                                {editing ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                            </div>
                            <div>
                                <h3 className="font-display text-xl font-bold text-ink">
                                    {editing ? 'Edit Opportunity' : 'New Opportunity'}
                                </h3>
                                <p className="text-[10px] font-bold text-ink-faint uppercase tracking-widest">
                                    Public Site Content
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                                    Title
                                </label>
                                <input
                                    required
                                    autoFocus
                                    maxLength={200}
                                    className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium"
                                    placeholder="e.g. GNPC Foundation Scholarship"
                                    value={formValues.title}
                                    onChange={(e) => setFormValues({ ...formValues, title: e.target.value })}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                                        Category
                                    </label>
                                    <select
                                        className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium"
                                        value={formValues.category}
                                        onChange={(e) => setFormValues({ ...formValues, category: e.target.value as Category })}
                                    >
                                        <option value="SCHOLARSHIP">Scholarship</option>
                                        <option value="INTERNSHIP">Internship</option>
                                        <option value="GRADUATE">Graduate</option>
                                        <option value="GRANT">Grant</option>
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                                        Deadline <span className="normal-case font-medium">(optional)</span>
                                    </label>
                                    <input
                                        type="date"
                                        className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium"
                                        value={formValues.deadline}
                                        onChange={(e) => setFormValues({ ...formValues, deadline: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                                    Organization <span className="normal-case font-medium">(optional)</span>
                                </label>
                                <input
                                    maxLength={100}
                                    className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium"
                                    placeholder="e.g. GNPC Foundation"
                                    value={formValues.org}
                                    onChange={(e) => setFormValues({ ...formValues, org: e.target.value })}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                                    Description
                                </label>
                                <textarea
                                    required
                                    rows={4}
                                    className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium resize-y"
                                    placeholder="One or two sentences shown on the card..."
                                    value={formValues.description}
                                    onChange={(e) => setFormValues({ ...formValues, description: e.target.value })}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                                    Application link <span className="normal-case font-medium">(optional)</span>
                                </label>
                                <input
                                    type="url"
                                    className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium"
                                    placeholder="https://..."
                                    value={formValues.link}
                                    onChange={(e) => setFormValues({ ...formValues, link: e.target.value })}
                                />
                            </div>

                            <button
                                type="button"
                                onClick={() => setFormValues({ ...formValues, published: !formValues.published })}
                                className="w-full flex items-center justify-between p-4 bg-panel border border-line rounded-md hover:border-navy-900/40 transition-colors"
                            >
                                <div className="text-left">
                                    <p className="text-sm font-bold text-ink">
                                        {formValues.published ? 'Visible on the public site' : 'Hidden'}
                                    </p>
                                    <p className="text-[11px] text-ink-faint">
                                        {formValues.published
                                            ? 'Listed on the homepage and /opportunities as soon as you save.'
                                            : 'Kept out of the public listings until you publish it.'}
                                    </p>
                                </div>
                                <div
                                    className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                                        formValues.published ? 'bg-success' : 'bg-line'
                                    }`}
                                >
                                    <div
                                        className={`absolute top-0.5 h-5 w-5 bg-white rounded-full shadow transition-transform ${
                                            formValues.published ? 'translate-x-[22px]' : 'translate-x-0.5'
                                        }`}
                                    />
                                </div>
                            </button>

                            <div className="pt-2 flex gap-3">
                                <button
                                    type="button"
                                    onClick={() => setIsFormOpen(false)}
                                    disabled={formLoading}
                                    className="flex-1 py-3 border border-line text-ink-muted rounded-md font-semibold text-sm hover:bg-panel-alt transition-all disabled:opacity-40"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={formLoading}
                                    className="flex-1 py-3 bg-navy-950 text-ink-inverse rounded-md font-bold text-sm hover:bg-navy-900 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {formLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                                    {editing ? 'Save Changes' : 'Create Opportunity'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* DELETE CONFIRM MODAL */}
            {toDelete && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        onClick={() => !deleteLoading && setToDelete(null)}
                    />
                    <div className="relative w-full max-w-sm bg-card rounded-lg border border-line shadow-2xl p-8 text-center">
                        <div className="h-12 w-12 bg-red-50 text-danger rounded-md flex items-center justify-center mx-auto mb-4">
                            <Trash2 className="h-5 w-5" />
                        </div>
                        <h3 className="font-display text-lg font-bold text-ink mb-2">Delete Opportunity?</h3>
                        <p className="text-sm text-ink-muted mb-6">
                            &ldquo;{toDelete.title}&rdquo; will be permanently removed. This cannot be undone.
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setToDelete(null)}
                                disabled={deleteLoading}
                                className="flex-1 py-3 border border-line text-ink-muted rounded-md font-semibold text-sm hover:bg-panel-alt transition-all disabled:opacity-40"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDelete}
                                disabled={deleteLoading}
                                className="flex-1 py-3 bg-red-600 text-white rounded-md font-bold text-sm hover:bg-red-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {deleteLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
