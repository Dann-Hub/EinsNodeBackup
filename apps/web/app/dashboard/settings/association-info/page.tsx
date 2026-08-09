'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Upload, RotateCcw, Save, Building2, Palette, ArrowRight } from 'lucide-react';
import Link from 'next/link';

const API = process.env.NEXT_PUBLIC_BACKEND_API_URL;

type FieldType = 'text' | 'longtext' | 'color' | 'url' | 'font';
type Group = 'identity' | 'seo' | 'contact' | 'color' | 'typography' | 'shape';

interface BrandingField {
    key: string;
    label: string;
    type: FieldType;
    group: Group;
    default: string;
    help?: string;
}

const GROUP_LABELS: Record<Group, { title: string; blurb: string }> = {
    identity: { title: 'Identity', blurb: 'Name and marks shown across the site, emails and receipts.' },
    seo: { title: 'Site & search', blurb: 'Canonical URL and the text search engines and social cards show.' },
    contact: { title: 'Contact', blurb: 'Rendered in the public footer. Leave blank to hide a row.' },
    color: { title: 'Colours', blurb: 'Applied live to both the public site and this dashboard.' },
    typography: { title: 'Typography', blurb: 'Fonts are bundled with the app, so only these are selectable.' },
    shape: { title: 'Shape', blurb: 'Corner radius across both design systems.' },
};

// Colour and typography live in the Appearance designer instead — those are
// judged by looking at the result, which a form cannot show. Everything left
// here is text or an upload, where a form is the better control.
const GROUP_ORDER: Group[] = ['identity', 'seo', 'contact'];
const IMAGE_KEYS = ['brand.logoUrl', 'brand.faviconUrl', 'brand.ogImageUrl'];

