'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import {
    Loader2,
    Upload,
    Trash2,
    Pencil,
    X,
    ImageIcon,
    FolderPlus,
    Eye,
    EyeOff,
    Star,
} from 'lucide-react';

interface GalleryItem {
    id: string;
    caption: string;
    imageUrl: string;
    sortOrder: number;
    collectionId: string | null;
}

interface GalleryCollection {
    id: string;
    title: string;
    slug: string;
    eventDate: string | null;
    coverImageUrl: string | null;
    published: boolean;
    sortOrder: number;
    photoCount: number;
}

const API_BASE = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/gallery`;

const toDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : '');

export default function GalleryPanel() {
    const [items, setItems] = useState<GalleryItem[]>([]);
    const [collections, setCollections] = useState<GalleryCollection[]>([]);
    const [loading, setLoading] = useState(true);

    // Collection create / edit / delete state
    const [newTitle, setNewTitle] = useState('');
    const [newDate, setNewDate] = useState('');
    const [creatingCollection, setCreatingCollection] = useState(false);
    const [editingCollection, setEditingCollection] = useState<GalleryCollection | null>(null);
    const [editColTitle, setEditColTitle] = useState('');
    const [editColDate, setEditColDate] = useState('');
    const [editColSortOrder, setEditColSortOrder] = useState('0');
    const [editColLoading, setEditColLoading] = useState(false);
    const [collectionToDelete, setCollectionToDelete] = useState<GalleryCollection | null>(null);
    const [deleteColLoading, setDeleteColLoading] = useState(false);

    // Photo upload state
    const [uploading, setUploading] = useState(false);
    const [caption, setCaption] = useState('');
    const [uploadCollectionId, setUploadCollectionId] = useState('');
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Photo edit / delete state
    const [editing, setEditing] = useState<GalleryItem | null>(null);
    const [editCaption, setEditCaption] = useState('');
    const [editSortOrder, setEditSortOrder] = useState('0');
    const [editCollectionId, setEditCollectionId] = useState('');
    const [editLoading, setEditLoading] = useState(false);
    const [toDelete, setToDelete] = useState<GalleryItem | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    // Photo grid filter
    const [filterCollectionId, setFilterCollectionId] = useState('all');

    const fetchAll = useCallback(async () => {
        try {
            const [itemsRes, colsRes] = await Promise.all([
                fetch(API_BASE, { credentials: 'include' }),
                fetch(`${API_BASE}/admin/collections`, { credentials: 'include' }),
            ]);
            if (!itemsRes.ok) throw new Error(`Error ${itemsRes.status}: Failed to load gallery`);
            if (!colsRes.ok) throw new Error(`Error ${colsRes.status}: Failed to load collections`);
            setItems((await itemsRes.json()) as GalleryItem[]);
            setCollections((await colsRes.json()) as GalleryCollection[]);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Network error loading gallery.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => void fetchAll(), 0);
        return () => clearTimeout(timer);
    }, [fetchAll]);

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
                    ...(newDate && { eventDate: newDate }),
                }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Create failed`);
            }
            toast.success('Collection created');
            setNewTitle('');
            setNewDate('');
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
            toast.success('Collection removed');
            setCollectionToDelete(null);
            void fetchAll();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to remove collection.');
        } finally {
            setDeleteColLoading(false);
        }
    };

    const handleSetCover = async (item: GalleryItem) => {
        if (!item.collectionId) return;
        try {
            await patchCollection(item.collectionId, { coverImageUrl: item.imageUrl }, 'Cover photo set');
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to set cover.');
        }
    };

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!pendingFile) {
            toast.error('Choose a photo first.');
            return;
        }
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append('image', pendingFile);
            formData.append('caption', caption.trim());
            if (uploadCollectionId) formData.append('collectionId', uploadCollectionId);
            const res = await fetch(API_BASE, {
                method: 'POST',
                credentials: 'include',
                body: formData,
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Upload failed`);
            }
            toast.success('Photo added to the gallery');
            setCaption('');
            setPendingFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            void fetchAll();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to upload photo.');
        } finally {
            setUploading(false);
        }
    };

    const handleEditSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        setEditLoading(true);
        try {
            const res = await fetch(`${API_BASE}/${editing.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    caption: editCaption.trim(),
                    sortOrder: Number(editSortOrder) || 0,
                    collectionId: editCollectionId || null,
                }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Update failed`);
            }
            toast.success('Photo updated');
            setEditing(null);
            void fetchAll();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to update photo.');
        } finally {
            setEditLoading(false);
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
            toast.success('Photo removed');
            setToDelete(null);
            void fetchAll();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to remove photo.');
        } finally {
            setDeleteLoading(false);
        }
    };

    const collectionTitle = (id: string | null) =>
        collections.find((c) => c.id === id)?.title ?? 'No collection';

    const visibleItems =
        filterCollectionId === 'all'
            ? items
            : items.filter((i) => (i.collectionId ?? '') === filterCollectionId);

    const inputClass =
        'w-full bg-panel border border-line rounded-md px-4 py-2.5 focus:border-navy-900 transition-all outline-none text-sm font-medium';
    const labelClass = 'text-[11px] font-bold text-ink-faint uppercase tracking-wider block';

    return (
        <div>
            {/* COLLECTIONS */}
            <div className="bg-card rounded-md border border-line p-5 mb-6">
                <h3 className="text-[11px] font-bold text-ink-faint uppercase tracking-wider mb-4">
                    Collections
                </h3>
                <form onSubmit={handleCreateCollection} className="flex flex-col md:flex-row gap-3 md:items-end mb-5">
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
                    <button
                        type="submit"
                        disabled={creatingCollection}
                        className="bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all flex items-center gap-2 justify-center disabled:opacity-50 shrink-0"
                    >
                        {creatingCollection ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderPlus className="h-4 w-4" />}
                        New Collection
                    </button>
                </form>

                {collections.length === 0 ? (
                    <p className="text-xs text-ink-faint">
                        No collections yet — the public gallery shows a stock demo collection until the first one is
                        created. Photos only appear on the public site inside a collection.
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
                                        <img src={c.coverImageUrl} alt={c.title} className="h-full w-full object-cover" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-bold text-ink truncate">{c.title}</p>
                                    <p className="text-[11px] text-ink-faint">
                                        /gallery/{c.slug} · {c.photoCount} photo{c.photoCount === 1 ? '' : 's'}
                                        {c.eventDate ? ` · ${toDateInput(c.eventDate)}` : ''}
                                        {!c.published && ' · hidden'}
                                    </p>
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

            {/* UPLOAD FORM */}
            <form
                onSubmit={handleUpload}
                className="bg-card rounded-md border border-line p-5 mb-6 flex flex-col md:flex-row gap-3 md:items-end"
            >
                <div className="space-y-1.5 flex-1">
                    <label className={labelClass}>Photo</label>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => setPendingFile(e.target.files?.[0] ?? null)}
                        className="w-full text-sm text-ink-muted file:mr-3 file:px-4 file:py-2.5 file:border-0 file:rounded-md file:bg-panel-alt file:text-ink file:font-semibold file:text-sm file:cursor-pointer bg-panel border border-line rounded-md"
                    />
                </div>
                <div className="space-y-1.5 flex-1">
                    <label className={labelClass}>Caption</label>
                    <input
                        required
                        maxLength={160}
                        className={inputClass}
                        placeholder="e.g. Engineering Week 2026"
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                    />
                </div>
                <div className="space-y-1.5 flex-1">
                    <label className={labelClass}>Collection</label>
                    <select
                        className={inputClass}
                        value={uploadCollectionId}
                        onChange={(e) => setUploadCollectionId(e.target.value)}
                    >
                        <option value="">No collection (homepage preview only)</option>
                        {collections.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.title}
                            </option>
                        ))}
                    </select>
                </div>
                <button
                    type="submit"
                    disabled={uploading}
                    className="bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all flex items-center gap-2 justify-center disabled:opacity-50 shrink-0"
                >
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    Add Photo
                </button>
            </form>

            {/* PHOTO FILTER */}
            {items.length > 0 && (
                <div className="mb-4 flex items-center gap-3">
                    <label className={labelClass}>Show</label>
                    <select
                        className="bg-panel border border-line rounded-md px-3 py-2 text-sm font-medium outline-none focus:border-navy-900"
                        value={filterCollectionId}
                        onChange={(e) => setFilterCollectionId(e.target.value)}
                    >
                        <option value="all">All photos</option>
                        {collections.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.title}
                            </option>
                        ))}
                        <option value="">No collection</option>
                    </select>
                </div>
            )}

            {/* GRID */}
            {loading ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {[...Array(8)].map((_, i) => (
                        <div key={i} className="aspect-[4/3] bg-panel-alt rounded-md animate-pulse" />
                    ))}
                </div>
            ) : visibleItems.length === 0 ? (
                <div className="py-20 text-center bg-card rounded-md border border-dashed border-line">
                    <ImageIcon className="h-10 w-10 text-ink-faint/40 mx-auto mb-4" />
                    <p className="text-ink-muted font-bold text-sm">No photos here yet.</p>
                    <p className="text-ink-faint text-xs mt-1">
                        The public gallery shows a stock demo collection until real photos are added.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {visibleItems.map((item) => (
                        <div key={item.id} className="bg-card rounded-md border border-line overflow-hidden group">
                            <div className="relative aspect-[4/3]">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={item.imageUrl}
                                    alt={item.caption}
                                    className="absolute inset-0 h-full w-full object-cover"
                                    loading="lazy"
                                />
                            </div>
                            <div className="p-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-ink truncate">{item.caption}</span>
                                    <div className="flex items-center gap-1 shrink-0">
                                        {item.collectionId && (
                                            <button
                                                onClick={() => void handleSetCover(item)}
                                                title="Use as collection cover"
                                                className="p-1.5 rounded-md text-ink-faint hover:text-ink hover:bg-panel-alt transition-all"
                                            >
                                                <Star className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => {
                                                setEditing(item);
                                                setEditCaption(item.caption);
                                                setEditSortOrder(String(item.sortOrder));
                                                setEditCollectionId(item.collectionId ?? '');
                                            }}
                                            title="Edit photo"
                                            className="p-1.5 rounded-md text-ink-faint hover:text-ink hover:bg-panel-alt transition-all"
                                        >
                                            <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            onClick={() => setToDelete(item)}
                                            title="Remove"
                                            className="p-1.5 rounded-md text-ink-faint hover:text-danger hover:bg-panel-alt transition-all"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                                <p className="text-[10.5px] text-ink-faint mt-1 truncate">
                                    {collectionTitle(item.collectionId)}
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* EDIT PHOTO MODAL */}
            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        onClick={() => !editLoading && setEditing(null)}
                    />
                    <div className="relative w-full max-w-sm bg-card rounded-lg border border-line shadow-2xl p-8">
                        <button
                            onClick={() => setEditing(null)}
                            disabled={editLoading}
                            className="absolute top-6 right-6 p-2 hover:bg-panel-alt rounded-full transition-colors text-ink-faint hover:text-ink disabled:opacity-30"
                        >
                            <X className="h-5 w-5" />
                        </button>
                        <h3 className="font-display text-lg font-bold text-ink mb-5">Edit Photo</h3>
                        <form onSubmit={handleEditSave} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className={labelClass}>Caption</label>
                                <input
                                    required
                                    maxLength={160}
                                    className={inputClass}
                                    value={editCaption}
                                    onChange={(e) => setEditCaption(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className={labelClass}>Collection</label>
                                <select
                                    className={inputClass}
                                    value={editCollectionId}
                                    onChange={(e) => setEditCollectionId(e.target.value)}
                                >
                                    <option value="">No collection</option>
                                    {collections.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.title}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-1.5">
                                <label className={labelClass}>
                                    Sort order <span className="normal-case font-medium">(lower shows first)</span>
                                </label>
                                <input
                                    type="number"
                                    className={inputClass}
                                    value={editSortOrder}
                                    onChange={(e) => setEditSortOrder(e.target.value)}
                                />
                            </div>
                            <div className="pt-2 flex gap-3">
                                <button
                                    type="button"
                                    onClick={() => setEditing(null)}
                                    disabled={editLoading}
                                    className="flex-1 py-3 border border-line text-ink-muted rounded-md font-semibold text-sm hover:bg-panel-alt transition-all disabled:opacity-40"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={editLoading}
                                    className="flex-1 py-3 bg-navy-950 text-ink-inverse rounded-md font-bold text-sm hover:bg-navy-900 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {editLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                                    Save
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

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

            {/* DELETE PHOTO CONFIRM MODAL */}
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
                        <h3 className="font-display text-lg font-bold text-ink mb-2">Remove Photo?</h3>
                        <p className="text-sm text-ink-muted mb-6">
                            &ldquo;{toDelete.caption}&rdquo; will no longer appear in the public gallery.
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
                                Remove
                            </button>
                        </div>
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
                            &ldquo;{collectionToDelete.title}&rdquo; and its {collectionToDelete.photoCount} photo
                            {collectionToDelete.photoCount === 1 ? '' : 's'} will be removed from the public gallery.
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
