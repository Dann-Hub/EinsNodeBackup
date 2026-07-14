'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
    Loader2,
    Trash2,
    Pencil,
    X,
    FolderPlus,
    Eye,
    EyeOff,
    ExternalLink,
    HardDrive,
    LogOut,
} from 'lucide-react';

interface DriveAccount {
    email: string;
    connectedAt: string;
    /** Legacy connection with no owner — shown to every admin. */
    shared?: boolean;
}

interface DriveStatus {
    connected: boolean;
    email: string | null;
    accounts: DriveAccount[];
}

interface GalleryCollection {
    id: string;
    title: string;
    slug: string;
    eventDate: string | null;
    coverImageUrl: string | null;
    published: boolean;
    sortOrder: number;
    driveFolderId: string | null;
    driveFolderName: string | null;
    photoCount: number;
}

const API_ROOT = process.env.NEXT_PUBLIC_BACKEND_API_URL || '/api';
const API_BASE = `${API_ROOT}/gallery`;

const toDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : '');

// Drive-proxied covers come back as paths relative to the API base
const coverSrc = (url: string) =>
    url.startsWith('/') ? `${API_ROOT}${url}?sz=w160` : url;

export default function GalleryPanel() {
    const [collections, setCollections] = useState<GalleryCollection[]>([]);
    const [loading, setLoading] = useState(true);

    // Google Drive connections (OAuth consent flow, never the service
    // account). Owner-scoped: only the accounts this user connected.
    const [driveStatus, setDriveStatus] = useState<DriveStatus | null>(null);
    const [disconnecting, setDisconnecting] = useState<string | null>(null);

    // Collection create / edit / delete state
    const [newTitle, setNewTitle] = useState('');
    const [newDate, setNewDate] = useState('');
    const [newDriveFolder, setNewDriveFolder] = useState('');
    const [creatingCollection, setCreatingCollection] = useState(false);
    const [editingCollection, setEditingCollection] = useState<GalleryCollection | null>(null);
    const [editColTitle, setEditColTitle] = useState('');
    const [editColDate, setEditColDate] = useState('');
    const [editColSortOrder, setEditColSortOrder] = useState('0');
    const [editColDriveFolder, setEditColDriveFolder] = useState('');
    const [editColLoading, setEditColLoading] = useState(false);
    const [collectionToDelete, setCollectionToDelete] = useState<GalleryCollection | null>(null);
    const [deleteColLoading, setDeleteColLoading] = useState(false);

    const fetchAll = useCallback(async () => {
        try {
            const res = await fetch(`${API_BASE}/admin/collections`, { credentials: 'include' });
            if (!res.ok) throw new Error(`Error ${res.status}: Failed to load collections`);
            setCollections((await res.json()) as GalleryCollection[]);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Network error loading gallery.');
        } finally {
            setLoading(false);
        }
    }, []);

    // Feedback after the Google consent round-trip, then scrub the query so
    // a refresh doesn't repeat the toast.
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const google = params.get('google');
        if (!google) return;
        if (google === 'connected') {
            toast.success('Google Drive connected');
        } else {
            const reason = params.get('reason');
            toast.error(`Google Drive connection failed${reason ? ` (${reason})` : ''}.`);
        }
        ['google', 'reason', 'panel'].forEach((k) => params.delete(k));
        const qs = params.toString();
        window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchAll();
            void fetch(`${API_BASE}/drive/status`, { credentials: 'include' })
                .then((res) => (res.ok ? res.json() : null))
                .then((data: DriveStatus | null) => setDriveStatus(data))
                .catch(() => setDriveStatus(null));
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchAll]);

    const handleDisconnectDrive = async (email: string) => {
        setDisconnecting(email);
        try {
            const res = await fetch(`${API_ROOT}/auth/google?email=${encodeURIComponent(email)}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            if (!res.ok) throw new Error(`Error ${res.status}: Disconnect failed`);
            setDriveStatus((prev) => {
                const accounts = (prev?.accounts ?? []).filter((a) => a.email !== email);
                return {
                    connected: accounts.length > 0,
                    email: accounts[0]?.email ?? null,
                    accounts,
                };
            });
            toast.success(`Disconnected ${email}`);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to disconnect.');
        } finally {
            setDisconnecting(null);
        }
    };

    const handleCreateCollection = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreatingCollection(true);
        try {
            const res = await fetch(`${API_BASE}/collections`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    title: newTitle.trim(),
                    driveFolder: newDriveFolder.trim(),
                    ...(newDate && { eventDate: newDate }),
                }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Create failed`);
            }
            toast.success('Collection created — photos load straight from the Drive folder');
            setNewTitle('');
            setNewDate('');
            setNewDriveFolder('');
            void fetchAll();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to create collection.');
        } finally {
            setCreatingCollection(false);
        }
    };

    const patchCollection = async (id: string, body: object, okMessage: string) => {
        const res = await fetch(`${API_BASE}/collections/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(body),
        });
        if (!res.ok) {
            const resBody = await res.json().catch(() => null);
            throw new Error(resBody?.message || `Error ${res.status}: Update failed`);
        }
        toast.success(okMessage);
        void fetchAll();
    };

    const handleTogglePublished = async (collection: GalleryCollection) => {
        try {
            await patchCollection(
                collection.id,
                { published: !collection.published },
                collection.published ? 'Collection hidden from the public gallery' : 'Collection published',
            );
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to update collection.');
        }
    };

    const handleEditCollectionSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingCollection) return;
        setEditColLoading(true);
        try {
            await patchCollection(
                editingCollection.id,
                {
                    title: editColTitle.trim(),
                    eventDate: editColDate || null,
                    sortOrder: Number(editColSortOrder) || 0,
                    ...(editColDriveFolder.trim() && { driveFolder: editColDriveFolder.trim() }),
                },
                'Collection updated',
            );
            setEditingCollection(null);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to update collection.');
        } finally {
            setEditColLoading(false);
        }
    };

    const handleDeleteCollection = async () => {
        if (!collectionToDelete) return;
        setDeleteColLoading(true);
        try {
            const res = await fetch(`${API_BASE}/collections/${collectionToDelete.id}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Delete failed`);
            }
            toast.success('Collection removed — the Drive folder itself is untouched');
            setCollectionToDelete(null);
            void fetchAll();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to remove collection.');
        } finally {
            setDeleteColLoading(false);
        }
    };

    const inputClass =
        'w-full bg-panel border border-line rounded-md px-4 py-2.5 focus:border-navy-900 transition-all outline-none text-sm font-medium';
    const labelClass = 'text-[11px] font-bold text-ink-faint uppercase tracking-wider block';

    return (
        <div>
            {/* HOW IT WORKS */}
            <div className="bg-card rounded-md border border-line p-5 mb-6">
                <h3 className="text-[11px] font-bold text-ink-faint uppercase tracking-wider mb-3">
                    Photos come from Google Drive
                </h3>
                <ol className="text-xs text-ink-muted space-y-1.5 list-decimal list-inside">
                    <li>
                        Connect the Google account that holds the photos (one-time — Google will ask
                        for your consent).
                    </li>
                    <li>Put the event&rsquo;s photos in a Google Drive folder on that account.</li>
                    <li>Paste the folder link when creating the collection — no uploading needed.</li>
                </ol>
                <p className="text-xs text-ink-faint mt-2">
                    Photos added to the folder later appear on the site automatically (within a few minutes).
                </p>
                {(driveStatus?.accounts ?? []).map((account) => (
                    <div
                        key={account.email}
                        className="mt-3 flex items-center gap-2 bg-panel border border-line rounded-md px-3 py-2"
                    >
                        <HardDrive className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span className="text-xs text-ink-muted shrink-0">Connected as</span>
                        <code className="text-xs font-semibold text-ink truncate flex-1">
                            {account.email}
                        </code>
                        {account.shared && (
                            <span
                                title="Connected before per-account ownership — visible to every admin until reconnected"
                                className="text-[10px] uppercase tracking-wider text-ink-faint bg-panel-alt rounded px-1.5 py-0.5 shrink-0"
                            >
                                shared
                            </span>
                        )}
                        <button
                            onClick={() => void handleDisconnectDrive(account.email)}
                            disabled={disconnecting !== null}
                            title={`Disconnect ${account.email}`}
                            className="p-1.5 rounded-md text-ink-faint hover:text-red-600 hover:bg-panel-alt transition-all shrink-0 disabled:opacity-50"
                        >
                            {disconnecting === account.email ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <LogOut className="h-3.5 w-3.5" />
                            )}
                        </button>
                    </div>
                ))}
                <a
                    href={`${API_ROOT}/auth/google`}
                    className="mt-3 inline-flex items-center gap-2 bg-navy-950 text-ink-inverse text-xs font-bold rounded-md px-4 py-2.5 hover:bg-navy-900 transition-all"
                >
                    <HardDrive className="h-3.5 w-3.5" />
                    {driveStatus?.connected ? 'Connect another Google account' : 'Connect Google Drive'}
                </a>
            </div>

            {/* COLLECTIONS */}
            <div className="bg-card rounded-md border border-line p-5 mb-6">
                <h3 className="text-[11px] font-bold text-ink-faint uppercase tracking-wider mb-4">
                    Collections
                </h3>
                <form onSubmit={handleCreateCollection} className="flex flex-col gap-3 mb-5">
                    <div className="flex flex-col md:flex-row gap-3">
                        <div className="space-y-1.5 flex-1">
                            <label className={labelClass}>Title</label>
                            <input
                                required
                                maxLength={120}
                                className={inputClass}
                                placeholder="e.g. GESA Launching"
                                value={newTitle}
                                onChange={(e) => setNewTitle(e.target.value)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className={labelClass}>Event date</label>
                            <input
                                type="date"
                                className={inputClass}
                                value={newDate}
                                onChange={(e) => setNewDate(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="flex flex-col md:flex-row gap-3 md:items-end">
                        <div className="space-y-1.5 flex-1">
                            <label className={labelClass}>Google Drive folder link</label>
                            <input
                                required
                                maxLength={500}
                                className={inputClass}
                                placeholder="https://drive.google.com/drive/folders/…"
                                value={newDriveFolder}
                                onChange={(e) => setNewDriveFolder(e.target.value)}
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={creatingCollection}
                            className="bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all flex items-center gap-2 justify-center disabled:opacity-50 shrink-0"
                        >
                            {creatingCollection ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderPlus className="h-4 w-4" />}
                            New Collection
                        </button>
                    </div>
                </form>

                {loading ? (
                    <div className="space-y-2">
                        {[...Array(3)].map((_, i) => (
                            <div key={i} className="h-16 bg-panel-alt rounded-md animate-pulse" />
                        ))}
                    </div>
                ) : collections.length === 0 ? (
                    <p className="text-xs text-ink-faint">
                        No collections yet — the public gallery shows a stock demo collection until the first one is
                        created.
                    </p>
                ) : (
                    <div className="space-y-2">
                        {collections.map((c) => (
                            <div
                                key={c.id}
                                className="flex items-center gap-3 border border-line rounded-md px-3 py-2.5 bg-panel"
                            >
                                <div className="h-10 w-10 rounded overflow-hidden bg-panel-alt shrink-0">
                                    {c.coverImageUrl && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={coverSrc(c.coverImageUrl)} alt={c.title} className="h-full w-full object-cover" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-bold text-ink truncate">{c.title}</p>
                                    <p className="text-[11px] text-ink-faint truncate">
                                        /gallery/{c.slug} · {c.photoCount} photo{c.photoCount === 1 ? '' : 's'}
                                        {c.eventDate ? ` · ${toDateInput(c.eventDate)}` : ''}
                                        {!c.published && ' · hidden'}
                                    </p>
                                    {c.driveFolderId && (
                                        <a
                                            href={`https://drive.google.com/drive/folders/${c.driveFolderId}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy-900 hover:underline"
                                        >
                                            <HardDrive className="h-3 w-3" />
                                            {c.driveFolderName ?? 'Drive folder'}
                                            <ExternalLink className="h-2.5 w-2.5" />
                                        </a>
                                    )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        onClick={() => void handleTogglePublished(c)}
                                        title={c.published ? 'Hide from public gallery' : 'Publish'}
                                        className="p-1.5 rounded-md text-ink-faint hover:text-ink hover:bg-panel-alt transition-all"
                                    >
                                        {c.published ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                                    </button>
                                    <button
                                        onClick={() => {
                                            setEditingCollection(c);
                                            setEditColTitle(c.title);
                                            setEditColDate(toDateInput(c.eventDate));
                                            setEditColSortOrder(String(c.sortOrder));
                                            setEditColDriveFolder('');
                                        }}
                                        title="Edit collection"
                                        className="p-1.5 rounded-md text-ink-faint hover:text-ink hover:bg-panel-alt transition-all"
                                    >
                                        <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                        onClick={() => setCollectionToDelete(c)}
                                        title="Remove collection"
                                        className="p-1.5 rounded-md text-ink-faint hover:text-danger hover:bg-panel-alt transition-all"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* EDIT COLLECTION MODAL */}
            {editingCollection && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        onClick={() => !editColLoading && setEditingCollection(null)}
                    />
                    <div className="relative w-full max-w-sm bg-card rounded-lg border border-line shadow-2xl p-8">
                        <button
                            onClick={() => setEditingCollection(null)}
                            disabled={editColLoading}
                            className="absolute top-6 right-6 p-2 hover:bg-panel-alt rounded-full transition-colors text-ink-faint hover:text-ink disabled:opacity-30"
                        >
                            <X className="h-5 w-5" />
                        </button>
                        <h3 className="font-display text-lg font-bold text-ink mb-5">Edit Collection</h3>
                        <form onSubmit={handleEditCollectionSave} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className={labelClass}>Title</label>
                                <input
                                    required
                                    maxLength={120}
                                    className={inputClass}
                                    value={editColTitle}
                                    onChange={(e) => setEditColTitle(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className={labelClass}>Event date</label>
                                <input
                                    type="date"
                                    className={inputClass}
                                    value={editColDate}
                                    onChange={(e) => setEditColDate(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className={labelClass}>Drive folder</label>
                                <input
                                    maxLength={500}
                                    className={inputClass}
                                    placeholder={
                                        editingCollection.driveFolderName
                                            ? `Currently "${editingCollection.driveFolderName}" — paste a link to change`
                                            : 'Paste a Drive folder link to attach one'
                                    }
                                    value={editColDriveFolder}
                                    onChange={(e) => setEditColDriveFolder(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className={labelClass}>
                                    Sort order <span className="normal-case font-medium">(lower shows first)</span>
                                </label>
                                <input
                                    type="number"
                                    className={inputClass}
                                    value={editColSortOrder}
                                    onChange={(e) => setEditColSortOrder(e.target.value)}
                                />
                            </div>
                            <div className="pt-2 flex gap-3">
                                <button
                                    type="button"
                                    onClick={() => setEditingCollection(null)}
                                    disabled={editColLoading}
                                    className="flex-1 py-3 border border-line text-ink-muted rounded-md font-semibold text-sm hover:bg-panel-alt transition-all disabled:opacity-40"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={editColLoading}
                                    className="flex-1 py-3 bg-navy-950 text-ink-inverse rounded-md font-bold text-sm hover:bg-navy-900 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {editColLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                                    Save
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* DELETE COLLECTION CONFIRM MODAL */}
            {collectionToDelete && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        onClick={() => !deleteColLoading && setCollectionToDelete(null)}
                    />
                    <div className="relative w-full max-w-sm bg-card rounded-lg border border-line shadow-2xl p-8 text-center">
                        <div className="h-12 w-12 bg-red-50 text-danger rounded-md flex items-center justify-center mx-auto mb-4">
                            <Trash2 className="h-5 w-5" />
                        </div>
                        <h3 className="font-display text-lg font-bold text-ink mb-2">Remove Collection?</h3>
                        <p className="text-sm text-ink-muted mb-6">
                            &ldquo;{collectionToDelete.title}&rdquo; will be removed from the public gallery. The
                            Google Drive folder and its photos are not touched.
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setCollectionToDelete(null)}
                                disabled={deleteColLoading}
                                className="flex-1 py-3 border border-line text-ink-muted rounded-md font-semibold text-sm hover:bg-panel-alt transition-all disabled:opacity-40"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleDeleteCollection}
                                disabled={deleteColLoading}
                                className="flex-1 py-3 bg-red-600 text-white rounded-md font-bold text-sm hover:bg-red-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {deleteColLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                                Remove
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
