'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
    Plus, Pencil, Trash2, X, AlertCircle,
    Loader2, Eye, EyeOff, Clock, Inbox
} from 'lucide-react';

// --- TYPES ---
interface Announcement {
    id: string;
    title: string;
    content: string;
    published: boolean;
    createdAt: string;
    updatedAt: string;
}

interface AnnouncementFormValues {
    title: string;
    content: string;
    published: boolean;
}

const EMPTY_FORM: AnnouncementFormValues = { title: '', content: '', published: false };

const API_BASE = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/announcements`;

const truncate = (text: string, max = 160) =>
    text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;

export default function AnnouncementsTab() {
    const [announcements, setAnnouncements] = useState<Announcement[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Form modal state
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
    const [formValues, setFormValues] = useState<AnnouncementFormValues>(EMPTY_FORM);
    const [formLoading, setFormLoading] = useState(false);

    // Delete confirm state
    const [announcementToDelete, setAnnouncementToDelete] = useState<Announcement | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    // Publish toggle state (id of the row currently toggling)
    const [togglingId, setTogglingId] = useState<string | null>(null);

    const fetchAnnouncements = useCallback(async () => {
        try {
            const res = await fetch(API_BASE, { credentials: 'include' });

            if (!res.ok) {
                throw new Error(`Error ${res.status}: Failed to load announcements`);
            }

            const data = (await res.json()) as Announcement[];
            const sorted = [...data].sort(
                (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
            setAnnouncements(sorted);
            setError(null);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Network error loading announcements.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // Defer the initial fetch a tick so the effect body itself stays
        // free of synchronous setState calls (react-hooks/set-state-in-effect).
        const timer = setTimeout(() => {
            void fetchAnnouncements();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchAnnouncements]);

    // --- HANDLERS ---
    const openCreateModal = () => {
        setEditingAnnouncement(null);
        setFormValues(EMPTY_FORM);
        setIsFormOpen(true);
    };

    const openEditModal = (announcement: Announcement) => {
        setEditingAnnouncement(announcement);
        setFormValues({
            title: announcement.title,
            content: announcement.content,
            published: announcement.published,
        });
        setIsFormOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormLoading(true);

        const isEdit = Boolean(editingAnnouncement);
        const url = isEdit ? `${API_BASE}/${editingAnnouncement!.id}` : API_BASE;

        try {
            const res = await fetch(url, {
                method: isEdit ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    title: formValues.title.trim(),
                    content: formValues.content.trim(),
                    published: formValues.published,
                }),
            });

            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Request failed`);
            }

            toast.success(isEdit ? 'Announcement updated' : 'Announcement created');
            setIsFormOpen(false);
            void fetchAnnouncements();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        } finally {
            setFormLoading(false);
        }
    };

    const handleTogglePublish = async (announcement: Announcement) => {
        setTogglingId(announcement.id);
        try {
            const res = await fetch(`${API_BASE}/${announcement.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ published: !announcement.published }),
            });

            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Update failed`);
            }

            toast.success(announcement.published ? 'Moved to drafts' : 'Announcement published');
            void fetchAnnouncements();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to update status.');
        } finally {
            setTogglingId(null);
        }
    };

    const handleDelete = async () => {
        if (!announcementToDelete) return;
        setDeleteLoading(true);

        try {
            const res = await fetch(`${API_BASE}/${announcementToDelete.id}`, {
                method: 'DELETE',
                credentials: 'include',
            });

            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Delete failed`);
            }

            toast.success('Announcement deleted');
            setAnnouncementToDelete(null);
            void fetchAnnouncements();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to delete announcement.');
        } finally {
            setDeleteLoading(false);
        }
    };

    const publishedCount = announcements.filter(a => a.published).length;

    return (
        <div className="text-ink">
            <div>

                {/* HEADER */}
                <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
                    <div>
                        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Announcements</h1>
                        <p className="text-ink-muted mt-1 text-sm">
                            Publish updates and news to members. Drafts stay hidden until published.
                        </p>
                    </div>
                    <button
                        onClick={openCreateModal}
                        className="bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all flex items-center gap-2 w-fit"
                    >
                        <Plus className="h-4 w-4" /> New Announcement
                    </button>
                </div>

                {/* SUMMARY STRIP */}
                {!loading && !error && announcements.length > 0 && (
                    <div className="flex flex-wrap gap-3 mb-5">
                        <div className="bg-card border border-line rounded-md px-4 py-2 text-xs font-semibold text-ink-muted">
                            Total: <span className="text-ink">{announcements.length}</span>
                        </div>
                        <div className="bg-badge-green-bg rounded-md px-4 py-2 text-xs font-bold text-badge-green-text">
                            Published: {publishedCount}
                        </div>
                        <div className="bg-badge-amber-bg rounded-md px-4 py-2 text-xs font-bold text-badge-amber-text">
                            Drafts: {announcements.length - publishedCount}
                        </div>
                    </div>
                )}

                {/* ERROR STATE */}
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
                                void fetchAnnouncements();
                            }}
                            className="text-xs font-bold uppercase tracking-wider text-red-700 hover:text-red-900 transition-colors shrink-0"
                        >
                            Retry
                        </button>
                    </div>
                )}

                {/* LIST */}
                {loading ? (
                    <div className="space-y-4">
                        {[...Array(4)].map((_, i) => (
                            <div key={i} className="bg-card rounded-md border border-line p-6 animate-pulse">
                                <div className="h-4 bg-panel-alt rounded w-1/3 mb-3" />
                                <div className="h-3 bg-panel-alt rounded w-full mb-2" />
                                <div className="h-3 bg-panel-alt rounded w-2/3" />
                            </div>
                        ))}
                    </div>
                ) : !error && announcements.length === 0 ? (
                    <div className="py-20 text-center bg-card rounded-md border border-dashed border-line">
                        <Inbox className="h-10 w-10 text-ink-faint/40 mx-auto mb-4" />
                        <p className="text-ink-muted font-bold text-sm">No announcements yet.</p>
                        <p className="text-ink-faint text-xs mt-1">Create your first announcement to keep members informed.</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {announcements.map((announcement) => (
                            <div
                                key={announcement.id}
                                className="bg-card rounded-md border border-line p-6 hover:border-navy-900/30 transition-colors group"
                            >
                                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-3 flex-wrap mb-2">
                                            <h2 className="text-[15px] font-bold text-ink truncate">{announcement.title}</h2>
                                            {announcement.published ? (
                                                <span className="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-tight bg-badge-green-bg text-badge-green-text">
                                                    Published
                                                </span>
                                            ) : (
                                                <span className="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-tight bg-badge-amber-bg text-badge-amber-text">
                                                    Draft
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm text-ink-muted leading-relaxed">
                                            {truncate(announcement.content)}
                                        </p>
                                        <div className="flex items-center gap-1.5 mt-3 text-[11px] text-ink-faint font-medium">
                                            <Clock className="h-3.5 w-3.5" />
                                            Created {new Date(announcement.createdAt).toLocaleDateString('en-GB', {
                                                day: 'numeric', month: 'short', year: 'numeric'
                                            })}
                                        </div>
                                    </div>

                                    {/* ROW ACTIONS */}
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            onClick={() => handleTogglePublish(announcement)}
                                            disabled={togglingId !== null}
                                            title={announcement.published ? 'Unpublish (move to draft)' : 'Publish now'}
                                            className="p-2 border border-transparent hover:border-line rounded-md transition-all text-ink-faint hover:text-badge-green-text disabled:opacity-30 disabled:cursor-not-allowed"
                                        >
                                            {togglingId === announcement.id ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : announcement.published ? (
                                                <EyeOff className="h-4 w-4" />
                                            ) : (
                                                <Eye className="h-4 w-4" />
                                            )}
                                        </button>
                                        <button
                                            onClick={() => openEditModal(announcement)}
                                            title="Edit"
                                            className="p-2 border border-transparent hover:border-line rounded-md transition-all text-ink-faint hover:text-ink"
                                        >
                                            <Pencil className="h-4 w-4" />
                                        </button>
                                        <button
                                            onClick={() => setAnnouncementToDelete(announcement)}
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
            </div>

            {/* CREATE / EDIT MODAL */}
            {isFormOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        onClick={() => !formLoading && setIsFormOpen(false)}
                    />
                    <div className="relative w-full max-w-lg bg-card rounded-lg border border-line shadow-2xl p-8">
                        <button
                            onClick={() => setIsFormOpen(false)}
                            disabled={formLoading}
                            className="absolute top-6 right-6 p-2 hover:bg-panel-alt rounded-full transition-colors text-ink-faint hover:text-ink disabled:opacity-30"
                        >
                            <X className="h-5 w-5" />
                        </button>

                        <div className="flex items-center gap-3 mb-6">
                            <div className="h-10 w-10 bg-navy-950 text-amber-accent flex items-center justify-center rounded-md">
                                {editingAnnouncement ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                            </div>
                            <div>
                                <h3 className="font-display text-xl font-bold text-ink">
                                    {editingAnnouncement ? 'Edit Announcement' : 'New Announcement'}
                                </h3>
                                <p className="text-[10px] font-bold text-ink-faint uppercase tracking-widest">
                                    Member Communications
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
                                    placeholder="e.g. General Meeting This Friday"
                                    value={formValues.title}
                                    onChange={(e) => setFormValues({ ...formValues, title: e.target.value })}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                                    Content
                                </label>
                                <textarea
                                    required
                                    rows={6}
                                    className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium resize-y"
                                    placeholder="Write the full announcement details here..."
                                    value={formValues.content}
                                    onChange={(e) => setFormValues({ ...formValues, content: e.target.value })}
                                />
                            </div>

                            {/* PUBLISH TOGGLE */}
                            <button
                                type="button"
                                onClick={() => setFormValues({ ...formValues, published: !formValues.published })}
                                className="w-full flex items-center justify-between p-4 bg-panel border border-line rounded-md hover:border-navy-900/40 transition-colors"
                            >
                                <div className="text-left">
                                    <p className="text-sm font-bold text-ink">
                                        {formValues.published ? 'Publish immediately' : 'Save as draft'}
                                    </p>
                                    <p className="text-[11px] text-ink-faint">
                                        {formValues.published
                                            ? 'Visible to members as soon as you save.'
                                            : 'Hidden from members until you publish it.'}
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
                                    {editingAnnouncement ? 'Save Changes' : 'Create Announcement'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* DELETE CONFIRM MODAL */}
            {announcementToDelete && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        onClick={() => !deleteLoading && setAnnouncementToDelete(null)}
                    />
                    <div className="relative w-full max-w-sm bg-card rounded-lg border border-line shadow-2xl p-8 text-center">
                        <div className="h-12 w-12 bg-red-50 text-danger rounded-md flex items-center justify-center mx-auto mb-4">
                            <Trash2 className="h-5 w-5" />
                        </div>
                        <h3 className="font-display text-lg font-bold text-ink mb-2">Delete Announcement?</h3>
                        <p className="text-sm text-ink-muted mb-6">
                            &ldquo;{truncate(announcementToDelete.title, 60)}&rdquo; will be permanently removed. This cannot be undone.
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setAnnouncementToDelete(null)}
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
