'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import {
    Loader2,
    Trash2,
    Pencil,
    X,
    Eye,
    EyeOff,
    ExternalLink,
    HardDrive,
    Image as ImageIcon,
} from 'lucide-react';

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

type SourceKind = 'drive' | 'photos';

// What the admin was creating/editing when they left for Google's consent
// screen — survives the full-page OAuth redirect.
interface SourceDraft {
    title: string;
    eventDate?: string;
    /** Set when re-linking an existing collection instead of creating one. */
    collectionId?: string;
}

// An authorization that came back from /gallery/source/callback, being
// finished in this session (Drive: open the Picker; Photos: wait for the
// hosted pick, then import).
interface SourceFlow {
    kind: SourceKind;
    pendingId: string;
    draft: SourceDraft;
    email?: string | null;
    pickerUri?: string;
    pollIntervalMs?: number;
    mediaItemsSet?: boolean;
    importing?: boolean;
    error?: string;
}

const API_ROOT = process.env.NEXT_PUBLIC_BACKEND_API_URL || '/api';
const API_BASE = `${API_ROOT}/gallery`;
const PICKER_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_PICKER_API_KEY || '';
const PICKER_APP_ID = process.env.NEXT_PUBLIC_GOOGLE_APP_ID || '';
const DRAFT_KEY = 'galleryPendingDraft';

// --- Minimal Google Picker typings (the widget is loaded at runtime) ------

interface PickerDocsView {
    setSelectFolderEnabled(enabled: boolean): PickerDocsView;
    setMimeTypes(mimeTypes: string): PickerDocsView;
}

interface PickerBuilder {
    addView(view: PickerDocsView): PickerBuilder;
    setOAuthToken(token: string): PickerBuilder;
    setDeveloperKey(key: string): PickerBuilder;
    setAppId(appId: string): PickerBuilder;
    setCallback(cb: (data: Record<string, unknown>) => void): PickerBuilder;
    build(): { setVisible(visible: boolean): void };
}

interface PickerNamespace {
    PickerBuilder: new () => PickerBuilder;
    DocsView: new (viewId?: unknown) => PickerDocsView;
    ViewId: { FOLDERS: unknown };
    Response: { ACTION: string; DOCUMENTS: string };
    Action: { PICKED: string; CANCEL: string };
    Document: { ID: string; NAME: string };
}

declare global {
    interface Window {
        gapi?: { load: (name: string, cb: () => void) => void };
        google?: { picker?: PickerNamespace };
    }
}

let pickerApiPromise: Promise<PickerNamespace> | null = null;

// Loads Google's Picker widget (api.js + the picker module) exactly once.
function loadPickerApi(): Promise<PickerNamespace> {
    if (pickerApiPromise) return pickerApiPromise;
    pickerApiPromise = new Promise<PickerNamespace>((resolve, reject) => {
        const onGapi = () => {
            window.gapi!.load('picker', () => {
                const picker = window.google?.picker;
                if (picker) resolve(picker);
                else reject(new Error('Google Picker failed to load'));
            });
        };
        if (window.gapi) {
            onGapi();
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://apis.google.com/js/api.js';
        script.async = true;
        script.onload = onGapi;
        script.onerror = () => reject(new Error('Could not load Google Picker'));
        document.head.appendChild(script);
    });
    pickerApiPromise.catch(() => {
        pickerApiPromise = null;
    });
    return pickerApiPromise;
}

const toDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : '');

// Drive-proxied covers come back as paths relative to the API base
const coverSrc = (url: string) =>
    url.startsWith('/') ? `${API_ROOT}${url}?sz=w160` : url;

