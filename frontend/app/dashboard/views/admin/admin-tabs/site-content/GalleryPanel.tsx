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
    Upload,
    Images,
    ImageIcon,
} from 'lucide-react';

interface GalleryCollection {
    id: string;
    title: string;
    slug: string;
    category: string | null;
    eventDate: string | null;
    coverImageUrl: string | null;
    published: boolean;
    sortOrder: number;
    photoCount: number;
}

type SourceKind = 'drive' | 'photos';

// Predefined categories — the public gallery's filter tabs.
const GALLERY_CATEGORIES = ['Events', 'Outreach', 'Socials', 'Ceremonies'];

// What the admin was creating/editing when they left for Google's consent
// screen — survives the full-page OAuth redirect.
interface SourceDraft {
    title: string;
    category?: string;
    eventDate?: string;
    /** Set when re-linking an existing collection instead of creating one. */
    collectionId?: string;
}

interface DrivePreviewFile {
    id: string;
    name?: string;
    mimeType?: string;
    thumbnailLink?: string;
}

// An authorization that came back from /gallery/source/callback, being
// finished in this session (Drive: pick the photo folder in the Picker,
// preview its images, then import; Photos: wait for the hosted pick, then
// import).
interface SourceFlow {
    kind: SourceKind;
    pendingId: string;
    draft: SourceDraft;
    email?: string | null;
    pickerUri?: string;
    pollIntervalMs?: number;
    mediaItemsSet?: boolean;
    /** Drive only: the picked folder and its listed images, pre-import. */
    folder?: { id: string; name?: string };
    previewFiles?: DrivePreviewFile[];
    importing?: boolean;
    error?: string;
}

// A device photo staged in the dropzone, waiting for "Upload".
interface StagedPhoto {
    id: string;
    file: File;
    /** Object URL for the thumbnail preview — revoked when unstaged. */
    url: string;
}

interface UploadProgress {
    done: number;
    total: number;
}

const API_ROOT = process.env.NEXT_PUBLIC_BACKEND_API_URL || '/api';
const API_BASE = `${API_ROOT}/gallery`;
const PICKER_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_PICKER_API_KEY || '';
const PICKER_APP_ID = process.env.NEXT_PUBLIC_GOOGLE_APP_ID || '';
const DRAFT_KEY = 'galleryPendingDraft';

// Matches the backend's imageUploadOptions (JPEG/PNG/GIF/WEBP, 5MB each).
const UPLOAD_ACCEPT = 'image/jpeg,image/png,image/gif,image/webp';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
// Files per request: 5 × 5MB stays well under Cloud Run's 32MB body cap.
const UPLOAD_BATCH_SIZE = 5;

// --- Minimal Google Picker typings (the widget is loaded at runtime) ------

interface PickerDocsView {
    setIncludeFolders(include: boolean): PickerDocsView;
    setSelectFolderEnabled(enabled: boolean): PickerDocsView;
    setMimeTypes(mimeTypes: string): PickerDocsView;
    setOwnedByMe(ownedByMe: boolean): PickerDocsView;
    setLabel?: (label: string) => PickerDocsView;
}

