'use client';

export default function PlaceholderTab({ tabName }: { tabName: string }) {
    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-400">
            <div className="flex flex-col gap-1.5 pb-2">
                <h1 className="text-3xl font-extrabold text-[#091530] tracking-tight">{tabName} Interface</h1>
                <p className="text-slate-500 text-sm">Review status details and perform specialized workspace processes.</p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200/80 p-8 shadow-sm text-center flex flex-col items-center justify-center min-h-[400px]">
                <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center text-[#091530] mb-4 border border-slate-200">
                    {/* Placeholder Icon */}
                    <svg className="w-8 h-8 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                    </svg>
                </div>
                <h3 className="text-lg font-bold text-[#091530] mb-2">{tabName} System Module</h3>
                <p className="text-slate-500 text-sm max-w-sm mx-auto leading-relaxed">
                    The specialized dashboard system and execution features for this module are currently configured under background security permissions.
                </p>
            </div>
        </div>
    );
}