export default function GalleryPanel() {
    const [collections, setCollections] = useState<GalleryCollection[]>([]);
    const [loading, setLoading] = useState(true);

    // Collection create / edit / delete state
    const [newTitle, setNewTitle] = useState('');
    const [newDate, setNewDate] = useState('');
    const [editingCollection, setEditingCollection] = useState<GalleryCollection | null>(null);
    const [editColTitle, setEditColTitle] = useState('');
    const [editColDate, setEditColDate] = useState('');
    const [editColSortOrder, setEditColSortOrder] = useState('0');
    const [editColLoading, setEditColLoading] = useState(false);
    const [collectionToDelete, setCollectionToDelete] = useState<GalleryCollection | null>(null);
    const [deleteColLoading, setDeleteColLoading] = useState(false);

    // In-progress Google authorization (set when we come back from consent)
    const [sourceFlow, setSourceFlow] = useState<SourceFlow | null>(null);
    const pickerOpenedFor = useRef<string | null>(null);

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

    // Handle the return from Google's consent screen: pick up the pendingId
    // (or the error) from the query, restore the stashed draft, and scrub
    // the query so a refresh doesn't repeat the flow.
    useEffect(() => {
        const timer = setTimeout(() => {
            const params = new URLSearchParams(window.location.search);
            const google = params.get('google');
            const pending = params.get('pending');
            const kind = params.get('kind');

            if (google === 'error') {
                const reason = params.get('reason');
                toast.error(`Google authorization failed${reason ? ` (${reason})` : ''}.`);
                sessionStorage.removeItem(DRAFT_KEY);
            } else if (pending && (kind === 'drive' || kind === 'photos')) {
                const rawDraft = sessionStorage.getItem(DRAFT_KEY);
                if (!rawDraft) {
                    toast.error('This Google authorization lost its collection details — start again.');
                } else {
                    setSourceFlow({ kind, pendingId: pending, draft: JSON.parse(rawDraft) as SourceDraft });
                }
            } else if (!google) {
                return;
            }

            ['google', 'reason', 'panel', 'pending', 'kind'].forEach((k) => params.delete(k));
            const qs = params.toString();
            window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => void fetchAll(), 0);
        return () => clearTimeout(timer);
    }, [fetchAll]);

    const finishSourceFlow = useCallback(() => {
        sessionStorage.removeItem(DRAFT_KEY);
        pickerOpenedFor.current = null;
        setSourceFlow(null);
    }, []);

    // Creates (or re-links) the Drive collection once a folder was picked.
    const submitDrivePick = useCallback(
        async (flow: SourceFlow, folderId: string, folderName: string) => {
            const isRebind = Boolean(flow.draft.collectionId);
            const url = isRebind
                ? `${API_BASE}/collections/${flow.draft.collectionId}/drive`
                : `${API_BASE}/collections/drive`;
            const body = isRebind
                ? { pendingId: flow.pendingId, driveFolderId: folderId, driveFolderName: folderName }
                : {
                      title: flow.draft.title,
                      ...(flow.draft.eventDate && { eventDate: flow.draft.eventDate }),
                      pendingId: flow.pendingId,
                      driveFolderId: folderId,
                      driveFolderName: folderName,
                  };
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(body),
            });
            if (!res.ok) {
                const resBody = await res.json().catch(() => null);
                throw new Error(resBody?.message || `Error ${res.status}: Saving the folder failed`);
            }
            toast.success(
                isRebind
                    ? 'Drive folder updated — photos load live from the new folder'
                    : 'Collection created — photos load live from the Drive folder',
            );
            setNewTitle('');
            setNewDate('');
            finishSourceFlow();
            void fetchAll();
        },
        [fetchAll, finishSourceFlow],
    );

    // Drive flow: fetch the short-lived Picker token and open the folder
    // Picker as soon as we're back from consent.
    const openDrivePicker = useCallback(
        async (flow: SourceFlow) => {
            try {
                const res = await fetch(`${API_BASE}/source/pending/${flow.pendingId}`, {
                    credentials: 'include',
                });
                if (!res.ok) throw new Error('The Google authorization expired — start again.');
                const pending = (await res.json()) as { accessToken: string; email: string | null };

                const picker = await loadPickerApi();
                const view = new picker.DocsView(picker.ViewId.FOLDERS)
                    .setSelectFolderEnabled(true)
                    .setMimeTypes('application/vnd.google-apps.folder');
                new picker.PickerBuilder()
                    .addView(view)
                    .setOAuthToken(pending.accessToken)
                    .setDeveloperKey(PICKER_API_KEY)
                    .setAppId(PICKER_APP_ID)
                    .setCallback((data) => {
                        const action = data[picker.Response.ACTION];
                        if (action === picker.Action.PICKED) {
                            const docs = data[picker.Response.DOCUMENTS] as Array<
                                Record<string, string>
                            >;
                            const doc = docs?.[0];
                            if (!doc) return;
                            void submitDrivePick(
                                flow,
                                doc[picker.Document.ID],
                                doc[picker.Document.NAME] ?? 'Drive folder',
                            ).catch((err: unknown) => {
                                toast.error(
                                    err instanceof Error ? err.message : 'Saving the folder failed.',
                                );
                                // Let the admin reopen the picker and retry.
                                pickerOpenedFor.current = null;
                                setSourceFlow((prev) => (prev ? { ...prev } : prev));
                            });
                        }
                    })
                    .build()
                    .setVisible(true);
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : 'Could not open the Google Picker.';
                setSourceFlow((prev) => (prev ? { ...prev, error: message } : prev));
            }
        },
        [submitDrivePick],
    );

    useEffect(() => {
        if (sourceFlow?.kind !== 'drive' || sourceFlow.error) return;
        const key = `${sourceFlow.pendingId}`;
        if (pickerOpenedFor.current === key) return;
        pickerOpenedFor.current = key;
        void openDrivePicker(sourceFlow);
    }, [sourceFlow, openDrivePicker]);

    // Photos flow: poll the pending authorization until the admin finished
    // picking in Google's hosted Photos Picker tab.
    useEffect(() => {
        if (sourceFlow?.kind !== 'photos' || sourceFlow.mediaItemsSet || sourceFlow.importing) return;
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout>;

        const poll = async () => {
            try {
                const res = await fetch(`${API_BASE}/source/pending/${sourceFlow.pendingId}`, {
                    credentials: 'include',
                });
                if (res.status === 404) {
                    throw new Error('The Google authorization expired — start again.');
                }
                if (!res.ok) throw new Error(`Error ${res.status} while checking the pick`);
                const pending = (await res.json()) as {
                    pickerUri?: string;
                    pollIntervalMs?: number;
                    mediaItemsSet?: boolean;
                    email?: string | null;
                };
                if (cancelled) return;
                setSourceFlow((prev) =>
                    prev
                        ? {
                              ...prev,
                              pickerUri: pending.pickerUri ?? prev.pickerUri,
                              pollIntervalMs: pending.pollIntervalMs ?? prev.pollIntervalMs,
                              mediaItemsSet: pending.mediaItemsSet,
                              email: pending.email ?? prev.email,
                          }
                        : prev,
                );
                if (!pending.mediaItemsSet) {
                    timer = setTimeout(() => void poll(), pending.pollIntervalMs ?? 5000);
                }
            } catch (err: unknown) {
                if (cancelled) return;
                const message = err instanceof Error ? err.message : 'Lost track of the Google pick.';
                setSourceFlow((prev) => (prev ? { ...prev, error: message } : prev));
            }
        };
        void poll();
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [sourceFlow?.kind, sourceFlow?.pendingId, sourceFlow?.mediaItemsSet, sourceFlow?.importing]);

    const handlePhotosImport = async () => {
        if (!sourceFlow) return;
        setSourceFlow({ ...sourceFlow, importing: true, error: undefined });
        try {
            const res = await fetch(`${API_BASE}/collections/photos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    title: sourceFlow.draft.title,
                    ...(sourceFlow.draft.eventDate && { eventDate: sourceFlow.draft.eventDate }),
                    pendingId: sourceFlow.pendingId,
                }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Import failed`);
            }
            const created = (await res.json()) as { imported: number; skipped: number };
            toast.success(
                `Imported ${created.imported} photo${created.imported === 1 ? '' : 's'}` +
                    (created.skipped ? ` (${created.skipped} skipped)` : ''),
            );
            setNewTitle('');
            setNewDate('');
            finishSourceFlow();
            void fetchAll();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Import failed.';
            setSourceFlow((prev) => (prev ? { ...prev, importing: false, error: message } : prev));
        }
    };

    // Kicks off a Google authorization: stash what we're doing, then leave
    // for the consent screen (full-page redirect, like the old connect flow).
    const startSourceFlow = (kind: SourceKind, draft: SourceDraft) => {
        if (!draft.collectionId && !draft.title.trim()) {
            toast.error('Give the collection a title first.');
            return;
        }
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        window.location.href = `${API_BASE}/source/${kind}/authorize`;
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
            toast.success('Collection removed — the photos at Google are untouched');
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
                    Photos come from your Google account
                </h3>
                <ol className="text-xs text-ink-muted space-y-1.5 list-decimal list-inside">
                    <li>Give the collection a title (and event date), then choose a source below.</li>
                    <li>
                        <strong>Google Drive</strong> — Google asks for your consent, then you pick one
                        folder. The site only ever sees that folder, and photos added to it later appear
                        automatically.
                    </li>
                    <li>
                        <strong>Google Photos</strong> — you pick photos in Google Photos and they are
                        imported once. Adding more later means picking again.
                    </li>
                </ol>
            </div>

            {/* COLLECTIONS */}
            <div className="bg-card rounded-md border border-line p-5 mb-6">
                <h3 className="text-[11px] font-bold text-ink-faint uppercase tracking-wider mb-4">
                    Collections
                </h3>
                <div className="flex flex-col gap-3 mb-5">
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
                    <div className="flex flex-col md:flex-row gap-3">
                        <button
                            type="button"
                            onClick={() =>
                                startSourceFlow('drive', {
                                    title: newTitle,
                                    ...(newDate && { eventDate: newDate }),
                                })
                            }
                            className="flex-1 bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all flex items-center gap-2 justify-center"
                        >
                            <HardDrive className="h-4 w-4" />
                            Add via Google Drive
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                startSourceFlow('photos', {
                                    title: newTitle,
                                    ...(newDate && { eventDate: newDate }),
                                })
                            }
                            className="flex-1 bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all flex items-center gap-2 justify-center"
                        >
                            <ImageIcon className="h-4 w-4" />
                            Add via Google Photos
                        </button>
                    </div>
                </div>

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

            {/* GOOGLE SOURCE FLOW MODAL (finishing an authorization) */}
            {sourceFlow && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
                    <div className="relative w-full max-w-sm bg-card rounded-lg border border-line shadow-2xl p-8">
                        <button
                            onClick={finishSourceFlow}
                            disabled={sourceFlow.importing}
                            className="absolute top-6 right-6 p-2 hover:bg-panel-alt rounded-full transition-colors text-ink-faint hover:text-ink disabled:opacity-30"
                        >
                            <X className="h-5 w-5" />
                        </button>
                        <h3 className="font-display text-lg font-bold text-ink mb-2">
                            {sourceFlow.kind === 'drive' ? 'Pick a Drive folder' : 'Pick photos in Google Photos'}
                        </h3>
                        <p className="text-xs text-ink-muted mb-5">
                            {sourceFlow.draft.collectionId
                                ? 'Re-linking this collection.'
                                : `For the new collection “${sourceFlow.draft.title}”.`}
                            {sourceFlow.email ? ` Authorized as ${sourceFlow.email}.` : ''}
                        </p>

                        {sourceFlow.error ? (
                            <p className="text-sm text-danger mb-4">{sourceFlow.error}</p>
                        ) : sourceFlow.kind === 'drive' ? (
                            <div className="flex items-center gap-2 text-sm text-ink-muted mb-4">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Opening the Google folder picker…
                            </div>
                        ) : sourceFlow.importing ? (
                            <div className="flex items-center gap-2 text-sm text-ink-muted mb-4">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Importing photos — this can take a minute…
                            </div>
                        ) : (
                            <div className="space-y-3 mb-4">
                                <a
                                    href={sourceFlow.pickerUri ?? '#'}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={`w-full inline-flex items-center gap-2 justify-center bg-navy-950 text-ink-inverse text-xs font-bold rounded-md px-4 py-2.5 hover:bg-navy-900 transition-all ${sourceFlow.pickerUri ? '' : 'opacity-50 pointer-events-none'}`}
                                >
                                    <ImageIcon className="h-3.5 w-3.5" />
                                    Open Google Photos to pick
                                    <ExternalLink className="h-3 w-3" />
                                </a>
                                <div className="flex items-center gap-2 text-xs text-ink-faint">
                                    {sourceFlow.mediaItemsSet ? (
                                        'Photos picked — ready to import.'
                                    ) : (
                                        <>
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            Waiting for you to finish picking in the Google Photos tab…
                                        </>
                                    )}
                                </div>
                            </div>
                        )}

                        {sourceFlow.kind === 'drive' && !sourceFlow.error && (
                            <button
                                onClick={() => {
                                    pickerOpenedFor.current = null;
                                    setSourceFlow((prev) => (prev ? { ...prev } : prev));
                                }}
                                className="w-full py-2.5 border border-line text-ink-muted rounded-md font-semibold text-xs hover:bg-panel-alt transition-all"
                            >
                                Reopen the folder picker
                            </button>
                        )}
                        {sourceFlow.kind === 'photos' && !sourceFlow.error && (
                            <button
                                onClick={() => void handlePhotosImport()}
                                disabled={!sourceFlow.mediaItemsSet || sourceFlow.importing}
                                className="w-full py-3 bg-navy-950 text-ink-inverse rounded-md font-bold text-sm hover:bg-navy-900 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {sourceFlow.importing && <Loader2 className="h-4 w-4 animate-spin" />}
                                Import the picked photos
                            </button>
                        )}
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
                                <label className={labelClass}>Drive folder</label>
                                <button
                                    type="button"
                                    disabled={editColLoading}
                                    onClick={() =>
                                        startSourceFlow('drive', {
                                            title: editingCollection.title,
                                            collectionId: editingCollection.id,
                                        })
                                    }
                                    className="w-full inline-flex items-center gap-2 justify-center border border-line text-ink-muted text-xs font-bold rounded-md px-4 py-2.5 hover:bg-panel-alt transition-all disabled:opacity-40"
                                >
                                    <HardDrive className="h-3.5 w-3.5" />
                                    {editingCollection.driveFolderName
                                        ? `Change folder (now “${editingCollection.driveFolderName}”)`
                                        : 'Link a Drive folder'}
                                </button>
                                <p className="text-[11px] text-ink-faint">
                                    Google will ask for consent again, then you pick the folder.
                                </p>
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
                            &ldquo;{collectionToDelete.title}&rdquo; will be removed from the public gallery. Your
                            photos at Google are not touched.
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
