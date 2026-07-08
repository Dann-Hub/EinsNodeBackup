"use client";

import React, { useState, useEffect } from 'react';
import {
    Search, Eye, X, Clock, User, Activity,
    Globe, Filter, ChevronLeft,
    ChevronRight, AlertCircle
} from 'lucide-react';
import { format } from 'date-fns';
import dynamic from 'next/dynamic';

/**
 * FIX: SSR Errors
 * Dynamically import client-side heavy libraries
 */
const ReactJson = dynamic(() => import('react-json-view'), { ssr: false });
const ReactDiffViewer = dynamic(() => import('react-diff-viewer-continued'), { ssr: false });

// --- TYPES (Fixes ESLint "any") ---
type JsonValue = string | number | boolean | null | { [key: string]: JsonValue } | JsonValue[];

interface AuditLog {
    id: string;
    action: string;
    entity: string;
    description: string;
    ipAddress: string;
    userAgent: string;
    beforeState: JsonValue;
    afterState: JsonValue;
    userEmail: string;
    userName: string;
    createdAt: string;
}

interface MetaData {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

// --- CONSTANTS ---
const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const API_PATH = '/api'; // FIX: Your NestJS setGlobalPrefix('api')

const AuditLogDashboard = () => {
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [meta, setMeta] = useState<MetaData | null>(null);
    const [loading, setLoading] = useState(true); // Default to true
    const [error, setError] = useState<string | null>(null);
    const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [entity, setEntity] = useState('');
    const [refreshTrigger, setRefreshTrigger] = useState(0);

    // This effect handles the data fetching lifecycle
    useEffect(() => {
        let isMounted = true;

        const performFetch = async () => {
            // NOTE: We do NOT call setLoading(true) or setError(null) here.
            // They are handled by the button click (handleApplyFilters).

            try {
                const params = new URLSearchParams({
                    page: page.toString(),
                    limit: '10',
                    ...(search && { search }),
                    ...(entity && { entity }),
                });

                const response = await fetch(`${BASE_URL}${API_PATH}/audit-logs?${params}`, {
                    method: 'GET',
                    headers: { 'Accept': 'application/json' },
                    credentials: 'include',
                });

                if (!response.ok) {
                    throw new Error(`Error ${response.status}: Failed to fetch`);
                }

                const result = await response.json();

                if (isMounted) {
                    setLogs(result.data);
                    setMeta(result.meta);
                }
            } catch (err: unknown) {
                if (isMounted) {
                    setError(err instanceof Error ? err.message : 'An error occurred');
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        performFetch();

        return () => { isMounted = false; };
        // We only listen to these specific state changes to trigger a re-fetch;
        // `search` is intentionally excluded since it's only applied when the user
        // submits the filter form (see handleApplyFilters), not on every keystroke.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, entity, refreshTrigger]);

    const handleApplyFilters = (e: React.FormEvent) => {
        e.preventDefault();
        // Trigger state updates here (SAFE: triggered by user event, not effect)
        setLoading(true);
        setError(null);
        setPage(1);
        setRefreshTrigger(prev => prev + 1);
    };

    const handlePageChange = (newPage: number) => {
        setLoading(true);
        setPage(newPage);
    };

    return (
        <div className="min-h-screen bg-[#F8FAFC] p-4 md:p-8 text-slate-900">
            <div className="max-w-7xl mx-auto">

                {/* HEADER */}
                <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Audit Logs</h1>
                        <p className="text-slate-500 mt-1">Track every action across the system.</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse" />
                        <span className="text-sm font-medium text-slate-600">System Live</span>
                    </div>
                </div>

                {/* FILTERS */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 mb-6">
                    <form onSubmit={handleApplyFilters} className="flex flex-wrap gap-4 items-end">
                        <div className="flex-1 min-w-[280px]">
                            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 block">Search Details</label>
                            <div className="relative">
                                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search by user email, name, or description..."
                                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="w-full md:w-48">
                            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 block">Entity Type</label>
                            <select
                                className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                value={entity}
                                onChange={(e) => setEntity(e.target.value)}
                            >
                                <option value="">All Entities</option>
                                <option value="USER">User Management</option>
                                <option value="MEMBER">Member Data</option>
                                <option value="LOGIN">Auth Events</option>
                            </select>
                        </div>

                        <button
                            type="submit"
                            className="bg-slate-900 text-white px-6 py-2 rounded-xl font-semibold text-sm hover:bg-slate-800 transition-all flex items-center gap-2 shadow-lg shadow-slate-200"
                        >
                            <Filter className="h-4 w-4" /> Filter Logs
                        </button>
                    </form>
                </div>

                {/* ERROR STATE */}
                {error && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl mb-6 flex items-center gap-3">
                        <AlertCircle className="h-5 w-5" />
                        <span className="text-sm font-medium">{error}</span>
                    </div>
                )}

                {/* TABLE */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                            <tr className="bg-slate-50/50 border-b border-slate-200">
                                <th className="px-6 py-4 text-[11px] font-bold text-slate-400 uppercase">Timestamp</th>
                                <th className="px-6 py-4 text-[11px] font-bold text-slate-400 uppercase">Action</th>
                                <th className="px-6 py-4 text-[11px] font-bold text-slate-400 uppercase">Entity</th>
                                <th className="px-6 py-4 text-[11px] font-bold text-slate-400 uppercase">COMMITTED BY</th>
                                <th className="px-6 py-4 text-right"></th>
                            </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                [...Array(5)].map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        <td colSpan={5} className="px-6 py-6"><div className="h-4 bg-slate-100 rounded w-full" /></td>
                                    </tr>
                                ))
                            ) : logs.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-6 py-20 text-center text-slate-400">No logs found matching your criteria.</td>
                                </tr>
                            ) : logs.map((log) => (
                                <tr key={log.id} className="hover:bg-slate-50/80 transition-colors group">
                                    <td className="px-6 py-4">
                                        <div className="text-sm font-medium text-slate-700">{format(new Date(log.createdAt), 'MMM dd, yyyy')}</div>
                                        <div className="text-[11px] text-slate-400 font-mono">{format(new Date(log.createdAt), 'HH:mm:ss')}</div>
                                    </td>
                                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-tight
                        ${log.action.includes('CREATE') || log.action === 'REGISTER' ? 'bg-emerald-100 text-emerald-700' :
                          log.action.includes('DELETE') ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-700'}`}>
                        {log.action}
                      </span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="text-sm font-semibold text-slate-700">{log.entity}</div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="text-sm font-medium text-slate-900">{log.userName || 'System'}</div>
                                        <div className="text-xs text-slate-400">{log.userEmail}</div>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <button
                                            onClick={() => setSelectedLog(log)}
                                            className="p-2 hover:bg-white hover:shadow-md border border-transparent hover:border-slate-200 rounded-xl transition-all text-slate-400 hover:text-blue-600"
                                        >
                                            <Eye className="h-4 w-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>

                    {/* PAGINATION */}
                    {meta && (
                        <div className="px-6 py-4 bg-slate-50/50 border-t border-slate-200 flex items-center justify-between">
                            <p className="text-xs font-medium text-slate-500">
                                Showing <span className="text-slate-900">{logs.length}</span> of <span className="text-slate-900">{meta.total}</span> records
                            </p>
                            <div className="flex gap-2">
                                <button
                                    disabled={page === 1}
                                    onClick={() => handlePageChange(page - 1)}
                                    className="p-2 bg-white border border-slate-200 rounded-lg disabled:opacity-30 hover:bg-slate-50 transition-colors"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                <button
                                    disabled={page >= meta.totalPages}
                                    onClick={() => handlePageChange(page + 1)}
                                    className="p-2 bg-white border border-slate-200 rounded-lg disabled:opacity-30 hover:bg-slate-50 transition-colors"
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* DETAIL MODAL */}
            {selectedLog && (
                <LogDetailPanel log={selectedLog} onClose={() => setSelectedLog(null)} />
            )}
        </div>
    );
};

// --- SUBCOMPONENT: DETAIL PANEL ---
const LogDetailPanel = ({ log, onClose }: { log: AuditLog, onClose: () => void }) => {
    const [viewMode, setViewMode] = useState<'diff' | 'json'>('diff');

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-end">
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity" onClick={onClose} />

            <div className="relative w-full max-w-4xl bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
                {/* Modal Header */}
                <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white">
                    <div>
                        <div className="flex items-center gap-3 mb-1">
                            <h2 className="text-xl font-bold text-slate-900">{log.action} Event</h2>
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-100 text-slate-500 rounded uppercase">{log.entity}</span>
                        </div>
                        <p className="text-xs text-slate-400 font-mono">{log.id}</p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-400 hover:text-slate-900">
                        <X className="h-6 w-6" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-8">
                    {/* Metadata Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                        <MetaItem icon={<User />} label="COMMITTED BY" value={log.userName} subValue={log.userEmail} />
                        <MetaItem icon={<Clock />} label="Date" value={format(new Date(log.createdAt), 'PP')} subValue={format(new Date(log.createdAt), 'pp')} />
                        <MetaItem icon={<Globe />} label="IP Address" value={log.ipAddress} />
                        <MetaItem icon={<Activity />} label="Entity ID" value={log.entity || 'N/A'} />
                    </div>

                    {/* Description */}
                    <div className="bg-blue-50/50 border border-blue-100 rounded-2xl p-5 mb-8">
                        <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-wider mb-2">Description</h3>
                        <p className="text-slate-700 leading-relaxed">{log.description || 'No detailed description available.'}</p>
                    </div>

                    {/* State Comparison Toggle */}
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-sm font-bold text-slate-900 uppercase">State Comparison</h3>
                        <div className="flex bg-slate-100 p-1 rounded-xl">
                            <button
                                onClick={() => setViewMode('diff')}
                                className={`px-4 py-1.5 text-[11px] font-bold rounded-lg transition-all ${viewMode === 'diff' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}
                            >
                                Visual Diff
                            </button>
                            <button
                                onClick={() => setViewMode('json')}
                                className={`px-4 py-1.5 text-[11px] font-bold rounded-lg transition-all ${viewMode === 'json' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}
                            >
                                Raw JSON
                            </button>
                        </div>
                    </div>

                    <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-inner bg-slate-50 min-h-[400px]">
                        {viewMode === 'diff' ? (
                            <ReactDiffViewer
                                oldValue={JSON.stringify(log.beforeState || {}, null, 2)}
                                newValue={JSON.stringify(log.afterState || {}, null, 2)}
                                splitView={true}
                                leftTitle="Before Change"
                                rightTitle="After Change"
                                styles={{
                                    variables: {
                                        // FIX: Variables must be inside a 'light' or 'dark' object
                                        light: {
                                            diffViewerBackground: '#F8FAFC',
                                            addedBackground: '#ECFDF5',
                                            addedColor: '#065F46',
                                            removedBackground: '#FEF2F2',
                                            removedColor: '#991B1B',
                                            wordAddedBackground: '#D1FAE5',
                                            wordRemovedBackground: '#FEE2E2',
                                        },
                                    },
                                    contentText: { fontSize: '12px', lineHeight: '20px' },
                                }}
                            />
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-slate-200 h-full">
                                <div className="bg-white p-6">
                                    <h4 className="text-[10px] font-bold text-rose-500 uppercase mb-4">Original State</h4>
                                    <ReactJson
                                        src={log.beforeState as object || {}}
                                        theme="rjv-default"
                                        collapsed={2}
                                        enableClipboard={false}
                                        displayDataTypes={false}
                                        style={{ fontSize: '12px', fontFamily: 'var(--font-mono)' }}
                                    />
                                </div>
                                <div className="bg-white p-6">
                                    <h4 className="text-[10px] font-bold text-emerald-500 uppercase mb-4">Modified State</h4>
                                    <ReactJson
                                        src={log.afterState as object || {}}
                                        theme="rjv-default"
                                        collapsed={2}
                                        enableClipboard={false}
                                        displayDataTypes={false}
                                        style={{ fontSize: '12px', fontFamily: 'var(--font-mono)' }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

const MetaItem = ({ icon, label, value, subValue }: { icon: React.ReactNode, label: string, value: string, subValue?: string }) => (
    <div className="flex gap-3">
        <div className="h-9 w-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
            {/*
          FIX: Check if it's a valid element, then cast the Element type
          to let TypeScript know it accepts a 'size' property.
      */}
            {React.isValidElement(icon)
                ? React.cloneElement(icon as React.ReactElement<{ size?: number | string }>, { size: 18 })
                : icon
            }
        </div>
        <div className="flex flex-col">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">{label}</span>
            <span className="text-sm font-semibold text-slate-900 truncate max-w-[150px]">{value}</span>
            {subValue && <span className="text-[11px] text-slate-400 truncate max-w-[150px]">{subValue}</span>}
        </div>
    </div>
);

export default AuditLogDashboard;