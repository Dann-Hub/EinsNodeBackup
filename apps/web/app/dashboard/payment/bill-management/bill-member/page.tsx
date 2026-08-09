'use client';

import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import axios from 'axios';
import { Search, Upload, CheckCircle2, AlertCircle, X } from 'lucide-react';

// --- Types ---
interface SelectiveBill {
    id: string;
    itemName: string;
    amount: number;
    year: string;
}

interface MemberVerification {
    id: string;
    indexNumber: string;
    fullName: string;
    level: string;
    program: string;
}

export default function SelectiveBillManager() {
    const [bills, setBills] = useState<SelectiveBill[]>([]);
    const [activeTab, setActiveTab] = useState<'single' | 'bulk'>('single');
    const [selectedBillId, setSelectedBillId] = useState<string>('');
    const [isLoading, setIsLoading] = useState(false);

    // Single Assignment State
    const [indexNumber, setIndexNumber] = useState('');
    const [verifiedMember, setVerifiedMember] = useState<MemberVerification | null>(null);
    const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);

    // Bulk Upload State
    const [file, setFile] = useState<File | null>(null);

    // 1. Fetch SELECTIVE bills on mount
    useEffect(() => {
        const fetchSelectiveBills = async () => {
            try {
                const res = await axios.get(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dues-config?type=SELECTIVE`);
                const data = res.data?.data || res.data;
                setBills(Array.isArray(data) ? data : []);
            } catch {
                toast.error("Failed to load selective bills");
            }
        };
        void fetchSelectiveBills();
    }, []);

    // 2. Handle Member Verification
    const handleVerifyMember = async () => {
        if (!indexNumber.trim() || !selectedBillId) {
            toast.error("Please select a bill and enter an index/reference number.");
            return;
        }

        setIsLoading(true);
        try {
            const safeIdentifier = encodeURIComponent(indexNumber.trim());
            const res = await axios.get(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/${safeIdentifier}`);

            const memberData = res.data?.data || res.data;

            if (!memberData || !memberData.id) {
                throw new Error("Invalid member data returned");
            }

            setVerifiedMember({
                id: memberData.id,
                indexNumber: memberData.indexNumber || memberData.referenceNumber || 'N/A',
                fullName: memberData.fullName || [memberData.firstName, memberData.lastName].filter(Boolean).join(' ') || 'Unknown Name',
                level: memberData.level || 'N/A',
                program: memberData.program || 'N/A'
            });

            setIsVerifyModalOpen(true);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.message || "Could not find a student with that index or reference number.");
            } else {
                toast.error("Could not find a student with that index or reference number.");
            }
        } finally {
            setIsLoading(false);
        }
    };

    // 3. Handle Single Assignment Submission
    const handleConfirmAssignment = async () => {
        if (!verifiedMember || !selectedBillId) return;

        setIsLoading(true);
        try {
            // Updated to match the newly created array-based backend endpoint
            await axios.post(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dues-config/${selectedBillId}/assign`, {
                memberIds: [verifiedMember.id]
            });

            toast.success(`Bill successfully assigned to ${verifiedMember.fullName}`);
            setIsVerifyModalOpen(false);
            setIndexNumber('');
            setVerifiedMember(null);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                toast.error(err.response?.data?.message || "Failed to assign bill. They might already be assigned.");
            } else {
                toast.error("Failed to assign bill.");
            }
        } finally {
            setIsLoading(false);
        }
    };

    // 4. Handle Bulk Upload Submission via Frontend CSV Parsing
    const handleBulkUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!file || !selectedBillId) {
            toast.error("Please select a bill and upload a CSV file.");
            return;
        }

        setIsLoading(true);
        const reader = new FileReader();

        reader.onload = async (event) => {
            try {
                const csvText = event.target?.result as string;

                // Parse CSV: split by newline, trim, remove empties
                const rows = csvText.split('\n').map(row => row.trim()).filter(row => row.length > 0);

                // Remove header row if it exists
                if (rows[0].toLowerCase().includes('id') || rows[0].toLowerCase().includes('index')) {
                    rows.shift();
                }

                // Extract IDs (Assuming the member ID is the first column in the CSV)
                const extractedIds = rows.map(row => row.split(',')[0].trim()).filter(id => id.length > 0);

                if (extractedIds.length === 0) {
                    toast.error("No valid IDs found in the CSV.");
                    setIsLoading(false);
                    return;
                }

                // Send the exact JSON payload the backend expects
                const res = await axios.post(
                    `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dues-config/${selectedBillId}/assign`,
                    { memberIds: extractedIds }
                );

                const result = res.data;
                toast.success(result.message || `Successfully assigned bill to members.`);
                setFile(null);

            } catch (err: unknown) {
                if (axios.isAxiosError(err)) {
                    toast.error(err.response?.data?.message || "An error occurred during bulk assignment.");
                } else {
                    toast.error("Failed to parse or upload the CSV file.");
                }
            } finally {
                setIsLoading(false);
            }
        };

        reader.onerror = () => {
            toast.error("Error reading the file.");
            setIsLoading(false);
        }

        // Trigger the file read
        reader.readAsText(file);
    };

    return (
        <div className="w-full text-ink">
            {/* --- Page Header & Description --- */}
            <header className="mb-8">
                <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Selective Bill Assignment</h1>
                <p className="text-sm font-medium text-ink-muted mt-2 max-w-2xl">
                    Assign optional or targeted bills (e.g., penalties, specific field trips, elective resources) to individual students. You can query students by their Index or Reference number, or upload a CSV file to issue assignments in bulk.
                </p>
            </header>

            <div className="max-w-3xl p-6 bg-card border border-line rounded-xl shadow-sm">

                {/* Bill Selection */}
                <div className="mb-8 space-y-1.5">
                    <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-0.5">
                        1. Select Targeted Bill Item
                    </label>
                    <select
                        value={selectedBillId}
                        onChange={(e) => setSelectedBillId(e.target.value)}
                        className="w-full bg-panel border border-line rounded-md px-4 py-3.5 text-sm font-semibold text-ink outline-none focus:border-navy-900 transition-all cursor-pointer appearance-none"
                    >
                        <option value="" disabled>-- Choose a Selective Bill --</option>
                        {bills.map(bill => (
                            <option key={bill.id} value={bill.id}>
                                {bill.itemName} ({bill.year}) — GH₵ {Number(bill.amount).toFixed(2)}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-line mb-6 gap-2">
                    <button
                        onClick={() => setActiveTab('single')}
                        className={`px-5 py-2.5 text-[13px] font-bold tracking-wide transition-colors ${activeTab === 'single' ? 'text-navy-900 border-b-2 border-navy-900' : 'text-ink-faint hover:text-ink'}`}
                    >
                        SINGLE ASSIGNMENT
                    </button>
                    <button
                        onClick={() => setActiveTab('bulk')}
                        className={`px-5 py-2.5 text-[13px] font-bold tracking-wide transition-colors ${activeTab === 'bulk' ? 'text-navy-900 border-b-2 border-navy-900' : 'text-ink-faint hover:text-ink'}`}
                    >
                        BULK CSV UPLOAD
                    </button>
                </div>

                {/* Tab Content: Single */}
                {activeTab === 'single' && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-0.5">
                                2. Search Member by Index / Reference Number
                            </label>
                            <div className="flex flex-col sm:flex-row gap-3">
                                <input
                                    type="text"
                                    placeholder="e.g. 040912345/21"
                                    value={indexNumber}
                                    onChange={(e) => setIndexNumber(e.target.value)}
                                    className="flex-1 bg-panel border border-line rounded-md px-4 py-3.5 text-sm font-medium text-ink outline-none focus:border-navy-900 transition-all"
                                    onKeyDown={(e) => e.key === 'Enter' && handleVerifyMember()}
                                />
                                <button
                                    onClick={handleVerifyMember}
                                    disabled={isLoading || !indexNumber || !selectedBillId}
                                    className="bg-navy-950 text-ink-inverse px-6 py-3.5 rounded-md text-[13px] font-bold uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-navy-900 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                                >
                                    <Search size={16} /> Verify Member
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Tab Content: Bulk */}
                {activeTab === 'bulk' && (
                    <form onSubmit={handleBulkUpload} className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="border-2 border-dashed border-line rounded-lg p-10 text-center hover:bg-panel-alt transition-colors bg-panel/30">
                            <Upload className="mx-auto text-ink-faint mb-3" size={32} />
                            <label className="cursor-pointer">
                                <span className="text-[13px] font-bold text-navy-900 hover:underline">Click to browse for CSV file</span>
                                <input
                                    type="file"
                                    accept=".csv"
                                    className="hidden"
                                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                                />
                            </label>
                            <p className="text-[11px] font-medium text-ink-muted mt-2">
                                {file ? (
                                    <span className="text-badge-green-text font-bold flex items-center justify-center gap-1">
                                        <CheckCircle2 size={14} /> {file.name} ready for upload
                                    </span>
                                ) : (
                                    "CSV file must contain the system's Member IDs (UUIDs) in the first column."
                                )}
                            </p>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={isLoading || !file || !selectedBillId}
                                className="bg-navy-950 text-ink-inverse px-8 py-3.5 rounded-md text-[13px] font-bold uppercase tracking-widest hover:bg-navy-900 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                            >
                                {isLoading ? 'Processing Upload...' : 'Upload & Assign Bills'}
                            </button>
                        </div>
                    </form>
                )}

                {/* Verification Modal Popup */}
                {isVerifyModalOpen && verifiedMember && (
                    <div className="fixed inset-0 bg-navy-950/40 flex items-center justify-center z-50 p-4 backdrop-blur-md animate-in fade-in duration-200">
                        <div className="bg-card w-full max-w-md rounded-xl shadow-2xl overflow-hidden border border-line">
                            <div className="p-5 border-b border-line flex justify-between items-center bg-panel-alt">
                                <h3 className="font-display font-bold text-ink flex items-center gap-2">
                                    <CheckCircle2 size={20} className="text-success" />
                                    Verify Member Details
                                </h3>
                                <button onClick={() => setIsVerifyModalOpen(false)} className="text-ink-faint hover:text-ink transition-colors">
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="p-6 space-y-5">
                                <div className="bg-panel border border-line p-4 rounded-lg space-y-3 text-[13px]">
                                    <div className="grid grid-cols-3 gap-2">
                                        <span className="text-ink-muted font-bold text-[11px] uppercase tracking-wider">Full Name:</span>
                                        <span className="col-span-2 font-bold text-ink">{verifiedMember.fullName}</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <span className="text-ink-muted font-bold text-[11px] uppercase tracking-wider">Index No:</span>
                                        <span className="col-span-2 font-medium text-ink">{verifiedMember.indexNumber}</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <span className="text-ink-muted font-bold text-[11px] uppercase tracking-wider">Level & Prog:</span>
                                        <span className="col-span-2 font-medium text-ink">Level {verifiedMember.level} • {verifiedMember.program}</span>
                                    </div>
                                </div>

                                <div className="bg-badge-amber-bg border border-line p-4 rounded-md">
                                    <p className="text-[12px] font-medium text-badge-amber-text flex items-start gap-2 leading-relaxed">
                                        <AlertCircle size={16} className="text-badge-amber-text shrink-0 mt-0.5" />
                                        <span>
                                            You are about to assign <strong>{bills.find(b => b.id === selectedBillId)?.itemName}</strong> to this member. This will instantly generate an outstanding debt record on their account.
                                        </span>
                                    </p>
                                </div>
                            </div>

                            <div className="p-5 border-t border-line flex justify-end gap-3 bg-panel-alt">
                                <button
                                    onClick={() => setIsVerifyModalOpen(false)}
                                    className="px-5 py-2.5 rounded-md text-[12px] font-bold uppercase tracking-widest text-ink-muted hover:text-ink hover:bg-line transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleConfirmAssignment}
                                    disabled={isLoading}
                                    className="bg-navy-950 text-ink-inverse px-6 py-2.5 rounded-md text-[12px] font-bold uppercase tracking-widest hover:bg-navy-900 disabled:opacity-50 transition-all"
                                >
                                    {isLoading ? 'Authorizing...' : 'Confirm Assignment'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}