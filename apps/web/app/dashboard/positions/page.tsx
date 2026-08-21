'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import {
    Plus,
    Pencil,
    Trash2,
    Shield,
    X,
    Loader2,
    Search,
    AlertCircle,
    ChevronRight,
    Key,
    Lock
} from 'lucide-react';

interface ApiError {
    response?: {
        data?: {
            message?: string;
        };
    };
}

const POSITION_ORDER = [
    "PRESIDENT",
    "VICE PRESIDENT",
    "GENERAL SECRETARY",
    "FINANCIAL SECRETARY",
    "WOMEN'S COMMISSIONER",
    "DEPUTY WOMEN'S COMMISSIONER",
    "ORGANIZER",
    "PUBLIC RELATIONS OFFICER",
    "MEMBER"
];

// Titles are stored free-form ("President", "Women Commissioner"), so an exact
// lookup against the all-caps list above never matches and every position ends
// up sorted alphabetically instead. Compare on a normalized form: upper-cased,
// possessives dropped ("WOMEN'S" -> "WOMEN") and punctuation flattened, so both
// "Women's Commissioner" and "Women Commissioner" land on the same rank.
const normalizeTitle = (title: string) =>
    title
        .toUpperCase()
        .replace(/[’']S\b/g, '')
        .replace(/[^A-Z0-9]+/g, ' ')
        .trim();

const POSITION_RANK = new Map(
    POSITION_ORDER.map((title, index) => [normalizeTitle(title), index])
);

// Listed positions first, in POSITION_ORDER; anything unlisted (e.g. "Treasurer")
// follows, alphabetically.
const sortByHierarchy = (list: Position[]) =>
    [...list].sort((a, b) => {
        const rankA = POSITION_RANK.get(normalizeTitle(a.title));
        const rankB = POSITION_RANK.get(normalizeTitle(b.title));

        if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
        if (rankA !== undefined) return -1;
        if (rankB !== undefined) return 1;
        return a.title.localeCompare(b.title);
    });

// 1. Define the base URL using the environment variable
const BASE_URL = process.env.NEXT_PUBLIC_BACKEND_API_URL;

// 2. Create a lightweight fetch wrapper that mimics Axios behavior
const api = {
    async request(endpoint: string, options: RequestInit = {}) {
        const url = `${BASE_URL}${endpoint}`;
        const res = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...options.headers,
            },
        });

        if (!res.ok) {
            const errorData = await res.json().catch(() => ({}));
            throw { response: { data: { message: errorData.message || `API Error: ${res.status}` } } };
        }

        if (res.status === 204) return { data: null };

        const data = await res.json();
        return { data };
    },
    get: (endpoint: string) => api.request(endpoint, { method: 'GET' }),
    post: (endpoint: string, body: unknown) => api.request(endpoint, { method: 'POST', body: JSON.stringify(body) }),
    patch: (endpoint: string, body: unknown) => api.request(endpoint, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (endpoint: string) => api.request(endpoint, { method: 'DELETE' }),
};

export interface Position {
    id: string;
    title: string;
    description?: string;
    permissions?: string[];
    createdAt?: string;
    updatedAt?: string;
}

export interface CreatePositionDto {
    title: string;
    description?: string;
    permissions?: string[];
}

export interface UpdatePositionDto {
    title?: string;
    description?: string;
    permissions?: string[];
}