export default function AssociationInfoPage() {
    const [fields, setFields] = useState<BrandingField[]>([]);
    const [fonts, setFonts] = useState<{ display: string[]; body: string[] }>({ display: [], body: [] });
    const [values, setValues] = useState<Record<string, string>>({});
    const [initial, setInitial] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const uploadRefs = useRef<Record<string, HTMLInputElement | null>>({});

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [metaRes, valueRes] = await Promise.all([
                fetch(`${API}/branding/fields`, { credentials: 'include' }),
                fetch(`${API}/branding`, { credentials: 'include' }),
            ]);
            if (!metaRes.ok || !valueRes.ok) throw new Error('Request failed');

            const meta = await metaRes.json();
            const current = await valueRes.json();

            setFields(meta.fields ?? []);
            setFonts(meta.fonts ?? { display: [], body: [] });
            setValues(current);
            setInitial(current);
            setLoadError(null);
        } catch {
            setLoadError('Could not load branding settings.');
        } finally {
            setLoading(false);
        }
    }, []);

    // Deferred a tick: calling load() synchronously in the effect sets state
    // during the effect flush and cascades an extra render pass.
    useEffect(() => {
        const t = setTimeout(() => { void load(); }, 0);
        return () => clearTimeout(t);
    }, [load]);

    // Only send what actually changed, so an untouched field keeps falling
    // back to its default rather than being pinned to the default's value.
    const dirty = useMemo(
        () => Object.keys(values).filter((k) => values[k] !== initial[k]),
        [values, initial],
    );

    const save = async () => {
        if (!dirty.length) return;
        setSaving(true);
        try {
            const res = await fetch(`${API}/branding`, {
                method: 'PUT',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    values: Object.fromEntries(dirty.map((k) => [k, values[k]])),
                }),
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body?.message || 'Save failed');

            setValues(body);
            setInitial(body);
            toast.success('Branding updated. Public pages refresh within a minute.');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not save branding');
        } finally {
            setSaving(false);
        }
    };

    const upload = async (key: string, file: File) => {
        const form = new FormData();
        form.append('image', file);
        form.append('key', key);
        try {
            const res = await fetch(`${API}/branding/image`, {
                method: 'POST', credentials: 'include', body: form,
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body?.message || 'Upload failed');

            setValues((v) => ({ ...v, [key]: body.url }));
            setInitial((v) => ({ ...v, [key]: body.url }));
            toast.success('Image uploaded.');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not upload image');
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-24 text-ink-faint">
                <Loader2 className="animate-spin" size={22} />
            </div>
        );
    }

    return (
        <div className="max-w-4xl space-y-6 p-6">
            <div className="flex items-center gap-3 border-b border-line pb-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-navy-950 text-amber-accent">
                    <Building2 size={20} />
                </div>
                <div>
                    <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Association Info</h1>
                    <p className="mt-1 text-[13px] text-ink-muted">
                        Everything here is specific to your association. Blank fields fall back to a sensible default.
                    </p>
                </div>
                <button
                    onClick={save}
                    disabled={!dirty.length || saving}
                    className="ml-auto inline-flex items-center gap-2 rounded-md border border-navy-950 bg-navy-950 px-5 py-2.5 text-[13px] font-semibold text-ink-inverse transition-all hover:bg-navy-900 active:scale-95 disabled:border-line disabled:bg-card disabled:text-ink-faint"
                >
                    {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                    {dirty.length ? `Save ${dirty.length} change${dirty.length > 1 ? 's' : ''}` : 'Saved'}
                </button>
            </div>

            {loadError && (
                <div className="flex items-center gap-3 rounded-md border border-danger/30 bg-danger/10 p-4 text-[13px] text-danger">
                    <span className="flex-1">{loadError}</span>
                    <button onClick={() => void load()} className="font-semibold hover:underline">Retry</button>
                </div>
            )}

            <Link
                href="/dashboard/settings/appearance"
                className="flex items-center justify-between gap-4 rounded-md border border-line bg-card p-6 transition-colors hover:border-navy-900"
            >
                <span>
                    <span className="flex items-center gap-2 font-display text-lg font-bold text-ink">
                        <Palette className="h-4 w-4" />
                        Appearance
                    </span>
                    <span className="mt-1 block text-[12px] text-ink-muted">
                        Colours and fonts, with a live preview of the public site, dashboard,
                        receipts and emails.
                    </span>
                </span>
                <ArrowRight className="h-4 w-4 flex-none text-ink-faint" />
            </Link>

            {GROUP_ORDER.map((group) => {
                const groupFields = fields.filter((f) => f.group === group);
                if (!groupFields.length) return null;

                return (
                    <section key={group} className="rounded-md border border-line bg-card p-6">
                        <h2 className="font-display text-lg font-bold text-ink">{GROUP_LABELS[group].title}</h2>
                        <p className="mb-5 mt-1 text-[12px] text-ink-muted">{GROUP_LABELS[group].blurb}</p>

                        <div className={group === 'color' ? 'grid gap-4 sm:grid-cols-2' : 'space-y-4'}>
                            {groupFields.map((f) => {
                                const value = values[f.key] ?? '';
                                const isImage = IMAGE_KEYS.includes(f.key);

                                return (
                                    <div key={f.key}>
                                        <label className="mb-1 block text-[13px] font-semibold text-ink">{f.label}</label>

                                        {f.type === 'color' ? (
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="color"
                                                    value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : f.default}
                                                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value.toUpperCase() }))}
                                                    className="h-9 w-12 cursor-pointer rounded border border-line bg-card"
                                                />
                                                <input
                                                    value={value}
                                                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                                                    className="w-32 rounded-md border border-line bg-card px-3 py-2 font-mono text-[13px] text-ink outline-none transition-all focus:border-navy-900"
                                                />
                                            </div>
                                        ) : f.type === 'font' ? (
                                            <select
                                                value={value}
                                                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                                                className="w-full rounded-md border border-line bg-card px-3 py-2 text-[13px] text-ink outline-none transition-all focus:border-navy-900"
                                            >
                                                {(f.key === 'brand.font.display' ? fonts.display : fonts.body).map((name) => (
                                                    <option key={name} value={name}>{name}</option>
                                                ))}
                                            </select>
                                        ) : f.type === 'longtext' ? (
                                            <textarea
                                                rows={3}
                                                value={value}
                                                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                                                className="w-full rounded-md border border-line bg-card px-3 py-2 text-[13px] text-ink outline-none transition-all focus:border-navy-900"
                                            />
                                        ) : (
                                            <div className="flex items-center gap-2">
                                                <input
                                                    value={value}
                                                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                                                    className="flex-1 rounded-md border border-line bg-card px-3 py-2 text-[13px] text-ink outline-none transition-all focus:border-navy-900"
                                                />
                                                {isImage && (
                                                    <>
                                                        <input
                                                            ref={(el) => { uploadRefs.current[f.key] = el; }}
                                                            type="file"
                                                            accept="image/*"
                                                            hidden
                                                            onChange={(e) => {
                                                                const file = e.target.files?.[0];
                                                                if (file) void upload(f.key, file);
                                                                e.target.value = '';
                                                            }}
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => uploadRefs.current[f.key]?.click()}
                                                            className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-2 text-[12px] font-semibold text-ink transition-all hover:bg-panel-alt"
                                                        >
                                                            <Upload size={14} /> Upload
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        )}

                                        <div className="mt-1 flex items-baseline gap-2">
                                            {f.help && <p className="text-[12px] text-ink-faint">{f.help}</p>}
                                            {value !== f.default && (
                                                <button
                                                    type="button"
                                                    onClick={() => setValues((v) => ({ ...v, [f.key]: f.default }))}
                                                    className="inline-flex items-center gap-1 text-[12px] text-ink-faint hover:text-ink"
                                                >
                                                    <RotateCcw size={11} /> reset
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                );
            })}
        </div>
    );
}
