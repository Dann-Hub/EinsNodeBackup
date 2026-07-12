'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { Loader2, Upload, Trash2, ImageIcon } from 'lucide-react';

const API_BASE = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/home/hero-images`;
const MAX_IMAGES = 8;

export default function HeroImagesPanel() {
    const [urls, setUrls] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [removingUrl, setRemovingUrl] = useState<string | null>(null);
    const [toRemove, setToRemove] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const fetchUrls = useCallback(async () => {
        try {
            const res = await fetch(API_BASE, { credentials: 'include' });
            if (!res.ok) throw new Error(`Error ${res.status}: Failed to load hero images`);
            const data = (await res.json()) as { urls: string[] };
            setUrls(data.urls);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Network error loading hero images.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => void fetchUrls(), 0);
        return () => clearTimeout(timer);
    }, [fetchUrls]);

    const handleUpload = async (file: File) => {
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append('image', file);
            const res = await fetch(API_BASE, {
                method: 'POST',
                credentials: 'include',
                body: formData,
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Upload failed`);
            }
            toast.success('Hero photo added');
            void fetchUrls();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to upload photo.');
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleRemove = async () => {
        if (!toRemove) return;
        setRemovingUrl(toRemove);
        try {
            const res = await fetch(`${API_BASE}?url=${encodeURIComponent(toRemove)}`, {
                method: 'DELETE',
                credentials: 'include',
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Remove failed`);
            }
            toast.success('Hero photo removed');
            setToRemove(null);
            void fetchUrls();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to remove photo.');
        } finally {
            setRemovingUrl(null);
        }
    };

    return (
        <div>
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-5 gap-4">
                <p className="text-ink-muted text-sm">
                    Photos rotating in the homepage hero. Slides advance every 6 seconds, in the order shown
                    here ({urls.length}/{MAX_IMAGES} used).
                </p>
                <div className="shrink-0">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void handleUpload(file);
                        }}
                    />
                    <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading || urls.length >= MAX_IMAGES}
                        className="bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all flex items-center gap-2 disabled:opacity-50"
                    >
                        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                        Add Photo
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[...Array(3)].map((_, i) => (
                        <div key={i} className="aspect-video bg-panel-alt rounded-md animate-pulse" />
                    ))}
                </div>
            ) : urls.length === 0 ? (
                <div className="py-20 text-center bg-card rounded-md border border-dashed border-line">
                    <ImageIcon className="h-10 w-10 text-ink-faint/40 mx-auto mb-4" />
                    <p className="text-ink-muted font-bold text-sm">No hero photos yet.</p>
                    <p className="text-ink-faint text-xs mt-1">
                        The homepage shows placeholder slides until the first photo is uploaded.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {urls.map((url, i) => (
                        <div key={url} className="bg-card rounded-md border border-line overflow-hidden">
                            <div className="relative aspect-video">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={url}
                                    alt={`Hero slide ${i + 1}`}
                                    className="absolute inset-0 h-full w-full object-cover"
                                    loading="lazy"
                                />
                                <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-900/70 text-white text-[10px] font-bold">
                                    Slide {i + 1}
                                </span>
                            </div>
                            <div className="p-3 flex justify-end">
                                <button
                                    onClick={() => setToRemove(url)}
                                    disabled={removingUrl !== null}
                                    title="Remove from the carousel"
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-ink-faint hover:text-danger hover:bg-panel-alt transition-all disabled:opacity-40"
                                >
                                    {removingUrl === url ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Trash2 className="h-3.5 w-3.5" />
                                    )}
                                    Remove
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* REMOVE CONFIRM MODAL */}
            {toRemove && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        onClick={() => removingUrl === null && setToRemove(null)}
                    />
                    <div className="relative w-full max-w-sm bg-card rounded-lg border border-line shadow-2xl p-8 text-center">
                        <div className="h-12 w-12 bg-red-50 text-danger rounded-md flex items-center justify-center mx-auto mb-4">
                            <Trash2 className="h-5 w-5" />
                        </div>
                        <h3 className="font-display text-lg font-bold text-ink mb-2">Remove Hero Photo?</h3>
                        <p className="text-sm text-ink-muted mb-6">
                            The slide will disappear from the homepage carousel.
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setToRemove(null)}
                                disabled={removingUrl !== null}
                                className="flex-1 py-3 border border-line text-ink-muted rounded-md font-semibold text-sm hover:bg-panel-alt transition-all disabled:opacity-40"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleRemove}
                                disabled={removingUrl !== null}
                                className="flex-1 py-3 bg-red-600 text-white rounded-md font-bold text-sm hover:bg-red-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {removingUrl !== null && <Loader2 className="h-4 w-4 animate-spin" />}
                                Remove
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