export default function PositionsManagement() {
    const [positions, setPositions] = useState<Position[]>([]);
    const [selectedPositionId, setSelectedPositionId] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [loadError, setLoadError] = useState<string | null>(null);

    // Modal States
    const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
    const [editingPosition, setEditingPosition] = useState<Position | null>(null);
    const [deletingPosition, setDeletingPosition] = useState<Position | null>(null);
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

    // Form State
    const [title, setTitle] = useState<string>('');
    const [description, setDescription] = useState<string>('');
    const [permissionInput, setPermissionInput] = useState<string>('');
    const [permissions, setPermissions] = useState<string[]>([]);
    // The grantable catalog, fetched rather than guessed: the DTO validates
    // with @IsIn against it, so any name not in this list is a 400.
    const [availablePermissions, setAvailablePermissions] = useState<string[]>([]);

    // Fetch all positions from controller (GET /positions)
    const fetchPositions = useCallback(async (showLoader = true) => {
        try {
            if (showLoader) {
                setLoading(true);
            }
            setLoadError(null);

            const res = await api.get('/positions');

            const data: Position[] = Array.isArray(res.data)
                ? res.data
                : (res.data as { data: Position[] })?.data || [];

            // Sort the positions based on the predefined hierarchy
            const sortedData = sortByHierarchy(data);

            setPositions(sortedData);

            if (sortedData.length > 0) {
                setSelectedPositionId((prev) => prev ?? sortedData[0].id);
            }
        } catch (err: unknown) {
            const apiError = err as ApiError;
            setLoadError(apiError?.response?.data?.message || 'Failed to fetch positions from server.');
        } finally {
            setLoading(false);
        }
    }, []);


    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void fetchPositions(false);
    }, [fetchPositions]);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                const res = await api.get('/positions/permissions');
                const list = (res.data as { permissions?: string[] })?.permissions;
                if (!cancelled && Array.isArray(list)) setAvailablePermissions(list);
            } catch {
                // Non-fatal: the field falls back to free text, and the
                // backend still rejects anything outside the catalog.
            }
        })();
        return () => { cancelled = true; };
    }, []);

    // Open modal for Creation
    const handleOpenCreateModal = () => {
        setEditingPosition(null);
        setTitle('');
        setDescription('');
        setPermissions([]);
        setPermissionInput('');
        setIsModalOpen(true);
    };

    // Open modal for Editing
    const handleOpenEditModal = (pos: Position) => {
        setEditingPosition(pos);
        setTitle(pos.title);
        setDescription(pos.description || '');
        setPermissions(pos.permissions || []);
        setPermissionInput('');
        setIsModalOpen(true);
    };

    // Permission Tag Handlers
    const handleAddPermission = () => {
        const trimmed = permissionInput.trim();
        if (!trimmed || permissions.includes(trimmed)) return;

        // Catch an unknown name here rather than letting the save fail with a
        // bare 400 after the admin has filled in the whole form.
        if (availablePermissions.length > 0 && !availablePermissions.includes(trimmed)) {
            toast.error(`"${trimmed}" is not a grantable permission.`);
            return;
        }

        setPermissions([...permissions, trimmed]);
        setPermissionInput('');
    };

    const handleRemovePermission = (permToRemove: string) => {
        setPermissions(permissions.filter((p) => p !== permToRemove));
    };

    // Create (POST /positions) or Update (PATCH /positions/:id)
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) return;

        try {
            setIsSubmitting(true);

            if (editingPosition) {
                const dto: UpdatePositionDto = {
                    title: title.trim(),
                    description: description.trim() || undefined,
                    permissions,
                };

                const targetId = editingPosition.id || encodeURIComponent(editingPosition.title);
                await api.patch(`/positions/${targetId}`, dto);
                toast.success(`Position "${dto.title}" updated successfully.`);
            } else {
                const dto: CreatePositionDto = {
                    title: title.trim(),
                    description: description.trim() || undefined,
                    permissions,
                };

                await api.post('/positions', dto);
                toast.success(`Position "${dto.title}" created successfully.`);
            }

            setIsModalOpen(false);
            fetchPositions();
        } catch (err: unknown) {
            const apiError = err as ApiError;
            toast.error(apiError?.response?.data?.message || 'Operation failed. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Delete Handler (DELETE /positions/:id)
    const handleDelete = async () => {
        if (!deletingPosition) return;

        try {
            setIsSubmitting(true);

            const targetId = deletingPosition.id || encodeURIComponent(deletingPosition.title);
            await api.delete(`/positions/${targetId}`);

            toast.success(`Position "${deletingPosition.title}" deleted successfully.`);

            if (selectedPositionId === deletingPosition.id) {
                setSelectedPositionId(null);
            }

            setDeletingPosition(null);
            fetchPositions();
        } catch (err: unknown) {
            const apiError = err as ApiError;
            toast.error(apiError?.response?.data?.message || 'Failed to delete position.');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Filter positions by search query
    const filteredPositions = positions.filter(
        (p) =>
            p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            p.description?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Keep active selection in sync with filtered items
    const selectedPosition = filteredPositions.find((p) => p.id === selectedPositionId) || filteredPositions[0] || null;

    return (
        <div className="max-w-6xl mx-auto p-6 space-y-6">
            {/* Top Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-line pb-5">
                <div className="flex items-center gap-3">
                    <div className="h-11 w-11 bg-navy-950 rounded-md flex items-center justify-center text-amber-accent shrink-0">
                        <Shield size={20} />
                    </div>
                    <div>
                        <h1 className="font-display text-3xl font-bold text-ink tracking-tight">
                            Positions &amp; Roles
                        </h1>
                        <p className="text-[13px] text-ink-muted mt-1">
                            Select a position on the left to view and manage its explicit permissions.
                        </p>
                    </div>
                </div>

                <button
                    onClick={handleOpenCreateModal}
                    className="ml-auto flex items-center gap-2 bg-navy-950 border border-navy-950 rounded-md px-5 py-2.5 text-[13px] font-semibold text-ink-inverse hover:bg-navy-900 transition-all active:scale-95"
                >
                    <Plus size={18} />
                    <span>Add Position</span>
                </button>
            </div>

            {/* A failed list load is a persistent state, so it stays inline;
                action outcomes are transient and go to sonner like every other
                dashboard page. */}
            {loadError && (
                <div className="flex items-center gap-3 p-4 bg-danger/10 border border-danger/30 text-danger rounded-md text-[13px]">
                    <AlertCircle className="w-5 h-5 text-danger shrink-0" />
                    <p className="flex-1">{loadError}</p>
                    <button onClick={() => void fetchPositions()} className="font-semibold hover:underline">
                        Retry
                    </button>
                </div>
            )}

            {/* Loading State */}
            {loading ? (
                <div className="flex flex-col items-center justify-center py-20 bg-card border border-line rounded-2xl text-ink-faint">
                    <Loader2 className="w-8 h-8 animate-spin mb-3 text-ink" />
                    <p className="text-sm">Loading positions from server...</p>
                </div>
            ) : filteredPositions.length === 0 ? (
                /* Empty State */
                <div className="text-center py-16 bg-panel-alt border border-dashed border-line rounded-xl">
                    <Shield className="w-10 h-10 mx-auto text-ink-faint mb-3" />
                    <p className="text-ink-muted font-medium">No positions found</p>
                    <p className="text-ink-faint text-sm mt-1">
                        {searchQuery ? 'Try matching a different search term.' : 'Click "Add Position" to get started.'}
                    </p>
                </div>
            ) : (
                /* Master-Detail / Vertical Tabs Container */
                <div className="grid grid-cols-1 md:grid-cols-12 bg-card border border-line rounded-2xl shadow-sm overflow-hidden min-h-130">

                    {/* LEFT COLUMN: Vertical Tabs List */}
                    <div className="md:col-span-4 border-r border-line bg-panel-alt/50 p-4 space-y-3 flex flex-col">
                        {/* Search Input */}
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint" />
                            <input
                                type="text"
                                placeholder="Search positions..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 bg-card border border-line rounded-lg text-sm focus:outline-none focus:border-navy-900 transition"
                            />
                        </div>

                        {/* Position List Tabs */}
                        <div className="space-y-1 overflow-y-auto flex-1 max-h-145 pr-1">
                            {filteredPositions.map((pos) => {
                                const isSelected = selectedPosition?.id === pos.id;
                                const permCount = pos.permissions?.length || 0;

                                return (
                                    <button
                                        key={pos.id}
                                        onClick={() => setSelectedPositionId(pos.id)}
                                        className={`w-full text-left p-3.5 rounded-xl transition flex items-center justify-between group ${
                                            isSelected
                                                ? 'bg-navy-950  text-ink-inverse shadow-md font-medium'
                                                : 'hover:bg-panel-alt text-ink hover:text-ink'
                                        }`}
                                    >
                                        <div className="truncate pr-2">
                                            <p className={`text-sm font-semibold truncate ${isSelected ? 'text-ink-inverse' : 'text-ink'}`}>
                                                {pos.title}
                                            </p>
                                            <p className={`text-xs truncate mt-0.5 ${isSelected ? 'text-ink-inverse-muted' : 'text-ink-faint'}`}>
                                                {permCount} {permCount === 1 ? 'permission' : 'permissions'}
                                            </p>
                                        </div>
                                        <ChevronRight
                                            className={`w-4 h-4 shrink-0 transition-transform ${
                                                isSelected ? 'text-ink-inverse translate-x-0.5' : 'text-ink-faint group-hover:text-ink'
                                            }`}
                                        />
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* RIGHT COLUMN: Selected Position Details & Permissions View */}
                    <div className="md:col-span-8 p-6 flex flex-col justify-between">
                        {selectedPosition ? (
                            <div className="space-y-6">
                                {/* Details Header */}
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-line-soft pb-5">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h2 className="text-xl font-bold text-ink">{selectedPosition.title}</h2>
                                        </div>
                                        {selectedPosition.description ? (
                                            <p className="text-sm text-ink-muted mt-1">{selectedPosition.description}</p>
                                        ) : (
                                            <p className="text-sm text-ink-faint italic mt-1">No description attached to this position.</p>
                                        )}
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            onClick={() => handleOpenEditModal(selectedPosition)}
                                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink bg-panel-alt hover:bg-panel-alt rounded-lg transition"
                                        >
                                            <Pencil size={14} />
                                            <span>Edit</span>
                                        </button>
                                        <button
                                            onClick={() => setDeletingPosition(selectedPosition)}
                                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-danger bg-danger/10 hover:bg-danger/15 rounded-lg transition"
                                        >
                                            <Trash2 size={14} />
                                            <span>Delete</span>
                                        </button>
                                    </div>
                                </div>

                                {/* Permissions Grid Section */}
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted flex items-center gap-2">
                                            <Key className="w-4 h-4 text-ink" />
                                            Assigned Permissions ({selectedPosition.permissions?.length || 0})
                                        </h3>
                                    </div>

                                    {selectedPosition.permissions && selectedPosition.permissions.length > 0 ? (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {selectedPosition.permissions.map((perm) => (
                                                <div
                                                    key={perm}
                                                    className="flex items-center gap-2.5 p-3 bg-badge-blue-bg/50 border border-line-soft/80 rounded-xl text-xs font-semibold text-ink"
                                                >
                                                    <Lock className="w-3.5 h-3.5 text-amber-accent shrink-0" />
                                                    <span className="truncate">{perm}</span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="p-8 border border-dashed border-line rounded-2xl text-center bg-panel-alt/50">
                                            <Shield className="w-8 h-8 text-ink-faint mx-auto mb-2" />
                                            <p className="text-sm font-medium text-ink-muted">No permissions assigned</p>
                                            <p className="text-xs text-ink-faint mt-1">
                                                Click &#34;Edit&#34; above to add permissions for this role.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-ink-faint py-16">
                                <Shield className="w-10 h-10 text-ink-faint mb-2" />
                                <p className="text-sm font-medium">Select a position from the left tab list to view details</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* CREATE / EDIT MODAL */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-card rounded-2xl max-w-lg w-full p-6 shadow-xl border border-line-soft relative">
                        <div className="flex justify-between items-center mb-5 border-b border-line-soft pb-3">
                            <h2 className="text-lg font-bold text-ink">
                                {editingPosition ? 'Edit Position' : 'Create New Position'}
                            </h2>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="text-ink-faint hover:text-ink p-1 rounded-lg"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-ink mb-1">
                                    Position Title <span className="text-danger">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. Women's Commissioner, Treasurer"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    className="w-full px-3.5 py-2 border border-line rounded-lg text-sm outline-none focus:border-navy-900"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-ink mb-1">Description</label>
                                <textarea
                                    rows={3}
                                    placeholder="Responsibilities or details for this position..."
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    className="w-full px-3.5 py-2 border border-line rounded-lg text-sm outline-none focus:border-navy-900"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-ink mb-1">Permissions</label>
                                <div className="flex gap-2 mb-2">
                                    <input
                                        type="text"
                                        list="grantable-permissions"
                                        placeholder="e.g. members.view, payments.record"
                                        value={permissionInput}
                                        onChange={(e) => setPermissionInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleAddPermission();
                                            }
                                        }}
                                        className="flex-1 px-3.5 py-2 border border-line rounded-lg text-sm outline-none focus:border-navy-900"
                                    />
                                    <datalist id="grantable-permissions">
                                        {availablePermissions
                                            .filter((p) => !permissions.includes(p))
                                            .map((p) => <option key={p} value={p} />)}
                                    </datalist>
                                    <button
                                        type="button"
                                        onClick={handleAddPermission}
                                        className="px-3 py-2 bg-panel-alt hover:bg-panel-alt text-ink text-sm font-semibold rounded-lg transition"
                                    >
                                        Add
                                    </button>
                                </div>

                                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1">
                                    {permissions.map((perm) => (
                                        <span
                                            key={perm}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-badge-blue-bg text-ink rounded-md font-medium border border-line"
                                        >
                                            {perm}
                                            <button
                                                type="button"
                                                onClick={() => handleRemovePermission(perm)}
                                                className="hover:text-ink"
                                            >
                                                <X size={12} />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-line-soft">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-4 py-2 border border-line text-ink rounded-lg text-sm font-semibold hover:bg-panel-alt"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting || !title.trim()}
                                    className="flex items-center gap-2 px-5 py-2 bg-navy-950 border border-navy-950 hover:bg-navy-900 text-ink-inverse rounded-lg text-sm font-semibold disabled:opacity-50 transition"
                                >
                                    {isSubmitting && <Loader2 size={16} className="animate-spin" />}
                                    {editingPosition ? 'Save Changes' : 'Create Position'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* CONFIRM DELETE MODAL */}
            {deletingPosition && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-card rounded-2xl max-w-md w-full p-6 shadow-xl border border-line-soft">
                        <h3 className="text-lg font-bold text-ink mb-2">Delete Position</h3>
                        <p className="text-sm text-ink-muted mb-6">
                            Are you sure you want to delete the position{' '}
                            <strong className="text-ink">&#34;{deletingPosition.title}&#34;</strong>?
                            This action cannot be undone.
                        </p>

                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setDeletingPosition(null)}
                                className="px-4 py-2 border border-line text-ink rounded-lg text-sm font-semibold hover:bg-panel-alt"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleDelete}
                                disabled={isSubmitting}
                                className="flex items-center gap-2 px-4 py-2 bg-danger hover:bg-danger/90 text-ink-inverse rounded-lg text-sm font-semibold disabled:opacity-50 transition"
                            >
                                {isSubmitting && <Loader2 size={16} className="animate-spin" />}
                                Delete Position
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}