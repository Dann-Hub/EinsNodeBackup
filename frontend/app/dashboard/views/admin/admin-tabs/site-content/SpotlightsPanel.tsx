'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { Loader2, Upload, UserRound, Star } from 'lucide-react';

type SpotlightType = 'PATRON' | 'PERSONALITY';

interface Spotlight {
    type: SpotlightType;
    name: string;
    title: string;
    body: string;
    message: string | null;
    photoUrl: string | null;
    published: boolean;
    updatedAt: string;
}

interface FormValues {
    name: string;
    title: string;
    body: string;
    message: string;
    published: boolean;
}

const EMPTY_FORM: FormValues = { name: '', title: '', body: '', message: '', published: true };

const API_BASE = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/spotlights`;

const META: Record<SpotlightType, { heading: string; blurb: string; icon: React.ReactNode }> = {
    PATRON: {
        heading: 'GESA Patron',
        blurb: 'The patron feature block on the homepage.',
        icon: <Star className="h-4 w-4" />,
    },
    PERSONALITY: {
        heading: 'Personality of the Week',
        blurb: 'The rotating member highlight on the homepage.',
        icon: <UserRound className="h-4 w-4" />,
    },
};

function SpotlightCard({
    type,
    spotlight,
    onSaved,
}: {
    type: SpotlightType;
    spotlight: Spotlight | null;
    onSaved: () => void;
}) {
    // Initialized from the fetched row; the parent remounts this card (via
    // key) whenever the row changes, so no effect-based sync is needed.
    const [form, setForm] = useState<FormValues>(() =>
        spotlight
            ? {
                  name: spotlight.name,
                  title: spotlight.title,
                  body: spotlight.body,
                  message: spotlight.message ?? '',
                  published: spotlight.published,
              }
            : EMPTY_FORM,
    );
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await fetch(`${API_BASE}/${type}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    name: form.name.trim(),
                    title: form.title.trim(),
                    body: form.body.trim(),
                    // null (not undefined) so clearing the textarea clears the column
                    message: form.message.trim() || null,
                    published: form.published,
                }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Save failed`);
            }
            toast.success(`${META[type].heading} saved`);
            onSaved();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to save spotlight.');
        } finally {
            setSaving(false);
        }
    };

    const handlePhotoUpload = async (file: File) => {
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append('image', file);
            const res = await fetch(`${API_BASE}/${type}/photo`, {
                method: 'POST',
                credentials: 'include',
                body: formData,
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Upload failed`);
            }
            toast.success('Photo updated');
            onSaved();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to upload photo.');
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    return (
        <div className="bg-card rounded-md border border-line p-6">
            <div className="flex items-center gap-3 mb-5">
                <div className="h-10 w-10 bg-navy-950 text-amber-accent flex items-center justify-center rounded-md shrink-0">
                    {META[type].icon}
                </div>
                <div>
                    <h2 className="font-display text-lg font-bold text-ink">{META[type].heading}</h2>
                    <p className="text-[11px] text-ink-faint">{META[type].blurb}</p>
                </div>
            </div>

            {/* PHOTO */}
            <div className="flex items-center gap-4 mb-5">
                {spotlight?.photoUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                        src={spotlight.photoUrl}
                        alt={spotlight.name}
                        className="h-20 w-20 rounded-md object-cover border border-line"
                    />
                ) : (
                    <div className="h-20 w-20 rounded-md bg-panel-alt border border-dashed border-line flex items-center justify-center text-ink-faint">
                        <UserRound className="h-6 w-6" />
                    </div>
                )}
                <div>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void handlePhotoUpload(file);
                        }}
                    />
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading || !spotlight}
                        title={spotlight ? 'Upload a portrait' : 'Save the details first, then upload a photo'}
                        className="flex items-center gap-2 px-4 py-2 border border-line rounded-md text-sm font-semibold text-ink-muted hover:bg-panel-alt transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                        {spotlight?.photoUrl ? 'Replace photo' : 'Upload photo'}
                    </button>
                    {!spotlight && (
                        <p className="text-[11px] text-ink-faint mt-1.5">Save the details first, then upload a photo.</p>
                    )}
                </div>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
                <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">Name</label>
                    <input
                        required
                        maxLength={120}
                        className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium"
                        placeholder={type === 'PATRON' ? 'e.g. Prof. Kwame Adinkrah-Appiah' : 'e.g. Abena Serwaa'}
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                </div>
                <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                        Title / role line
                    </label>
                    <input
                        required
                        maxLength={160}
                        className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium"
                        placeholder={
                            type === 'PATRON'
                                ? 'e.g. Patron, GESA-UENR — School of Engineering'
                                : 'e.g. BSc. Computer Engineering — Level 300'
                        }
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                    />
                </div>
                <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                        Bio / blurb
                    </label>
                    <textarea
                        required
                        rows={5}
                        className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium resize-y"
                        placeholder="Separate paragraphs with a blank line."
                        value={form.body}
                        onChange={(e) => setForm({ ...form, body: e.target.value })}
                    />
                </div>
                {type === 'PATRON' && (
                    <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider block">
                            Patron&#39;s message (optional)
                        </label>
                        <textarea
                            rows={8}
                            className="w-full bg-panel border border-line rounded-md px-4 py-3 focus:border-navy-900 transition-all outline-none text-sm font-medium resize-y"
                            placeholder="Full-length message shown on the public patron's-message page. Separate paragraphs with a blank line. Leave empty to hide the page link."
                            value={form.message}
                            onChange={(e) => setForm({ ...form, message: e.target.value })}
                        />
                    </div>
                )}

                <button
                    type="button"
                    onClick={() => setForm({ ...form, published: !form.published })}
                    className="w-full flex items-center justify-between p-3.5 bg-panel border border-line rounded-md hover:border-navy-900/40 transition-colors"
                >
                    <p className="text-sm font-bold text-ink text-left">
                        {form.published ? 'Visible on the homepage' : 'Hidden'}
                    </p>
                    <div
                        className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                            form.published ? 'bg-success' : 'bg-line'
                        }`}
                    >
                        <div
                            className={`absolute top-0.5 h-5 w-5 bg-white rounded-full shadow transition-transform ${
                                form.published ? 'translate-x-[22px]' : 'translate-x-0.5'
                            }`}
                        />
                    </div>
                </button>

                <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-3 bg-navy-950 text-ink-inverse rounded-md font-bold text-sm hover:bg-navy-900 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {spotlight ? 'Save Changes' : 'Create Spotlight'}
                </button>
            </form>
        </div>
    );
}

export default function SpotlightsPanel() {
    const [spotlights, setSpotlights] = useState<Spotlight[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchSpotlights = useCallback(async () => {
        try {
            const res = await fetch(API_BASE, { credentials: 'include' });
            if (!res.ok) throw new Error(`Error ${res.status}: Failed to load spotlights`);
            setSpotlights((await res.json()) as Spotlight[]);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Network error loading spotlights.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => void fetchSpotlights(), 0);
        return () => clearTimeout(timer);
    }, [fetchSpotlights]);

    if (loading) {
        return (
            <div className="grid md:grid-cols-2 gap-6">
                {[...Array(2)].map((_, i) => (
                    <div key={i} className="bg-card rounded-md border border-line p-6 animate-pulse h-[480px]" />
                ))}
            </div>
        );
    }

    const byType = (type: SpotlightType) => spotlights.find((s) => s.type === type) ?? null;

    // key remounts a card when its row changes so the form re-initializes
    const cardKey = (type: SpotlightType) => `${type}-${byType(type)?.updatedAt ?? 'new'}`;

    return (
        <div className="grid md:grid-cols-2 gap-6 items-start">
            <SpotlightCard
                key={cardKey('PATRON')}
                type="PATRON"
                spotlight={byType('PATRON')}
                onSaved={() => void fetchSpotlights()}
            />
            <SpotlightCard
                key={cardKey('PERSONALITY')}
                type="PERSONALITY"
                spotlight={byType('PERSONALITY')}
                onSaved={() => void fetchSpotlights()}
            />
        </div>
    );
}
