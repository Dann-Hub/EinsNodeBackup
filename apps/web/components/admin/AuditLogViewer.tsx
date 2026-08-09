'use client';

import { useEffect, useState, useCallback } from 'react';
import { fetchAuditLogs } from '@/services/audit.service';
import { logger } from '@/utils/logger';

interface AuditLog {
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    description: string;
    createdAt: string;
    user?: { name: string; email: string };
}

export const AuditLogViewer = () => {
    const [logs, setLogs] = useState<AuditLog[]>([]);

    const loadLogs = useCallback(async () => {
        try {
            const data = await fetchAuditLogs();
            // Defensive check: ensure data is always an array
            setLogs(Array.isArray(data) ? data : []);
        } catch (error) {
            logger.error('Failed to fetch logs:', error);
            setLogs([]);
        }
    }, []);

    useEffect(() => {
        // Buffer the fetch to prevent the setLoading()-style cascading render
        const runFetch = async () => {
            await Promise.resolve();
            loadLogs();
        };
        runFetch();
    }, [loadLogs]);

    return (
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-line">
            {/*<h2 className="text-xl font-semibold mb-4">System Audit Trail</h2>*/}
            <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-line">
                    <thead className="bg-panel-alt">
                    <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase">Action</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase">Entity</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase">User</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-ink-muted uppercase">Timestamp</th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                    {Array.isArray(logs) && logs.length > 0 ? (
                        logs.map((log) => (
                            <tr key={log.id} className="hover:bg-panel-alt">
                                <td className="px-4 py-3 text-sm text-ink font-medium">{log.action}</td>
                                <td className="px-4 py-3 text-sm text-ink-muted">{log.entityType}</td>
                                <td className="px-4 py-3 text-sm text-ink-muted">{log.user?.name || 'System'}</td>
                                <td className="px-4 py-3 text-sm text-ink-muted">
                                    {new Date(log.createdAt).toLocaleString()}
                                </td>
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={4} className="px-4 py-8 text-center text-ink-muted">
                                No audit logs found.
                            </td>
                        </tr>
                    )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};