'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { Loader2, Upload, Trash2, Pencil, X, ImageIcon } from 'lucide-react';

interface GalleryItem {
    id: string;
    caption: string;
    imageUrl: string;
    sortOrder: number;
}

const API_BASE = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/gallery`;

export default function GalleryPanel() {
    const [items, setItems] = useState<GalleryItem[]>([]);
    const [loading, setLoading] = useState(true);

    // Upload state
    const [uploading, setUploading] = useState(false);
    const [caption, setCaption] = useState('');
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Edit / delete state
    const [editing, setEditing] = useState<GalleryItem | null>(null);
    const [editCaption, setEditCaption] = useState('');
    const [editSortOrder, setEditSortOrder] = useState('0');
    const [editLoading, setEditLoading] = useState(false);
    const [toDelete, setToDelete] = useState<GalleryItem | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    const fetchItems = useCallback(async () => {
        try {
            const res = await fetch(API_BASE, { credentials: 'include' });
            if (!res.ok) throw new Error(`Error ${res.status}: Failed to load gallery`);
            setItems((await res.json()) as GalleryItem[]);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Network error loading gallery.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => void fetchItems(), 0);
        return () => clearTimeout(timer);
    }, [fetchItems]);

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
            void fetchItems();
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
                }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Update failed`);
            }
            toast.success('Photo updated');
            setEditing(null);
            void fetchItems();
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
            void fetchItems();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to remove photo.');
        } finally {
            setDeleteLoading(false);
        }
    };

    return (
        <div>
            {/* UPLOAD FORM */}
            <form
                onSubmit={handleUpload}
                className="bg-card rounded-md border border-line p-5 mb-6 flex flex-col md:flex-row gap-3 md:items-end"
            >
                <div className="space-y-1.5 flex-1">
                    <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">Photo</label>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => setPendingFile(e.target.files?.[0] ?? null)}
                        className="w-full text-sm text-ink-muted file:mr-3 file:px-4 file:py-2.5 file:border-0 file:rounded-md file:bg-panel-alt file:text-ink file:font-semibold file:text-sm file:cursor-pointer bg-panel border border-line rounded-md"
                    />
                </div>
                <div className="space-y-1.5 flex-1">
                    <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">Caption</label>
                    <input
                        required
                        maxLength={160}
                        className="w-full bg-panel border border-line rounded-md px-4 py-2.5 focus:border-navy-900 transition-all outline-none text-sm font-medium"
                        placeholder="e.g. Engineering Week 2026"
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                    />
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

            {/* GRID */}
            {loading ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {[...Array(8)].map((_, i) => (
                        <div key={i} className="aspect-[4/3] bg-panel-alt rounded-md animate-pulse" />
                    ))}
                </div>
            ) : items.length === 0 ? (
                <div className="py-20 text-center bg-card rounded-md border border-dashed border-line">
                    <ImageIcon className="h-10 w-10 text-ink-faint/40 mx-auto mb-4" />
                    <p className="text-ink-muted font-bold text-sm">No gallery photos yet.</p>
                    <p className="text-ink-faint text-xs mt-1">
                        The public gallery shows placeholder tiles until the first photo is added.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {items.map((item) => (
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
                            <div className="p-3 flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-ink truncate">{item.caption}</span>
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        onClick={() => {
                                            setEditing(item);
                                            setEditCaption(item.caption);
                                            setEditSortOrder(String(item.sortOrder));
                                        }}
                                        title="Edit caption/order"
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
                        </div>
                    ))}
                </div>
            )}

            {/* EDIT MODAL */}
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
                                <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">Caption</label>
                                <input
                                    required
                                    maxLength={160}
                                    className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium"
                                    value={editCaption}
                                    onChange={(e) => setEditCaption(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                                    Sort order <span className="normal-case font-medium">(lower shows first)</span>
                                </label>
                                <input
                                    type="number"
                                    className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium"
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
        </div>
    );
}
