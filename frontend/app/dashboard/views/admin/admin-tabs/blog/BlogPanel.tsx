'use client';

/**
 * BlogPanel — management for rich-text bulletins/blog posts (/dashboard/blog).
 *
 * Mirrors the Site Content panels (list + stats + publish/hide + delete),
 * but the create/edit surface embeds the GESA Editor (Plate runtime) for the
 * post body. Posts are stored via the NestJS `blog` module; `content` is the
 * Plate document JSON. Visibility = the `published` flag (public /blog shows
 * published posts only).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
    Plus, Pencil, Trash2, AlertCircle, Loader2, Eye, EyeOff,
    Inbox, ArrowLeft, Save, Clock, Sparkles, ImagePlus, X,
    Settings2, Tag as TagIcon, User, BookOpen,
} from 'lucide-react';
import { type Value, KEYS } from 'platejs';
import GesaEditor, { EMPTY_DOC } from './EditorPanel';

interface BlogPost {
    id: string;
    title: string;
    slug: string;
    excerpt: string | null;
    content: Value;
    coverImage: string | null;
    coverThumb: string | null;
    tag: string | null;
    author: string | null;
    readMins: number | null;
    featured: boolean;
    published: boolean;
    publishedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

const API_BASE = `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/blog`;

// Plain-text preview from a Plate document, for list cards without an excerpt.
function previewText(nodes: unknown[]): string {
    let out = '';
    for (const n of nodes) {
        if (out.length > 160) break;
        const node = n as { text?: string; children?: unknown[] };
        if (typeof node.text === 'string') out += node.text;
        else if (Array.isArray(node.children)) out += previewText(node.children) + ' ';
    }
    return out.trim();
}

// Full plain text of a Plate document — the input for AI title generation.
function fullText(nodes: unknown[]): string {
    let out = '';
    for (const n of nodes) {
        const node = n as { text?: string; children?: unknown[] };
        if (typeof node.text === 'string') out += node.text;
        else if (Array.isArray(node.children)) out += fullText(node.children) + '\n';
    }
    return out.trim();
}

// While the AI streams, its output carries an `ai` mark and sits under an
// `aiChat` anchor node — editor scaffolding the accept/reject flow clears
// later. Saving mid-stream would otherwise persist both into BlogPost.content
// and the public renderer would show them as ordinary text.
function stripAIArtifacts(nodes: Value): Value {
    const walk = (list: unknown[]): unknown[] =>
        list
            .filter((n) => (n as { type?: string }).type !== KEYS.aiChat)
            .map((n) => {
                const node = n as Record<string, unknown> & { children?: unknown[] };
                const { [KEYS.ai]: _aiMark, ...rest } = node;
                return Array.isArray(node.children)
                    ? { ...rest, children: walk(node.children) }
                    : rest;
            });
    return walk(nodes) as Value;
}

const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// The blog's tag vocabulary — mirrors the categories used on the public site.
const BLOG_TAGS = [
    'Study Skills',
    'Productivity',
    'About GESA',
    'Student Story',
    'Campus Life',
    'Opportunities',
    'Events',
    'Reflection',
];

// Modal for a post's metadata: cover photo, tag, author byline. Kept out of
// the editor so the writing surface stays clean.
function PostSettingsModal({
    post,
    onClose,
    onSaved,
}: {
    post: BlogPost;
    onClose: () => void;
    onSaved: () => void;
}) {
    const [tag, setTag] = useState(post.tag ?? '');
    const [author, setAuthor] = useState(post.author ?? '');
    const [featured, setFeatured] = useState(post.featured);
    const [coverImage, setCoverImage] = useState(post.coverImage);
    const [coverThumb, setCoverThumb] = useState(post.coverThumb);
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);

    const uploadCover = async (file: File) => {
        if (!file.type.startsWith('image/')) {
            toast.error('The cover must be an image.');
            return;
        }
        setUploading(true);
        try {
            const form = new FormData();
            form.append('file', file);
            const res = await fetch(`${API_BASE}/cover`, {
                method: 'POST',
                credentials: 'include',
                body: form,
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Upload failed`);
            }
            const media = (await res.json()) as { url: string; thumbnailUrl: string | null };
            setCoverImage(media.url);
            setCoverThumb(media.thumbnailUrl);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Cover upload failed.');
        } finally {
            setUploading(false);
        }
    };

    const save = async () => {
        setSaving(true);
        try {
            const res = await fetch(`${API_BASE}/${post.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    // nulls (not undefined) so cleared fields clear server-side
                    tag: tag.trim() || null,
                    author: author.trim() || null,
                    featured,
                    coverImage,
                    coverThumb,
                }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Save failed`);
            }
            toast.success('Post settings saved');
            onSaved();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to save settings.');
        } finally {
            setSaving(false);
        }
    };

    const busy = uploading || saving;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                onClick={() => !busy && onClose()}
            />
            <div className="relative w-full max-w-md bg-card rounded-lg border border-line shadow-2xl p-6">
                <div className="flex items-start justify-between gap-4 mb-5">
                    <div className="min-w-0">
                        <h3 className="font-display text-lg font-bold text-ink">Post settings</h3>
                        <p className="text-xs text-ink-faint truncate">{post.title}</p>
                    </div>
                    <button
                        onClick={() => !busy && onClose()}
                        className="p-1.5 rounded-md text-ink-faint hover:text-ink hover:bg-panel-alt transition-colors shrink-0"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Cover photo */}
                <div className="mb-5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-ink-faint mb-2">
                        Cover photo
                    </div>
                    {coverImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={coverThumb ?? coverImage}
                            alt="Cover"
                            className="h-36 w-full rounded-md border border-line object-cover mb-2"
                        />
                    ) : (
                        <div className="h-36 w-full rounded-md border border-dashed border-line bg-panel-alt/40 flex flex-col items-center justify-center gap-2 text-ink-faint mb-2">
                            <ImagePlus className="h-6 w-6" />
                            <span className="text-xs font-semibold">No cover yet</span>
                        </div>
                    )}
                    <div className="flex gap-2">
                        <label className="flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-2 text-xs font-bold text-ink-muted transition-colors hover:border-navy-900/40 hover:text-ink">
                            {uploading
                                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                : <ImagePlus className="h-3.5 w-3.5" />}
                            {coverImage ? 'Replace' : 'Upload cover'}
                            <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={busy}
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) void uploadCover(file);
                                }}
                            />
                        </label>
                        {coverImage && (
                            <button
                                onClick={() => { setCoverImage(null); setCoverThumb(null); }}
                                disabled={busy}
                                className="rounded-md border border-line px-3 py-2 text-xs font-bold text-ink-muted transition-colors hover:border-red-300 hover:text-danger disabled:opacity-40"
                            >
                                Remove
                            </button>
                        )}
                    </div>
                </div>

                {/* Tag + author */}
                <div className="space-y-4 mb-6">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-faint mb-1.5">
                            Tag
                        </div>
                        <select
                            className="w-full rounded-md border border-line bg-card px-3 py-2 text-sm font-medium text-ink outline-none focus:border-navy-900/40"
                            value={tag}
                            onChange={(e) => setTag(e.target.value)}
                        >
                            <option value="">No tag</option>
                            {/* keep a legacy/custom value selectable rather than silently dropping it */}
                            {tag && !BLOG_TAGS.includes(tag) && <option value={tag}>{tag}</option>}
                            {BLOG_TAGS.map((t) => (
                                <option key={t} value={t}>{t}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-ink-faint mb-1.5">
                            Author byline
                        </div>
                        <input
                            maxLength={100}
                            className="w-full rounded-md border border-line bg-transparent px-3 py-2 text-sm font-medium text-ink outline-none placeholder:text-ink-faint/50 focus:border-navy-900/40"
                            placeholder="e.g. Christabel Ayiku"
                            value={author}
                            onChange={(e) => setAuthor(e.target.value)}
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => setFeatured((f) => !f)}
                        className="w-full flex items-center justify-between rounded-md border border-line bg-panel px-3 py-2.5 transition-colors hover:border-navy-900/40"
                    >
                        <span className="text-left">
                            <span className="block text-sm font-bold text-ink">Featured post</span>
                            <span className="block text-[11px] text-ink-faint">
                                Leads the public blog page; latest post leads when none is featured.
                            </span>
                        </span>
                        <span
                            className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                                featured ? 'bg-success' : 'bg-line'
                            }`}
                        >
                            <span
                                className={`absolute top-0.5 h-5 w-5 bg-white rounded-full shadow transition-transform ${
                                    featured ? 'translate-x-[22px]' : 'translate-x-0.5'
                                }`}
                            />
                        </span>
                    </button>
                </div>

                <div className="flex gap-3">
                    <button
                        onClick={onClose}
                        disabled={busy}
                        className="flex-1 py-2.5 border border-line text-ink-muted rounded-md font-semibold text-sm hover:bg-panel-alt transition-all disabled:opacity-40"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => void save()}
                        disabled={busy}
                        className="flex-1 py-2.5 bg-navy-950 text-ink-inverse rounded-md font-bold text-sm hover:bg-navy-900 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                        Save
                    </button>
                </div>
            </div>
        </div>
    );
}

// Unsaved work survives a page refresh: while editing, the draft is mirrored
// to localStorage (cleared on save / back-to-list) and restored on mount.
// Keyed per post so two tabs on two posts don't overwrite each other.
const DRAFT_PREFIX = 'gesa-blog-draft';
const draftKey = (postId: string | null) => `${DRAFT_PREFIX}:${postId ?? 'new'}`;

interface StoredDraft {
    editing: BlogPost | null;
    title: string;
    excerpt: string;
    published: boolean;
    docValue: Value;
    /** `updatedAt` of the server copy this draft was started from. */
    basedOnUpdatedAt: string | null;
    savedAt: number;
}

export default function BlogPanel() {
    const [posts, setPosts] = useState<BlogPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [view, setView] = useState<'list' | 'edit'>('list');
    const [editing, setEditing] = useState<BlogPost | null>(null);
    const [title, setTitle] = useState('');
    const [excerpt, setExcerpt] = useState('');
    const [published, setPublished] = useState(false);
    // Post whose metadata (cover/tag/author) is being edited in the settings modal.
    const [settingsPost, setSettingsPost] = useState<BlogPost | null>(null);
    const [docValue, setDocValue] = useState<Value>(EMPTY_DOC);
    const [saveLabel, setSaveLabel] = useState('Draft');
    const [saving, setSaving] = useState(false);

    // Remount key for the editor. Only opening a *different* document should
    // rebuild the Plate instance — deriving this from `editing.id` meant the
    // first save of a new post remounted mid-typing and dropped focus, the
    // undo stack, and the scroll position.
    const [editorMount, setEditorMount] = useState(0);
    // A restored draft awaiting a freshness check against the fetched list.
    const restoredFromRef = useRef<{ id: string; basedOn: string | null } | null>(null);

    // Set by every edit; cleared when a save request goes out, so the response
    // can tell whether keystrokes landed while it was in flight.
    const dirtySinceSaveRef = useRef(false);

    const markUnsaved = useCallback(() => {
        dirtySinceSaveRef.current = true;
        setSaveLabel('Unsaved');
    }, []);

    // Refs kept current after each render so the ⌘/Ctrl+S listener (registered
    // once) always calls the latest handleSave and reads live view/saving state.
    // Written in an effect, not during render — see below handleSave.
    const saveRef = useRef<(publishOverride?: boolean) => void>(() => {});
    const editStateRef = useRef({ view: 'list' as 'list' | 'edit', saving: false });

    const [titleGenerating, setTitleGenerating] = useState(false);
    const [toDelete, setToDelete] = useState<BlogPost | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [togglingId, setTogglingId] = useState<string | null>(null);

    const fetchPosts = useCallback(async () => {
        try {
            const res = await fetch(API_BASE, { credentials: 'include' });
            if (!res.ok) throw new Error(`Error ${res.status}: Failed to load posts`);
            const list = (await res.json()) as BlogPost[];
            setPosts(list);
            setError(null);

            // A draft was restored for a post the server may since have moved
            // on (another admin, another tab); saving it would replace that.
            const restored = restoredFromRef.current;
            if (restored) {
                restoredFromRef.current = null;
                const server = list.find((p) => p.id === restored.id);
                if (server && restored.basedOn && server.updatedAt !== restored.basedOn) {
                    toast.warning('This post changed elsewhere since your draft — saving will replace that version.');
                }
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Network error loading posts.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => void fetchPosts(), 0);
        return () => clearTimeout(timer);
    }, [fetchPosts]);

    // ---- URL-driven editor -------------------------------------------------
    // The editor lives at /dashboard/blog?post=<id|new>, so a
    // refresh (or back/forward, or a shared link) lands back in the editor.
    // localStorage only protects the unsaved *content* of that session.

    // A ?post=<id> from the URL that couldn't be resolved yet (posts still loading).
    const [pendingPostId, setPendingPostId] = useState<string | null>(null);

    const readDraft = (postId: string | null): StoredDraft | null => {
        try {
            const raw = localStorage.getItem(draftKey(postId));
            if (!raw) return null;
            const draft = JSON.parse(raw) as StoredDraft;
            return Array.isArray(draft.docValue) ? draft : null;
        } catch {
            localStorage.removeItem(draftKey(postId));
            return null;
        }
    };

    const applyDraft = useCallback((draft: StoredDraft) => {
        setEditing(draft.editing);
        setTitle(draft.title ?? '');
        setExcerpt(draft.excerpt ?? '');
        setPublished(Boolean(draft.published));
        setDocValue(stripAIArtifacts(draft.docValue));
        setSaveLabel('Unsaved');
        dirtySinceSaveRef.current = true;
        setEditorMount((n) => n + 1);
        setView('edit');
        toast('Restored your unsaved draft.');
        if (draft.editing) {
            // Re-read the list so the check below compares against a current
            // copy, not one fetched before the draft was restored.
            restoredFromRef.current = { id: draft.editing.id, basedOn: draft.basedOnUpdatedAt ?? null };
            void fetchPosts();
        }
    }, [fetchPosts]);

    const applyPost = useCallback((post: BlogPost | null) => {
        setEditing(post);
        setTitle(post?.title ?? '');
        setExcerpt(post?.excerpt ?? '');
        setPublished(post?.published ?? false);
        setDocValue(post?.content ?? EMPTY_DOC);
        setSaveLabel(post ? 'Saved' : 'Draft');
        dirtySinceSaveRef.current = false;
        restoredFromRef.current = null;
        setEditorMount((n) => n + 1);
        setView('edit');
    }, []);

    const postUrl = (post: string | null) =>
        post ? `/dashboard/blog?post=${post}` : '/dashboard/blog';

    // Derive the view from the current URL (on mount and on back/forward).
    const syncFromLocation = useCallback(() => {
        const param = new URLSearchParams(window.location.search).get('post');
        if (!param) {
            setPendingPostId(null);
            setView('list');
            setEditing(null);
            return;
        }
        const draft = readDraft(param === 'new' ? null : param);
        if (param === 'new') {
            if (draft && !draft.editing) applyDraft(draft);
            else applyPost(null);
        } else if (draft?.editing?.id === param) {
            applyDraft(draft);
        } else {
            // Resolved once the posts list is available (effect below).
            setPendingPostId(param);
            setView('edit');
        }
    }, [applyDraft, applyPost]);

    // Drafts written under the single shared key, before it was keyed per post.
    useEffect(() => {
        localStorage.removeItem(DRAFT_PREFIX);
    }, []);

    useEffect(() => {
        queueMicrotask(syncFromLocation);
        window.addEventListener('popstate', syncFromLocation);
        return () => window.removeEventListener('popstate', syncFromLocation);
    }, [syncFromLocation]);

    // Resolve a URL post id once the posts list has loaded.
    useEffect(() => {
        if (!pendingPostId || loading) return;
        queueMicrotask(() => {
            const post = posts.find((p) => p.id === pendingPostId);
            setPendingPostId(null);
            if (post) {
                applyPost(post);
            } else if (!error) {
                toast.error('Post not found.');
                window.history.replaceState(null, '', postUrl(null));
                setView('list');
                setEditing(null);
            }
        });
    }, [pendingPostId, loading, posts, error, applyPost]);

    // Mirror unsaved edits to localStorage (debounced).
    useEffect(() => {
        if (view !== 'edit' || saveLabel !== 'Unsaved') return;
        const timer = setTimeout(() => {
            try {
                const draft: StoredDraft = {
                    editing, title, excerpt, published, docValue,
                    basedOnUpdatedAt: editing?.updatedAt ?? null,
                    savedAt: Date.now(),
                };
                localStorage.setItem(draftKey(editing?.id ?? null), JSON.stringify(draft));
            } catch {
                // storage unavailable/full — refresh protection degrades gracefully
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [view, saveLabel, editing, title, excerpt, published, docValue]);

    // Native "unsaved changes" prompt on refresh/close while editing.
    useEffect(() => {
        if (view !== 'edit' || saveLabel !== 'Unsaved') return;
        const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [view, saveLabel]);

    // ⌘/Ctrl+S saves the post while editing (overrides the browser's Save Page).
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 's') return;
            e.preventDefault();
            const { view: v, saving: busy } = editStateRef.current;
            if (v === 'edit' && !busy) void saveRef.current();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const openCreate = () => {
        // An explicit fresh open supersedes any stale stored draft.
        localStorage.removeItem(draftKey(null));
        applyPost(null);
        window.history.pushState(null, '', postUrl('new'));
    };

    const openEdit = (post: BlogPost) => {
        localStorage.removeItem(draftKey(post.id));
        applyPost(post);
        window.history.pushState(null, '', postUrl(post.id));
    };

    const backToList = () => {
        // Explicit navigation away discards the working draft (same as before).
        localStorage.removeItem(draftKey(editing?.id ?? null));
        setView('list');
        setEditing(null);
        window.history.pushState(null, '', postUrl(null));
    };

    const generateTitle = async () => {
        const text = fullText(docValue);
        if (!text) {
            toast.error('Write some content first — the title is generated from it.');
            return;
        }
        setTitleGenerating(true);
        try {
            const res = await fetch('/api/ai/title', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text }),
            });
            const body = await res.json().catch(() => null);
            if (!res.ok) throw new Error(body?.error || `Error ${res.status}: title generation failed`);
            setTitle(body.title);
            markUnsaved();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to generate a title.');
        } finally {
            setTitleGenerating(false);
        }
    };

    const handleDocChange = useCallback((value: Value) => {
        setDocValue(value);
        markUnsaved();
    }, [markUnsaved]);

    const handleSave = async (publishOverride?: boolean) => {
        if (!title.trim()) {
            toast.error('Give the post a title before saving.');
            return;
        }
        setSaving(true);
        const nextPublished = publishOverride ?? published;
        const isEdit = Boolean(editing);
        // The key the in-flight draft lives under; `editing` moves to the saved
        // post below, which would otherwise leave a new post's 'new' draft behind.
        const inFlightDraftKey = draftKey(editing?.id ?? null);
        const content = stripAIArtifacts(docValue);
        dirtySinceSaveRef.current = false;
        try {
            const res = await fetch(isEdit ? `${API_BASE}/${editing!.id}` : API_BASE, {
                method: isEdit ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    // Metadata (cover/tag/author) is managed from the list
                    // view's Post settings modal, not the editor.
                    title: title.trim(),
                    excerpt: excerpt.trim() || undefined,
                    content,
                    published: nextPublished,
                }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Save failed`);
            }
            const saved = (await res.json()) as BlogPost;
            // Keep editing the saved post so subsequent saves PATCH it.
            setEditing(saved);
            setPublished(saved.published);
            restoredFromRef.current = null;
            // Anything typed while the request was in flight isn't in `saved` —
            // stay dirty so the draft mirror and the unload guard keep covering it.
            setSaveLabel(dirtySinceSaveRef.current ? 'Unsaved' : 'Saved');
            localStorage.removeItem(inFlightDraftKey);
            // A first save turns ?post=new into the real id, so refresh
            // keeps editing the saved post.
            window.history.replaceState(null, '', postUrl(saved.id));
            toast.success(
                nextPublished
                    ? isEdit ? 'Post updated and published' : 'Post published'
                    : isEdit ? 'Draft saved' : 'Draft created',
            );
            void fetchPosts();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        } finally {
            setSaving(false);
        }
    };
    // No dep array: refresh both refs after every commit. The keydown listener
    // only reads them from an event handler, so post-commit is soon enough.
    useEffect(() => {
        saveRef.current = handleSave;
        editStateRef.current = { view, saving };
    });

    const handleTogglePublish = async (post: BlogPost) => {
        setTogglingId(post.id);
        try {
            const res = await fetch(`${API_BASE}/${post.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ published: !post.published }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.message || `Error ${res.status}: Update failed`);
            }
            toast.success(post.published ? 'Hidden from the public site' : 'Post published');
            void fetchPosts();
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
            toast.success('Post deleted');
            setToDelete(null);
            void fetchPosts();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Failed to delete post.');
        } finally {
            setDeleteLoading(false);
        }
    };

    const publishedCount = posts.filter((p) => p.published).length;

    // ---- EDIT / CREATE VIEW (full-screen overlay) ----------------------------
    if (view === 'edit') {
        return (
            <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: 'oklch(96% 0.01 90)' }}>
                {/* app action bar — back | centered title + save state | publish/save */}
                <div
                    className="flex flex-shrink-0 items-center gap-4 px-4 py-2.5 border-b bg-card"
                    style={{ borderColor: 'oklch(88% 0.015 85)' }}
                >
                    <button
                        onClick={backToList}
                        className="flex shrink-0 items-center gap-2 text-sm font-bold text-ink-muted hover:text-ink transition-colors"
                    >
                        <ArrowLeft className="h-4 w-4" /> Back to posts
                    </button>
                    <div className="flex min-w-0 flex-1 items-center justify-center gap-3">
                        <input
                            autoFocus={!editing}
                            maxLength={200}
                            className="min-w-0 max-w-[440px] flex-1 bg-transparent border-0 outline-none text-center font-display text-base font-bold text-ink placeholder:text-ink-faint/50"
                            placeholder="Untitled post"
                            value={title}
                            onChange={(e) => { setTitle(e.target.value); markUnsaved(); }}
                        />
                        <button
                            onClick={() => void generateTitle()}
                            disabled={titleGenerating}
                            title="Generate title from the post content"
                            className="shrink-0 rounded-md border border-transparent p-1.5 text-ink-faint transition-all hover:border-line hover:text-amber-accent disabled:opacity-40"
                        >
                            {titleGenerating
                                ? <Loader2 className="h-4 w-4 animate-spin" />
                                : <Sparkles className="h-4 w-4" />}
                        </button>
                        <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-ink-faint whitespace-nowrap">
                            <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ background: saveLabel === 'Saved' ? 'oklch(58% 0.15 145)' : 'oklch(78% 0.14 85)' }}
                            />
                            {saveLabel}
                        </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                        <button
                            onClick={() => { setPublished((p) => !p); markUnsaved(); }}
                            className="flex items-center gap-3 px-4 py-2 bg-card border border-line rounded-md hover:border-navy-900/40 transition-colors"
                        >
                            <span className="text-xs font-bold text-ink">
                                {published ? 'Published' : 'Draft'}
                            </span>
                            <span className={`relative h-5 w-9 rounded-full transition-colors ${published ? 'bg-success' : 'bg-line'}`}>
                                <span className={`absolute top-0.5 h-4 w-4 bg-white rounded-full shadow transition-transform ${published ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
                            </span>
                        </button>
                        <button
                            onClick={() => void handleSave()}
                            disabled={saving}
                            className="bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all flex items-center gap-2 disabled:opacity-50"
                        >
                            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                            Save
                        </button>
                    </div>
                </div>

                {/* the GESA editor fills the rest of the screen */}
                <div className="min-h-0 flex-1">
                    <GesaEditor
                        key={editorMount}
                        initialValue={docValue}
                        onChange={handleDocChange}
                        fill
                    />
                </div>
            </div>
        );
    }

    // ---- LIST VIEW -----------------------------------------------------------
    return (
        <div>
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-5 gap-4">
                <p className="text-ink-muted text-sm">
                    Rich-text bulletins and posts for the public site, newest first. Drafts stay hidden
                    until you publish them.
                </p>
                <button
                    onClick={openCreate}
                    className="bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md font-bold text-sm hover:bg-navy-900 transition-all flex items-center gap-2 w-fit shrink-0"
                >
                    <Plus className="h-4 w-4" /> New Post
                </button>
            </div>

            {!loading && !error && posts.length > 0 && (
                <div className="flex flex-wrap gap-3 mb-5">
                    <div className="bg-card border border-line rounded-md px-4 py-2 text-xs font-semibold text-ink-muted">
                        Total: <span className="text-ink">{posts.length}</span>
                    </div>
                    <div className="bg-badge-green-bg rounded-md px-4 py-2 text-xs font-bold text-badge-green-text">
                        Published: {publishedCount}
                    </div>
                    <div className="bg-badge-amber-bg rounded-md px-4 py-2 text-xs font-bold text-badge-amber-text">
                        Drafts: {posts.length - publishedCount}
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
                        onClick={() => { setLoading(true); setError(null); void fetchPosts(); }}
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
            ) : !error && posts.length === 0 ? (
                <div className="py-20 text-center bg-card rounded-md border border-dashed border-line">
                    <Inbox className="h-10 w-10 text-ink-faint/40 mx-auto mb-4" />
                    <p className="text-ink-muted font-bold text-sm">No posts yet.</p>
                    <p className="text-ink-faint text-xs mt-1">
                        Click “New Post” to write your first bulletin in the GESA Editor.
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {posts.map((post) => (
                        <div
                            key={post.id}
                            className="bg-card rounded-md border border-line p-6 hover:border-navy-900/30 transition-colors"
                        >
                            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                                {/* cover thumbnail */}
                                <button
                                    onClick={() => setSettingsPost(post)}
                                    title="Post settings — cover, tag, author"
                                    className="hidden md:block h-24 w-36 shrink-0 overflow-hidden rounded-md border border-line bg-panel-alt/40"
                                >
                                    {(post.coverThumb ?? post.coverImage) ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={post.coverThumb ?? post.coverImage!}
                                            alt=""
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <span className="flex h-full w-full items-center justify-center text-ink-faint/50">
                                            <ImagePlus className="h-5 w-5" />
                                        </span>
                                    )}
                                </button>

                                <button onClick={() => openEdit(post)} className="min-w-0 flex-1 text-left">
                                    <div className="flex items-center gap-3 flex-wrap mb-2">
                                        <h2 className="text-[15px] font-bold text-ink truncate">{post.title}</h2>
                                        {post.published ? (
                                            <span className="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-tight bg-badge-green-bg text-badge-green-text">
                                                Published
                                            </span>
                                        ) : (
                                            <span className="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-tight bg-badge-amber-bg text-badge-amber-text">
                                                Draft
                                            </span>
                                        )}
                                        {post.tag && (
                                            <span className="flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-tight bg-badge-blue-bg text-badge-blue-text">
                                                <TagIcon className="h-3 w-3" /> {post.tag}
                                            </span>
                                        )}
                                        {post.featured && (
                                            <span className="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-tight bg-badge-amber-bg text-badge-amber-text">
                                                ★ Featured
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-sm text-ink-muted leading-relaxed line-clamp-2">
                                        {post.excerpt || previewText(post.content) || 'No content yet.'}
                                    </p>
                                    <div className="flex items-center gap-4 mt-3 text-[11px] text-ink-faint font-medium flex-wrap">
                                        {post.author && (
                                            <span className="flex items-center gap-1.5">
                                                <User className="h-3.5 w-3.5" /> {post.author}
                                            </span>
                                        )}
                                        {post.readMins != null && (
                                            <span className="flex items-center gap-1.5">
                                                <BookOpen className="h-3.5 w-3.5" /> {post.readMins} min read
                                            </span>
                                        )}
                                        <span className="flex items-center gap-1.5">
                                            <Clock className="h-3.5 w-3.5" />
                                            {post.published && post.publishedAt
                                                ? `Published ${fmtDate(post.publishedAt)}`
                                                : `Updated ${fmtDate(post.updatedAt)}`}
                                        </span>
                                        <span className="text-ink-faint/70">/{post.slug}</span>
                                    </div>
                                </button>

                                <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                        onClick={() => setSettingsPost(post)}
                                        title="Post settings — cover, tag, author"
                                        className="p-2 border border-transparent hover:border-line rounded-md transition-all text-ink-faint hover:text-ink"
                                    >
                                        <Settings2 className="h-4 w-4" />
                                    </button>
                                    <button
                                        onClick={() => handleTogglePublish(post)}
                                        disabled={togglingId !== null}
                                        title={post.published ? 'Hide from the public site' : 'Publish now'}
                                        className="p-2 border border-transparent hover:border-line rounded-md transition-all text-ink-faint hover:text-badge-green-text disabled:opacity-30 disabled:cursor-not-allowed"
                                    >
                                        {togglingId === post.id ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : post.published ? (
                                            <EyeOff className="h-4 w-4" />
                                        ) : (
                                            <Eye className="h-4 w-4" />
                                        )}
                                    </button>
                                    <button
                                        onClick={() => openEdit(post)}
                                        title="Edit"
                                        className="p-2 border border-transparent hover:border-line rounded-md transition-all text-ink-faint hover:text-ink"
                                    >
                                        <Pencil className="h-4 w-4" />
                                    </button>
                                    <button
                                        onClick={() => setToDelete(post)}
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

            {/* POST SETTINGS MODAL */}
            {settingsPost && (
                <PostSettingsModal
                    post={settingsPost}
                    onClose={() => setSettingsPost(null)}
                    onSaved={() => {
                        setSettingsPost(null);
                        void fetchPosts();
                    }}
                />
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
                        <h3 className="font-display text-lg font-bold text-ink mb-2">Delete Post?</h3>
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
