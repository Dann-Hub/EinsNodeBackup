'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';

// --- INTERFACES ---
interface OverallSummary {
    total: number;
    freshers: number;
    continuing: number;
    alumni: number;
}

interface GroupSummary {
    name: string;
    total: number;
    freshers: number;
    continuing: number;
    alumni: number;
}

// Added 'gender' to TabKey
type TabKey = 'department' | 'programme' | 'level' | 'gender';

// New interface structure reflecting the nested backend data
interface NestedGroupData {
    total: number;
    FRESHER: number;
    CONTINUING: number;
    ALUMNI: number;
}

interface BackendStatisticsResponse {
    members: {
        total: number;
        active: number;
        alumni: number;
        inactive: number;
        byCategory: Record<string, number>;
    };
    academics: {
        byLevel: Record<string, NestedGroupData>;
        byDepartment: Record<string, NestedGroupData>;
        byProgramme: Record<string, NestedGroupData>;
        byGender: Record<string, NestedGroupData>; // Added to backend schema
    };
}

export default function MembersSummaryPage() {
    // --- STATE ---
    const [activeTab, setActiveTab] = useState<TabKey>('department');
    const [isLoading, setIsLoading] = useState(true);

    const [overallStats, setOverallStats] = useState<OverallSummary>({
        total: 0, freshers: 0, continuing: 0, alumni: 0
    });

    const [academicsData, setAcademicsData] = useState<BackendStatisticsResponse['academics'] | null>(null);

    // --- DATA FETCHING ---
    const fetchSummaryData = useCallback(async () => {
        setIsLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dashboard/statistics`, {
                credentials: 'include'
            });

            if (res.ok) {
                const responseJson: unknown = await res.json();
                const data = responseJson as BackendStatisticsResponse;

                setOverallStats({
                    total: data.members.total || 0,
                    freshers: data.members.byCategory['FRESHER'] || 0,
                    continuing: data.members.byCategory['CONTINUING'] || 0,
                    alumni: data.members.byCategory['ALUMNI'] || 0,
                });

                setAcademicsData(data.academics);
            } else {
                toast.error('Failed to retrieve statistics from the server.');
            }
        } catch {
            toast.error('Network error while fetching statistics.');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchSummaryData();
    }, [fetchSummaryData]);

    // --- DERIVED DATA ---
    const groupedStats = useMemo(() => {
        if (!academicsData) return [];

        let activeDataRecord: Record<string, NestedGroupData> = {};

        // Added gender routing and fallback empty objects for safety
        if (activeTab === 'department') {
            activeDataRecord = academicsData.byDepartment || {};
        } else if (activeTab === 'programme') {
            activeDataRecord = academicsData.byProgramme || {};
        } else if (activeTab === 'level') {
            activeDataRecord = academicsData.byLevel || {};
        } else if (activeTab === 'gender') {
            activeDataRecord = academicsData.byGender || {};
        }

        const mappedArray: GroupSummary[] = Object.entries(activeDataRecord).map(([name, stats]) => ({
            name,
            total: stats.total || 0,
            freshers: stats.FRESHER || 0,
            continuing: stats.CONTINUING || 0,
            alumni: stats.ALUMNI || 0
        }));

        // 🔥 THE FIX: Conditional Sorting
        if (activeTab === 'level') {
            // Sort ascending by the level name (100 to 400)
            mappedArray.sort((a, b) => {
                const numA = parseInt(a.name.replace(/\D/g, ''), 10) || 0;
                const numB = parseInt(b.name.replace(/\D/g, ''), 10) || 0;
                return numA - numB;
            });
        } else {
            // Sort descending by highest member count for all other tabs
            mappedArray.sort((a, b) => b.total - a.total);
        }

        return mappedArray;
    }, [activeTab, academicsData]);


    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-500">
            <div>
                <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Membership Summary</h1>
                <p className="text-ink-muted text-sm mt-1">High-level distribution and statistical breakdown of all registered members.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-card border border-line p-5 rounded-md shadow-sm flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-ink-faint uppercase tracking-wider mb-2">Total Members</span>
                    <div className="flex items-end justify-between">
                        <span className="font-display text-3xl font-bold text-ink">{isLoading ? '-' : overallStats.total.toLocaleString()}</span>
                        <div className="p-2 bg-panel-alt rounded-md text-ink-muted">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                        </div>
                    </div>
                </div>

                <div className="bg-card border border-line p-5 rounded-md shadow-sm flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-badge-green-text/70 uppercase tracking-wider mb-2">Total Freshers</span>
                    <div className="flex items-end justify-between">
                        <span className="font-display text-3xl font-bold text-badge-green-text">{isLoading ? '-' : overallStats.freshers.toLocaleString()}</span>
                        <div className="p-2 bg-badge-green-bg rounded-md text-badge-green-text">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>
                        </div>
                    </div>
                </div>

                <div className="bg-card border border-line p-5 rounded-md shadow-sm flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-badge-blue-text/70 uppercase tracking-wider mb-2">Continuing Students</span>
                    <div className="flex items-end justify-between">
                        <span className="font-display text-3xl font-bold text-badge-blue-text">{isLoading ? '-' : overallStats.continuing.toLocaleString()}</span>
                        <div className="p-2 bg-badge-blue-bg rounded-md text-badge-blue-text">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        </div>
                    </div>
                </div>

                <div className="bg-card border border-line p-5 rounded-md shadow-sm flex flex-col justify-between">
                    <span className="text-[11px] font-bold text-badge-amber-text/70 uppercase tracking-wider mb-2">Total Alumni</span>
                    <div className="flex items-end justify-between">
                        <span className="font-display text-3xl font-bold text-badge-amber-text">{isLoading ? '-' : overallStats.alumni.toLocaleString()}</span>
                        <div className="p-2 bg-badge-amber-bg rounded-md text-badge-amber-text">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14l9-5-9-5-9 5 9 5z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14zm-4 6v-7.5l4-2.222" /></svg>
                        </div>
                    </div>
                </div>
            </div>

            <div className="bg-card border border-line rounded-md overflow-hidden">
                <div className="border-b border-line px-4 py-3 bg-panel-alt/50">
                    <div className="flex space-x-2">
                        {/* Added 'gender' to mapping array */}
                        {(['department', 'programme', 'level', 'gender'] as TabKey[]).map((tab) => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                className={`px-4 py-2 rounded-md text-sm font-bold transition-all duration-200 capitalize ${
                                    activeTab === tab
                                        ? 'bg-navy-950 text-ink-inverse shadow-sm'
                                        : 'text-ink-muted hover:text-ink hover:bg-panel'
                                }`}
                            >
                                By {tab}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="overflow-x-auto min-h-75 relative">
                    {isLoading ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-card/50 backdrop-blur-sm z-10 gap-3 text-ink-muted font-semibold">
                            <div className="w-6 h-6 border-2 border-t-amber-accent border-transparent rounded-full animate-spin" />
                            <span>Retrieving statistical groupings...</span>
                        </div>
                    ) : null}

                    <table className="min-w-full">
                        <thead className="bg-panel-alt">
                        <tr>
                            <th scope="col" className="px-6 py-3.5 text-left text-[11px] font-bold text-ink-faint uppercase tracking-wider">
                                {/* Added dynamic label for gender */}
                                {activeTab === 'department'
                                    ? 'Department Name'
                                    : activeTab === 'programme'
                                        ? 'Programme of Study'
                                        : activeTab === 'level'
                                            ? 'Academic Level'
                                            : 'Gender'}
                            </th>
                            <th scope="col" className="px-6 py-3.5 text-right text-[11px] font-bold text-ink-faint uppercase tracking-wider">Total Members</th>
                            <th scope="col" className="px-6 py-3.5 text-right text-[11px] font-bold text-badge-green-text uppercase tracking-wider">Freshers</th>
                            <th scope="col" className="px-6 py-3.5 text-right text-[11px] font-bold text-badge-blue-text uppercase tracking-wider">Continuing</th>
                            <th scope="col" className="px-6 py-3.5 text-right text-[11px] font-bold text-badge-amber-text uppercase tracking-wider">Alumni</th>
                        </tr>
                        </thead>
                        <tbody className="divide-y divide-line-soft bg-card">
                        {groupedStats.length > 0 ? (
                            groupedStats.map((group, idx) => (
                                <tr key={idx} className="hover:bg-panel-alt/60 transition">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="text-sm font-semibold text-ink">{group.name}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right">
                                        <div className="text-sm font-bold text-ink">{group.total.toLocaleString()}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right">
                                        <div className="text-sm font-medium text-ink-muted">{group.freshers.toLocaleString()}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right">
                                        <div className="text-sm font-medium text-ink-muted">{group.continuing.toLocaleString()}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right">
                                        <div className="text-sm font-medium text-ink-muted">{group.alumni.toLocaleString()}</div>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            !isLoading && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-12 text-center text-sm font-medium text-ink-faint">
                                        No distribution data available for {activeTab}.
                                    </td>
                                </tr>
                            )
                        )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}