interface PickerBuilder {
    addView(view: PickerDocsView): PickerBuilder;
    enableFeature(feature: unknown): PickerBuilder;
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

// --- Google brand icons (inline; lucide has no branded marks) --------------

const GoogleDriveIcon = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 192 192" fill="none" aria-hidden="true">
        <mask
            id="gdrv-mask"
            width="168"
            height="154"
            x="12"
            y="18"
            maskUnits="userSpaceOnUse"
            style={{ maskType: 'alpha' }}
        >
            <path
                fill="#b43333"
                d="M63.09 37c14.626-25.333 51.193-25.334 65.819 0l45.033 78c14.626 25.334-3.657 57.001-32.91 57.001H50.967c-29.253 0-47.536-31.667-32.91-57.001z"
            />
        </mask>
        <g mask="url(#gdrv-mask)">
            <path fill="url(#gdrv-b)" d="M206.905 172.02h-91.888l-19.015-32.934 45.944-79.578z" />
            <path
                fill="url(#gdrv-c)"
                d="M-14.919 172.006 50.04 59.494v.002L31.032 92.422h38.02L115 172.004l-129.918.001z"
            />
            <path fill="url(#gdrv-d)" d="M96.007-20.085 141.954 59.5l-19.011 32.928H31.048z" />
        </g>
        <defs>
            <linearGradient
                id="gdrv-b"
                x1="193.6"
                x2="103.09"
                y1="165.6"
                y2="111.21"
                gradientUnits="userSpaceOnUse"
            >
                <stop offset=".09" stopColor="#ffe921" />
                <stop offset="1" stopColor="#fec700" />
            </linearGradient>
            <linearGradient
                id="gdrv-c"
                x1="114.4"
                x2="15.53"
                y1="181.61"
                y2="121.8"
                gradientUnits="userSpaceOnUse"
            >
                <stop offset=".15" stopColor="#a9a8ff" />
                <stop offset=".33" stopColor="#6d97ff" />
                <stop offset=".48" stopColor="#3186ff" />
            </linearGradient>
            <linearGradient
                id="gdrv-d"
                x1="128.88"
                x2="28.7"
                y1="37.88"
                y2="84.64"
                gradientUnits="userSpaceOnUse"
            >
                <stop offset=".55" stopColor="#0ebc5f" />
                <stop offset=".85" stopColor="#78c9ff" />
            </linearGradient>
        </defs>
    </svg>
);

const GooglePhotosIcon = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="#4285F4" aria-hidden="true">
        <path d="M12.678 16.672c0 2.175.002 4.565-.001 6.494-.001.576-.244.814-.817.833-7.045.078-8.927-7.871-4.468-11.334-1.95.016-4.019.007-5.986.007-1.351 0-1.414-.01-1.405-1.351.258-6.583 7.946-8.275 11.323-3.936L11.308.928c-.001-.695.212-.906.906-.925 6.409-.187 9.16 7.308 4.426 11.326l6.131.002c1.097 0 1.241.105 1.228 1.217-.223 6.723-7.802 8.376-11.321 4.124zm.002-15.284l-.003 9.972c6.56-.465 6.598-9.532.003-9.972zm-1.36 21.224l-.001-9.97c-6.927.598-6.29 9.726.002 9.97zM1.4 11.315l9.95.008c-.527-6.829-9.762-6.367-9.95-.008zm11.238 1.365c.682 6.875 9.67 6.284 9.977.01z" />
    </svg>
);

const toDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : '');

const formatEventDate = (iso: string | null) =>
    iso
        ? new Date(iso).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
          })
        : null;

// Drive-proxied covers come back as paths relative to the API base
const coverSrc = (url: string) =>
    url.startsWith('/') ? `${API_ROOT}${url}?sz=w480` : url;

