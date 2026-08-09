'use client';

import { useState } from 'react';
import MembersSummaryPage from './members-view/MembersSummaryPage';
import MembersListPage from './members-view/MembersListPage';

export default function MembersTab() {
    // State to toggle between the Summary view and the List/Directory view
    const [activeView, setActiveView] = useState<'summary' | 'list'>('summary');

    return (
        <div className="w-full animate-in fade-in duration-500">
            {/* --- TOP NAVIGATION CONTROL --- */}
            <div className="mb-6 flex items-center border-b border-line pb-4">
                <div className="flex bg-panel border border-line rounded-lg p-1 space-x-1 shadow-sm inline-flex">
                    <button
                        onClick={() => setActiveView('summary')}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-md text-sm font-bold transition-all duration-200 shadow-sm border border-line-soft ${
                            activeView === 'summary'
                                ? 'shadow-sm border border-line-soft text-white bg-blue-950'
                                : 'text-ink-muted hover:text-ink hover:bg-panel-alt'
                        }`}
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                        </svg>
                        Overview Summary
                    </button>

                    <button
                        onClick={() => setActiveView('list')}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-md text-sm font-bold transition-all duration-200 shadow-sm border border-line-soft ${
                            activeView === 'list'
                                ? 'shadow-sm border border-line-soft text-white bg-blue-950'
                                : 'text-ink-muted hover:text-ink hover:bg-panel-alt'
                        }`}
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                        </svg>
                        Member Directory
                    </button>
                </div>
            </div>

            {/* --- ACTIVE VIEW RENDERING --- */}
            <div className="relative w-full">
                {activeView === 'summary' ? (
                    <MembersSummaryPage />
                ) : (
                    <MembersListPage />
                )}
            </div>
        </div>
    );
}