'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
    Plus,
    Pencil,
    Trash2,
    Shield,
    X,
    Loader2,
    Search,
    AlertCircle,
    CheckCircle2,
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
    "President",
    "Vice President",
    "General Secretary",
    "Women Commissioner",
    "Financial Secretary",
    "Organizer",
    "Public Relations Officer",
    "Member"
];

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
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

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

    const showSuccess = (msg: string) => {
        setSuccessMessage(msg);
        setTimeout(() => setSuccessMessage(null), 4000);
    };

    // Fetch all positions from controller (GET /positions)
    const fetchPositions = useCallback(async (showLoader = true) => {
        try {
            if (showLoader) {
                setLoading(true);
            }
            setError(null);

            const res = await api.get('/positions');

            const data: Position[] = Array.isArray(res.data)
                ? res.data
                : (res.data as { data: Position[] })?.data || [];

            // Sort the positions based on the predefined hierarchy
            const sortedData = [...data].sort((a, b) => {
                const indexA = POSITION_ORDER.indexOf(a.title);
                const indexB = POSITION_ORDER.indexOf(b.title);

                if (indexA !== -1 && indexB !== -1) return indexA - indexB;
                if (indexA !== -1) return -1;
                if (indexB !== -1) return 1;
                return a.title.localeCompare(b.title);
            });

            setPositions(sortedData);

            if (sortedData.length > 0) {
                setSelectedPositionId((prev) => prev ?? sortedData[0].id);
            }
        } catch (err: unknown) {
            const apiError = err as ApiError;
            setError(apiError?.response?.data?.message || 'Failed to fetch positions from server');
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
            setError(`"${trimmed}" is not a grantable permission.`);
            return;
        }

        setError(null);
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
            setError(null);

            if (editingPosition) {
                const dto: UpdatePositionDto = {
                    title: title.trim(),
                    description: description.trim() || undefined,
                    permissions,
                };

                const targetId = editingPosition.id || encodeURIComponent(editingPosition.title);
                await api.patch(`/positions/${targetId}`, dto);
                showSuccess(`Position "${dto.title}" updated successfully.`);
            } else {
                const dto: CreatePositionDto = {
                    title: title.trim(),
                    description: description.trim() || undefined,
                    permissions,
                };

                await api.post('/positions', dto);
                showSuccess(`Position "${dto.title}" created successfully.`);
            }

            setIsModalOpen(false);
            fetchPositions();
        } catch (err: unknown) {
            const apiError = err as ApiError;
            setError(apiError?.response?.data?.message || 'Operation failed. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Delete Handler (DELETE /positions/:id)
    const handleDelete = async () => {
        if (!deletingPosition) return;

        try {
            setIsSubmitting(true);
            setError(null);

            const targetId = deletingPosition.id || encodeURIComponent(deletingPosition.title);
            await api.delete(`/positions/${targetId}`);

            showSuccess(`Position "${deletingPosition.title}" deleted successfully.`);

            if (selectedPositionId === deletingPosition.id) {
                setSelectedPositionId(null);
            }

            setDeletingPosition(null);
            fetchPositions();
        } catch (err: unknown) {
            const apiError = err as ApiError;
            setError(apiError?.response?.data?.message || 'Failed to delete position.');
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
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-gray-200 pb-5">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <Shield className="w-6 h-6 text-blue-950" />
                        Position & Roles Management
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Select a position on the left to view and manage its explicit permissions.
                    </p>
                </div>

                <button
                    onClick={handleOpenCreateModal}
                    className="flex items-center gap-2 bg-blue-950 hover:bg-indigo-700 text-white font-semibold px-4 py-2.5 rounded-lg transition shadow-sm"
                >
                    <Plus size={18} />
                    <span>Add Position</span>
                </button>
            </div>

            {/* Notifications */}
            {error && (
                <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 text-red-800 rounded-xl text-sm">
                    <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
                    <p className="flex-1">{error}</p>
                    <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
                        <X size={16} />
                    </button>
                </div>
            )}

            {successMessage && (
                <div className="flex items-center gap-3 p-4 bg-green-50 border border-green-200 text-green-800 rounded-xl text-sm">
                    <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
                    <p className="flex-1">{successMessage}</p>
                </div>
            )}

            {/* Loading State */}
            {loading ? (
                <div className="flex flex-col items-center justify-center py-20 bg-white border border-gray-200 rounded-2xl text-gray-400">
                    <Loader2 className="w-8 h-8 animate-spin mb-3 text-blue-950" />
                    <p className="text-sm">Loading positions from server...</p>
                </div>
            ) : filteredPositions.length === 0 ? (
                /* Empty State */
                <div className="text-center py-16 bg-gray-50 border border-dashed border-gray-300 rounded-xl">
                    <Shield className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                    <p className="text-gray-600 font-medium">No positions found</p>
                    <p className="text-gray-400 text-sm mt-1">
                        {searchQuery ? 'Try matching a different search term.' : 'Click "Add Position" to get started.'}
                    </p>
                </div>
            ) : (
                /* Master-Detail / Vertical Tabs Container */
                <div className="grid grid-cols-1 md:grid-cols-12 bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden min-h-130">

                    {/* LEFT COLUMN: Vertical Tabs List */}
                    <div className="md:col-span-4 border-r border-gray-200 bg-gray-50/50 p-4 space-y-3 flex flex-col">
                        {/* Search Input */}
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search positions..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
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
                                                ? 'bg-blue-950  text-white shadow-md font-medium'
                                                : 'hover:bg-gray-100 text-gray-700 hover:text-gray-900'
                                        }`}
                                    >
                                        <div className="truncate pr-2">
                                            <p className={`text-sm font-semibold truncate ${isSelected ? 'text-white' : 'text-gray-900'}`}>
                                                {pos.title}
                                            </p>
                                            <p className={`text-xs truncate mt-0.5 ${isSelected ? 'text-indigo-100' : 'text-gray-400'}`}>
                                                {permCount} {permCount === 1 ? 'permission' : 'permissions'}
                                            </p>
                                        </div>
                                        <ChevronRight
                                            className={`w-4 h-4 shrink-0 transition-transform ${
                                                isSelected ? 'text-white translate-x-0.5' : 'text-gray-400 group-hover:text-gray-600'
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
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-gray-100 pb-5">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h2 className="text-xl font-bold text-gray-900">{selectedPosition.title}</h2>
                                        </div>
                                        {selectedPosition.description ? (
                                            <p className="text-sm text-gray-600 mt-1">{selectedPosition.description}</p>
                                        ) : (
                                            <p className="text-sm text-gray-400 italic mt-1">No description attached to this position.</p>
                                        )}
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            onClick={() => handleOpenEditModal(selectedPosition)}
                                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                                        >
                                            <Pencil size={14} />
                                            <span>Edit</span>
                                        </button>
                                        <button
                                            onClick={() => setDeletingPosition(selectedPosition)}
                                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition"
                                        >
                                            <Trash2 size={14} />
                                            <span>Delete</span>
                                        </button>
                                    </div>
                                </div>

                                {/* Permissions Grid Section */}
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
                                            <Key className="w-4 h-4 text-blue-950" />
                                            Assigned Permissions ({selectedPosition.permissions?.length || 0})
                                        </h3>
                                    </div>

                                    {selectedPosition.permissions && selectedPosition.permissions.length > 0 ? (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {selectedPosition.permissions.map((perm) => (
                                                <div
                                                    key={perm}
                                                    className="flex items-center gap-2.5 p-3 bg-indigo-50/50 border border-indigo-100/80 rounded-xl text-xs font-semibold text-indigo-950"
                                                >
                                                    <Lock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                                    <span className="truncate">{perm}</span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="p-8 border border-dashed border-gray-200 rounded-2xl text-center bg-gray-50/50">
                                            <Shield className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                                            <p className="text-sm font-medium text-gray-600">No permissions assigned</p>
                                            <p className="text-xs text-gray-400 mt-1">
                                                Click &#34;Edit&#34; above to add permissions for this role.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-gray-400 py-16">
                                <Shield className="w-10 h-10 text-gray-300 mb-2" />
                                <p className="text-sm font-medium">Select a position from the left tab list to view details</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* CREATE / EDIT MODAL */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-gray-100 relative">
                        <div className="flex justify-between items-center mb-5 border-b border-gray-100 pb-3">
                            <h2 className="text-lg font-bold text-gray-900">
                                {editingPosition ? 'Edit Position' : 'Create New Position'}
                            </h2>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Position Title <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. Women's Commissioner, Treasurer"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                                <textarea
                                    rows={3}
                                    placeholder="Responsibilities or details for this position..."
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Permissions</label>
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
                                        className="flex-1 px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                    />
                                    <datalist id="grantable-permissions">
                                        {availablePermissions
                                            .filter((p) => !permissions.includes(p))
                                            .map((p) => <option key={p} value={p} />)}
                                    </datalist>
                                    <button
                                        type="button"
                                        onClick={handleAddPermission}
                                        className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold rounded-lg transition"
                                    >
                                        Add
                                    </button>
                                </div>

                                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1">
                                    {permissions.map((perm) => (
                                        <span
                                            key={perm}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-indigo-50 text-indigo-700 rounded-md font-medium border border-indigo-200"
                                        >
                                            {perm}
                                            <button
                                                type="button"
                                                onClick={() => handleRemovePermission(perm)}
                                                className="hover:text-indigo-900"
                                            >
                                                <X size={12} />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting || !title.trim()}
                                    className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-semibold disabled:opacity-50 transition"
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
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-100">
                        <h3 className="text-lg font-bold text-gray-900 mb-2">Delete Position</h3>
                        <p className="text-sm text-gray-600 mb-6">
                            Are you sure you want to delete the position{' '}
                            <strong className="text-gray-900">&#34;{deletingPosition.title}&#34;</strong>?
                            This action cannot be undone.
                        </p>

                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setDeletingPosition(null)}
                                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleDelete}
                                disabled={isSubmitting}
                                className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-semibold disabled:opacity-50 transition"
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