export default function GalleryPanel() {
    const [collections, setCollections] = useState<GalleryCollection[]>([]);
    const [loading, setLoading] = useState(true);

    // Collection create / edit / delete state
    const [newTitle, setNewTitle] = useState('');
    const [newCategory, setNewCategory] = useState('');
    const [newDate, setNewDate] = useState('');
    const [editingCollection, setEditingCollection] = useState<GalleryCollection | null>(null);
    const [editColTitle, setEditColTitle] = useState('');
    const [editColCategory, setEditColCategory] = useState('');
    const [editColDate, setEditColDate] = useState('');
    const [editColSortOrder, setEditColSortOrder] = useState('0');
    const [editColLoading, setEditColLoading] = useState(false);
    const [collectionToDelete, setCollectionToDelete] = useState<GalleryCollection | null>(null);
    const [deleteColLoading, setDeleteColLoading] = useState(false);

    // In-progress Google authorization (set when we come back from consent)
    const [sourceFlow, setSourceFlow] = useState<SourceFlow | null>(null);
    const pickerOpenedFor = useRef<string | null>(null);

    // Local (device) uploads: photos staged in the dropzone, drag state,
    // and per-flow progress (create form vs. edit modal).
    const [staged, setStaged] = useState<StagedPhoto[]>([]);
    const [dragging, setDragging] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
    const [editUploadProgress, setEditUploadProgress] = useState<UploadProgress | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const editFileInputRef = useRef<HTMLInputElement>(null);
    const stagedRef = useRef<StagedPhoto[]>([]);
    useEffect(() => {
        stagedRef.current = staged;
    }, [staged]);
    // Release the preview object URLs when the panel unmounts.
    useEffect(
        () => () => stagedRef.current.forEach((p) => URL.revokeObjectURL(p.url)),
        [],
    );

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

    // Binds the picked Drive folder to a new or existing collection — the
    // photos stay in Drive and are listed live by the backend with the
    // collection's own credential.
    const submitDrivePick = useCallback(
        async (flow: SourceFlow, folderId: string, folderName?: string) => {
            setSourceFlow((prev) => (prev ? { ...prev, importing: true } : prev));
            const isExisting = Boolean(flow.draft.collectionId);
            const url = isExisting
                ? `${API_BASE}/collections/${flow.draft.collectionId}/drive`
                : `${API_BASE}/collections/drive`;
            const pick = {
                pendingId: flow.pendingId,
                driveFolderId: folderId,
                driveFolderName: folderName || 'Drive folder',
            };
            const body = isExisting
                ? pick
                : {
                      title: flow.draft.title,
                      ...(flow.draft.category && { category: flow.draft.category }),
                      ...(flow.draft.eventDate && { eventDate: flow.draft.eventDate }),
                      ...pick,
                  };
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(body),
            });
            if (!res.ok) {
                const resBody = await res.json().catch(() => null);
                throw new Error(resBody?.message || `Error ${res.status}: Linking failed`);
            }
            const count = flow.previewFiles?.length;
            toast.success(
                `Linked “${folderName || 'Drive folder'}”${count ? ` — ${count} photo${count === 1 ? '' : 's'} live from Drive` : ''}`,
            );
            setNewTitle('');
            setNewDate('');
            finishSourceFlow();
            void fetchAll();
        },
        [fetchAll, finishSourceFlow],
    );

    // Lists the picked folder's images with the short-lived drive.readonly
    // token (same query the backend import runs) so the admin can preview
    // what will be imported before confirming.
    const previewDriveFolder = useCallback(
        async (
            flow: SourceFlow,
            accessToken: string,
            folderId: string,
            folderName?: string,
        ) => {
            const files: DrivePreviewFile[] = [];
            let pageToken: string | undefined;
            do {
                const params = new URLSearchParams({
                    q: `'${folderId}' in parents and mimeType contains 'image/' and trashed = false`,
                    fields: 'nextPageToken,files(id,name,mimeType,thumbnailLink)',
                    orderBy: 'name',
                    pageSize: '100',
                    supportsAllDrives: 'true',
                    includeItemsFromAllDrives: 'true',
                    ...(pageToken ? { pageToken } : {}),
                });
                const res = await fetch(
                    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
                    { headers: { Authorization: `Bearer ${accessToken}` } },
                );
                if (!res.ok) throw new Error(`Drive listing failed (HTTP ${res.status})`);
                const page = (await res.json()) as {
                    files?: DrivePreviewFile[];
                    nextPageToken?: string;
                };
                files.push(...(page.files ?? []));
                pageToken = page.nextPageToken;
            } while (pageToken && files.length < 1000);

            setSourceFlow((prev) =>
                prev && prev.pendingId === flow.pendingId
                    ? files.length === 0
                        ? {
                              ...prev,
                              error: `No images are visible in “${folderName || folderId}” — pick the folder that directly contains the photos.`,
                          }
                        : {
                              ...prev,
                              folder: { id: folderId, name: folderName },
                              previewFiles: files,
                          }
                    : prev,
            );
        },
        [],
    );

    // Drive flow: fetch the short-lived Picker token and open the folder
    // Picker as soon as we're back from consent. Picking the folder that
    // holds the photos lets the backend list + import its images in one
    // pass (drive.readonly).
    const openDrivePicker = useCallback(
        async (flow: SourceFlow) => {
            try {
                const res = await fetch(`${API_BASE}/source/pending/${flow.pendingId}`, {
                    credentials: 'include',
                });
                if (!res.ok) throw new Error('The Google authorization expired — start again.');
                const pending = (await res.json()) as { accessToken: string; email: string | null };

                const picker = await loadPickerApi();
                // Two tabs: the admin's own folders and "shared with me" —
                // event photo folders are usually shared by whoever shot them.
                const ownView = new picker.DocsView(picker.ViewId.FOLDERS)
                    .setIncludeFolders(true)
                    .setSelectFolderEnabled(true)
                    .setMimeTypes('application/vnd.google-apps.folder');
                ownView.setLabel?.('My Drive');
                const sharedView = new picker.DocsView(picker.ViewId.FOLDERS)
                    .setOwnedByMe(false)
                    .setIncludeFolders(true)
                    .setSelectFolderEnabled(true)
                    .setMimeTypes('application/vnd.google-apps.folder');
                sharedView.setLabel?.('Shared with me');
                let builder = new picker.PickerBuilder()
                    .addView(ownView)
                    .addView(sharedView)
                    .setOAuthToken(pending.accessToken)
                    .setDeveloperKey(PICKER_API_KEY);
                // Optional under drive.readonly (access is scope-wide, not
                // per-picked-item), but keeps grants attributed to the app.
                if (PICKER_APP_ID) builder = builder.setAppId(PICKER_APP_ID);
                builder
                    .setCallback((data) => {
                        const action = data[picker.Response.ACTION];
                        if (action === picker.Action.PICKED) {
                            const docs = (data[picker.Response.DOCUMENTS] ?? []) as Array<
                                Record<string, string>
                            >;
                            const folder = docs[0];
                            const folderId = folder?.[picker.Document.ID];
                            if (!folderId) return;
                            void previewDriveFolder(
                                flow,
                                pending.accessToken,
                                folderId,
                                folder[picker.Document.NAME],
                            ).catch((err: unknown) => {
                                toast.error(err instanceof Error ? err.message : 'Listing failed.');
                                // Let the admin reopen the picker and retry.
                                pickerOpenedFor.current = null;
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
        [previewDriveFolder],
    );

    useEffect(() => {
        if (
            sourceFlow?.kind !== 'drive' ||
            sourceFlow.error ||
            sourceFlow.importing ||
            sourceFlow.previewFiles
        )
            return;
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
                    ...(sourceFlow.draft.category && { category: sourceFlow.draft.category }),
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

    // --- Local (device) uploads -----------------------------------------

    const stageFiles = (list: FileList | null) => {
        if (!list?.length) return;
        const images = Array.from(list).filter((f) => f.type.startsWith('image/'));
        const tooBig = images.filter((f) => f.size > MAX_UPLOAD_BYTES);
        if (tooBig.length) {
            toast.error(
                `${tooBig.length} photo${tooBig.length === 1 ? ' is' : 's are'} over 5MB and can't be uploaded.`,
            );
        }
        const ok = images.filter((f) => f.size <= MAX_UPLOAD_BYTES);
        if (!ok.length) return;
        setStaged((prev) => [
            ...prev,
            ...ok.map((file) => ({
                id: crypto.randomUUID(),
                file,
                url: URL.createObjectURL(file),
            })),
        ]);
    };

    const removeStaged = (id: string) =>
        setStaged((prev) => {
            const hit = prev.find((p) => p.id === id);
            if (hit) URL.revokeObjectURL(hit.url);
            return prev.filter((p) => p.id !== id);
        });

    const clearStaged = () =>
        setStaged((prev) => {
            prev.forEach((p) => URL.revokeObjectURL(p.url));
            return [];
        });

    // Uploads in small batches so each request stays under the body cap;
    // reports cumulative progress after each batch lands.
    const uploadPhotoBatches = async (
        collectionId: string,
        files: File[],
        onProgress: (done: number) => void,
    ) => {
        let uploaded = 0;
        let skipped = 0;
        for (let i = 0; i < files.length; i += UPLOAD_BATCH_SIZE) {
            const batch = files.slice(i, i + UPLOAD_BATCH_SIZE);
            const form = new FormData();
            batch.forEach((f) => form.append('photos', f));
            const res = await fetch(`${API_BASE}/collections/${collectionId}/photos`, {
                method: 'POST',
                credentials: 'include',
                body: form,
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Upload failed`);
            }
            const out = (await res.json()) as { uploaded: number; skipped: number };
            uploaded += out.uploaded;
            skipped += out.skipped;
            onProgress(i + batch.length);
        }
        return { uploaded, skipped };
    };

    // Create-form flow: make a plain (no Google source) collection, then
    // upload the staged photos into it.
    const handleLocalUpload = async () => {
        if (!newTitle.trim()) {
            toast.error('Give the collection a title first.');
            return;
        }
        if (!staged.length) return;
        setUploadProgress({ done: 0, total: staged.length });
        try {
            const res = await fetch(`${API_BASE}/collections`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    title: newTitle.trim(),
                    ...(newCategory && { category: newCategory }),
                    ...(newDate && { eventDate: newDate }),
                }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Could not create the collection`);
            }
            const collection = (await res.json()) as { id: string; title: string };
            const { uploaded, skipped } = await uploadPhotoBatches(
                collection.id,
                staged.map((p) => p.file),
                (done) => setUploadProgress({ done, total: staged.length }),
            );
            toast.success(
                `Uploaded ${uploaded} photo${uploaded === 1 ? '' : 's'} to “${collection.title}”` +
                    (skipped ? ` (${skipped} failed)` : ''),
            );
            clearStaged();
            setNewTitle('');
            setNewDate('');
            void fetchAll();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Upload failed.');
        } finally {
            setUploadProgress(null);
        }
    };

    // Edit-modal flow: add device photos to the existing collection.
    const handleEditUploadFiles = async (list: FileList | null) => {
        if (!editingCollection || !list?.length) return;
        const files = Array.from(list).filter(
            (f) => f.type.startsWith('image/') && f.size <= MAX_UPLOAD_BYTES,
        );
        if (!files.length) {
            toast.error('Only images up to 5MB each can be uploaded.');
            return;
        }
        if (files.length < list.length) {
            toast.error(`${list.length - files.length} file${list.length - files.length === 1 ? '' : 's'} skipped (not an image, or over 5MB).`);
        }
        setEditUploadProgress({ done: 0, total: files.length });
        try {
            const { uploaded, skipped } = await uploadPhotoBatches(
                editingCollection.id,
                files,
                (done) => setEditUploadProgress({ done, total: files.length }),
            );
            toast.success(
                `Added ${uploaded} photo${uploaded === 1 ? '' : 's'} to “${editingCollection.title}”` +
                    (skipped ? ` (${skipped} failed)` : ''),
            );
            void fetchAll();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Upload failed.');
        } finally {
            setEditUploadProgress(null);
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
                    category: editColCategory || null,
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
                    How photos get added
                </h3>
                <ol className="text-xs text-ink-muted space-y-1.5 list-decimal list-inside">
                    <li>Give the collection a title (and event date), then choose a source below.</li>
                    <li>
                        <strong>Upload from your device</strong> — drag in photos or browse your files.
                        They&rsquo;re uploaded straight to the site.
                    </li>
                    <li>
                        <strong>Google Drive</strong> / <strong>Google Photos</strong> — Google asks for
                        your consent, then you pick the photos in a picker. The site only ever sees the
                        photos you pick.
                    </li>
                    <li>Adding more photos later means adding again (edit the collection).</li>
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
                                placeholder="e.g. Annual General Meeting"
                                value={newTitle}
                                onChange={(e) => setNewTitle(e.target.value)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className={labelClass}>Category</label>
                            <select
                                className={inputClass}
                                value={newCategory}
                                onChange={(e) => setNewCategory(e.target.value)}
                            >
                                <option value="">No category</option>
                                {GALLERY_CATEGORIES.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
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
                    <div className="space-y-1.5">
                        <label className={labelClass}>Add photos from</label>
                        <div
                            onClick={() => fileInputRef.current?.click()}
                            onDragOver={(e) => {
                                e.preventDefault();
                                setDragging(true);
                            }}
                            onDragLeave={(e) => {
                                e.preventDefault();
                                setDragging(false);
                            }}
                            onDrop={(e) => {
                                e.preventDefault();
                                setDragging(false);
                                stageFiles(e.dataTransfer.files);
                            }}
                            className={`border-2 border-dashed rounded-xl px-6 py-7 text-center cursor-pointer transition-all ${
                                dragging ? 'border-navy-900 bg-panel-alt' : 'border-line bg-panel hover:bg-panel-alt'
                            }`}
                        >
                            <div className="h-11 w-11 mx-auto mb-2.5 rounded-lg bg-navy-950 text-ink-inverse flex items-center justify-center">
                                <Upload className="h-5 w-5" />
                            </div>
                            <p className="text-sm font-bold text-ink mb-0.5">
                                {dragging ? 'Drop photos to add them' : 'Drag photos here to upload'}
                            </p>
                            <p className="text-xs text-ink-muted">
                                or <span className="font-semibold underline text-ink">browse files</span> — JPG,
                                PNG, WEBP or GIF up to 5MB each
                            </p>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept={UPLOAD_ACCEPT}
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                    stageFiles(e.target.files);
                                    e.target.value = '';
                                }}
                            />
                        </div>
                    </div>

                    {staged.length > 0 && (
                        <>
                            <div className="flex flex-wrap gap-2">
                                {staged.map((p) => (
                                    <div
                                        key={p.id}
                                        className="relative h-20 w-20 rounded-md overflow-hidden border border-line bg-panel-alt"
                                    >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={p.url}
                                            alt={p.file.name}
                                            className="h-full w-full object-cover"
                                        />
                                        {!uploadProgress && (
                                            <button
                                                type="button"
                                                onClick={() => removeStaged(p.id)}
                                                title="Remove"
                                                className="absolute top-1 right-1 h-5 w-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-slate-900"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                            <div className="flex items-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => void handleLocalUpload()}
                                    disabled={!!uploadProgress}
                                    className="bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all disabled:opacity-60 flex items-center gap-2"
                                >
                                    {uploadProgress ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            Uploading {uploadProgress.done}/{uploadProgress.total}…
                                        </>
                                    ) : (
                                        <>
                                            Upload {staged.length} photo{staged.length === 1 ? '' : 's'}
                                        </>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={clearStaged}
                                    disabled={!!uploadProgress}
                                    className="text-sm font-semibold text-ink-muted hover:text-ink transition-all disabled:opacity-40"
                                >
                                    Clear
                                </button>
                            </div>
                        </>
                    )}

                    <div className="flex items-center gap-3">
                        <div className="h-px flex-1 bg-line" />
                        <span className="text-[11px] font-semibold text-ink-faint">
                            or import from Google
                        </span>
                        <div className="h-px flex-1 bg-line" />
                    </div>

                    <div className="flex flex-col md:flex-row gap-3">
                        <button
                            type="button"
                            onClick={() =>
                                startSourceFlow('drive', {
                                    title: newTitle,
                                    ...(newCategory && { category: newCategory }),
                                    ...(newDate && { eventDate: newDate }),
                                })
                            }
                            className="flex-1 bg-card border border-line text-ink px-6 py-2.5 rounded-md font-bold text-sm hover:bg-panel-alt transition-all flex items-center gap-2 justify-center"
                        >
                            <GoogleDriveIcon className="h-4 w-4" />
                            Add via Google Drive
                            <span className="text-[11px] font-semibold text-ink-faint">(Recommended)</span>
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                startSourceFlow('photos', {
                                    title: newTitle,
                                    ...(newCategory && { category: newCategory }),
                                    ...(newDate && { eventDate: newDate }),
                                })
                            }
                            className="flex-1 bg-card border border-line text-ink px-6 py-2.5 rounded-md font-bold text-sm hover:bg-panel-alt transition-all flex items-center gap-2 justify-center"
                        >
                            <GooglePhotosIcon className="h-4 w-4" />
                            Add via Google Photos
                        </button>
                    </div>
                </div>

                {loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[...Array(3)].map((_, i) => (
                            <div key={i} className="rounded-md border border-line overflow-hidden">
                                <div className="aspect-video bg-panel-alt animate-pulse" />
                                <div className="p-3.5 space-y-2">
                                    <div className="h-4 w-2/3 bg-panel-alt rounded animate-pulse" />
                                    <div className="h-3 w-1/2 bg-panel-alt rounded animate-pulse" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : collections.length === 0 ? (
                    <div className="py-14 text-center bg-panel rounded-md border border-dashed border-line">
                        <Images className="h-10 w-10 text-ink-faint/40 mx-auto mb-4" />
                        <p className="text-ink-muted font-bold text-sm">No collections yet.</p>
                        <p className="text-ink-faint text-xs mt-1">
                            The public gallery shows a stock demo collection until the first one is created.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {collections.map((c) => (
                            <div
                                key={c.id}
                                className="bg-card rounded-md border border-line overflow-hidden flex flex-col"
                            >
                                <div className="relative aspect-video bg-panel-alt">
                                    {c.coverImageUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={coverSrc(c.coverImageUrl)}
                                            alt={c.title}
                                            loading="lazy"
                                            className={`absolute inset-0 h-full w-full object-cover ${
                                                c.published ? '' : 'opacity-50 grayscale'
                                            }`}
                                        />
                                    ) : (
                                        <div className="absolute inset-0 flex items-center justify-center">
                                            <ImageIcon className="h-8 w-8 text-ink-faint/40" />
                                        </div>
                                    )}
                                    {c.category && (
                                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-900/70 text-white text-[10px] font-bold">
                                            {c.category}
                                        </span>
                                    )}
                                    {!c.published && (
                                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-amber-400/90 text-amber-950 text-[10px] font-bold flex items-center gap-1">
                                            <EyeOff className="h-3 w-3" />
                                            Hidden
                                        </span>
                                    )}
                                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-slate-900/70 text-white text-[10px] font-bold flex items-center gap-1">
                                        <Images className="h-3 w-3" />
                                        {c.photoCount} photo{c.photoCount === 1 ? '' : 's'}
                                    </span>
                                </div>
                                <div className="p-3.5 flex flex-col flex-1">
                                    <p className="text-sm font-bold text-ink truncate" title={c.title}>
                                        {c.title}
                                    </p>
                                    <p className="text-[11px] text-ink-faint truncate mt-0.5">
                                        {formatEventDate(c.eventDate) ?? 'No event date'}
                                    </p>
                                    <div className="mt-3 pt-3 border-t border-line flex items-center justify-between gap-2">
                                        <a
                                            href={`/gallery/${c.slug}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            title="Open the public page"
                                            className="min-w-0 flex items-center gap-1 text-[11px] font-semibold text-ink-faint hover:text-ink transition-all"
                                        >
                                            <span className="truncate">/gallery/{c.slug}</span>
                                            <ExternalLink className="h-3 w-3 shrink-0" />
                                        </a>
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
                                                    setEditColCategory(c.category ?? '');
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
                            {sourceFlow.kind === 'drive' ? 'Pick the photo folder in Google Drive' : 'Pick photos in Google Photos'}
                        </h3>
                        <p className="text-xs text-ink-muted mb-5">
                            {sourceFlow.draft.collectionId
                                ? 'Adding photos to this collection.'
                                : `For the new collection “${sourceFlow.draft.title}”.`}
                            {sourceFlow.email ? ` Authorized as ${sourceFlow.email}.` : ''}
                        </p>

                        {sourceFlow.error ? (
                            <p className="text-sm text-danger mb-4">{sourceFlow.error}</p>
                        ) : sourceFlow.kind === 'drive' ? (
                            sourceFlow.importing ? (
                                <div className="flex items-center gap-2 text-sm text-ink-muted mb-4">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Linking the folder…
                                </div>
                            ) : sourceFlow.previewFiles && sourceFlow.folder ? (
                                <div className="mb-4">
                                    <p className="text-sm text-ink mb-3">
                                        Found <strong>{sourceFlow.previewFiles.length}</strong> image
                                        {sourceFlow.previewFiles.length === 1 ? '' : 's'} in “
                                        {sourceFlow.folder.name || 'the picked folder'}”.
                                    </p>
                                    <div className="grid grid-cols-4 gap-2 mb-4">
                                        {sourceFlow.previewFiles.slice(0, 8).map((f) => (
                                            // Drive thumbnailLinks are already
                                            // sized by Google's CDN; routing 8
                                            // throwaway preview tiles through
                                            // next/image would only add
                                            // remotePatterns config and
                                            // optimizer cost.
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                key={f.id}
                                                src={
                                                    f.thumbnailLink
                                                        ? f.thumbnailLink.replace(/=s\d+.*$/, '=w160')
                                                        : undefined
                                                }
                                                alt={f.name || ''}
                                                loading="lazy"
                                                className="h-16 w-full object-cover rounded-md bg-panel-alt"
                                            />
                                        ))}
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => {
                                                const flow = sourceFlow;
                                                void submitDrivePick(
                                                    flow,
                                                    flow.folder!.id,
                                                    flow.folder!.name,
                                                ).catch((err: unknown) => {
                                                    toast.error(
                                                        err instanceof Error
                                                            ? err.message
                                                            : 'Import failed.',
                                                    );
                                                    setSourceFlow((prev) =>
                                                        prev ? { ...prev, importing: false } : prev,
                                                    );
                                                });
                                            }}
                                            className="flex-1 bg-navy-950 text-ink-inverse text-xs font-bold rounded-md px-4 py-2.5 hover:bg-navy-900 transition-all"
                                        >
                                            Use this folder ({sourceFlow.previewFiles.length} photo
                                            {sourceFlow.previewFiles.length === 1 ? '' : 's'}, live)
                                        </button>
                                        <button
                                            onClick={() => {
                                                pickerOpenedFor.current = null;
                                                setSourceFlow((prev) =>
                                                    prev
                                                        ? {
                                                              ...prev,
                                                              folder: undefined,
                                                              previewFiles: undefined,
                                                          }
                                                        : prev,
                                                );
                                            }}
                                            className="text-xs font-bold text-ink-muted hover:text-ink rounded-md px-4 py-2.5 border border-line transition-all"
                                        >
                                            Pick a different folder
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2 text-sm text-ink-muted mb-4">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Opening the Google folder picker…
                                </div>
                            )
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
                                    <GooglePhotosIcon className="h-3.5 w-3.5" />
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

                        {sourceFlow.kind === 'drive' && !sourceFlow.error && !sourceFlow.importing && (
                            <button
                                onClick={() => {
                                    pickerOpenedFor.current = null;
                                    setSourceFlow((prev) => (prev ? { ...prev } : prev));
                                }}
                                className="w-full py-2.5 border border-line text-ink-muted rounded-md font-semibold text-xs hover:bg-panel-alt transition-all"
                            >
                                Reopen the photo picker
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
                                <label className={labelClass}>Category</label>
                                <select
                                    className={inputClass}
                                    value={editColCategory}
                                    onChange={(e) => setEditColCategory(e.target.value)}
                                >
                                    <option value="">No category</option>
                                    {editColCategory && !GALLERY_CATEGORIES.includes(editColCategory) && (
                                        <option value={editColCategory}>{editColCategory}</option>
                                    )}
                                    {GALLERY_CATEGORIES.map((c) => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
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
                                <label className={labelClass}>Photos</label>
                                <button
                                    type="button"
                                    disabled={editColLoading || !!editUploadProgress}
                                    onClick={() => editFileInputRef.current?.click()}
                                    className="w-full inline-flex items-center gap-2 justify-center border border-line text-ink-muted text-xs font-bold rounded-md px-4 py-2.5 hover:bg-panel-alt transition-all disabled:opacity-40"
                                >
                                    {editUploadProgress ? (
                                        <>
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            Uploading {editUploadProgress.done}/{editUploadProgress.total}…
                                        </>
                                    ) : (
                                        <>
                                            <Upload className="h-3.5 w-3.5" />
                                            Upload photos from this device
                                        </>
                                    )}
                                </button>
                                <input
                                    ref={editFileInputRef}
                                    type="file"
                                    accept={UPLOAD_ACCEPT}
                                    multiple
                                    className="hidden"
                                    onChange={(e) => {
                                        void handleEditUploadFiles(e.target.files);
                                        e.target.value = '';
                                    }}
                                />
                                <button
                                    type="button"
                                    disabled={editColLoading || !!editUploadProgress}
                                    onClick={() =>
                                        startSourceFlow('drive', {
                                            title: editingCollection.title,
                                            collectionId: editingCollection.id,
                                        })
                                    }
                                    className="w-full inline-flex items-center gap-2 justify-center border border-line text-ink-muted text-xs font-bold rounded-md px-4 py-2.5 hover:bg-panel-alt transition-all disabled:opacity-40"
                                >
                                    <GoogleDriveIcon className="h-3.5 w-3.5" />
                                    Add photos from Google Drive
                                </button>
                                <p className="text-[11px] text-ink-faint">
                                    Device uploads are added right away; for Drive, Google asks for consent
                                    again and you pick the photos.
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
