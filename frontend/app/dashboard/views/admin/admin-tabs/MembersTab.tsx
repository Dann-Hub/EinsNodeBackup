'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { EyeIcon, PencilIcon, TrashIcon } from './icons'; // Ensure this points to your new icons.tsx file
import { PROGRAMMES, departmentForProgramme } from '@/utils/programmes';

interface Member {
    id: string;
    firstName: string;
    lastName: string;
    otherNames?: string | null;
    email?: string | null;
    phone?: string | null;
    indexNumber?: string | null;
    referenceNumber?: string | null;
    department?: string | null;
    programme?: string | null;
    level: string;
    memberCategory: 'FRESHER' | 'CONTINUING' | 'ALUMNI';
    createdAt?: string;
}

interface MembersResponse {
    data: Member[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
    };
}

interface MemberPayment {
    id: string;
    amount: number;
    paymentDate: string;
    paymentType: string;
    paymentStatus: string;
}

interface MemberPaymentHistory {
    member: {
        id: string;
        firstName: string;
        lastName: string;
        indexNumber: string | null;
        referenceNumber: string | null;
        department: string | null;
        programme: string | null;
        level: string;
    };
    summary: {
        totalPayments: number;
        totalPaid: number;
        duesPaid: number;
        donations: number;
        fullPayments: number;
        partialPayments: number;
        lastPayment: string | null;
    };
    payments: MemberPayment[];
}

export default function MembersTab() {
    // --- MEMBER DIRECTORY STATES ---
    const [members, setMembers] = useState<Member[]>([]);
    const [memberMeta, setMemberMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
    const [memberSearch, setMemberSearch] = useState('');
    const [membersLoading, setMembersLoading] = useState(false);

    // Detail Profile
    const [selectedMemberPayments, setSelectedMemberPayments] = useState<MemberPaymentHistory | null>(null);
    const [selectedMemberLoading, setSelectedMemberLoading] = useState(false);

    // Modal Control & Operations State
    const [isMemberFormOpen, setIsMemberFormOpen] = useState(false);
    const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);
    const [editingIdentifier, setEditingIdentifier] = useState<string | null>(null);
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [uploadLoading, setUploadLoading] = useState(false);
    const [formLoading, setFormLoading] = useState(false);

    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [memberToDelete, setMemberToDelete] = useState<{ identifier: string; userName: string } | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    const [memberFormValues, setMemberFormValues] = useState({
        firstName: '', lastName: '', otherNames: '', email: '', phone: '',
        indexNumber: '', referenceNumber: '', department: '', programme: '', level: ''
    });

    const fetchMembers = useCallback(async (pageNumber = 1) => {

        try {
            const queryParams = new URLSearchParams({
                page: String(pageNumber),
                limit: '10',
                search: memberSearch,
            });

            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members?${queryParams}`, {
                credentials: 'include'
            });

            if (res.ok) {
                const result = await res.json() as MembersResponse;
                setMembers(result.data);
                setMemberMeta(result.meta);
            } else {
                toast.error('Failed to load members list. Login Again');
            }
        } catch {
            toast.error('Network error loading members.');
        } finally {
            // ✅ This is okay because it happens AFTER the await (asynchronously)
            setMembersLoading(false);
        }
    }, [memberSearch]);

    useEffect(() => {
        // We wrap it in a self-invoking async function to push it to the microtask queue
        const initFetch = async () => {
            await fetchMembers(1);
        };

        initFetch();
    }, [fetchMembers]);

    // --- OPERATION HANDLERS ---
    const handleViewMemberDetails = async (identifier: string) => {
        setSelectedMemberLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/${identifier}/payments`, {
                credentials: 'include'
            });
            if (res.ok) {
                const result = await res.json() as MemberPaymentHistory;
                setSelectedMemberPayments(result);
            } else {
                toast.error('Could not fetch transaction audit ledger.');
            }
        } catch {
            toast.error('Network error loading payments ledger.');
        } finally {
            setSelectedMemberLoading(false);
        }
    };

    const handleMemberFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormLoading(true);
        try {
            const url = editingIdentifier
                ? `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/${editingIdentifier}`
                : `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members`;
            const method = editingIdentifier ? 'PATCH' : 'POST';

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(memberFormValues),
                credentials: 'include'
            });

            if (res.ok) {
                toast.success(editingIdentifier ? 'Member updated successfully.' : 'New member profile established.');
                setIsMemberFormOpen(false);
                setMemberFormValues({
                    firstName: '', lastName: '', otherNames: '', email: '', phone: '',
                    indexNumber: '', referenceNumber: '', department: '', programme: '', level: '100'
                });
                setEditingIdentifier(null);
                fetchMembers(memberMeta.page);
            } else {
                const errData = await res.json() as { message?: string };
                toast.error(errData.message || 'Operation could not complete.');
            }
        } catch {
            toast.error('System failure during synchronization.');
        } finally {
            setFormLoading(false);
        }
    };

    const triggerDeleteConfirmation = (identifier: string, userName: string) => {
        setMemberToDelete({ identifier, userName });
        setIsDeleteModalOpen(true);
    };

    const handleDeleteMember = async () => {
        if (!memberToDelete) return;
        setDeleteLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/${memberToDelete.identifier}`, {
                method: 'DELETE',
                credentials: 'include'
            });
            if (res.ok) {
                toast.success('Member index removed.');
                setIsDeleteModalOpen(false);
                setMemberToDelete(null);
                fetchMembers(1);
            } else {
                toast.error('Purge sequence rejected by backend.');
            }
        } catch {
            toast.error('Network failure executing removal sequence.');
        } finally {
            setDeleteLoading(false);
        }
    };

    const handleBulkUploadSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!uploadFile) {
            toast.error('An Excel spreadsheet file is required.');
            return;
        }
        const formData = new FormData();
        formData.append('file', uploadFile);

        setUploadLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/bulk-upload`, {
                method: 'POST',
                body: formData,
                credentials: 'include'
            });

            if (res.ok) {
                const result = await res.json() as { results: { successful: number; failed: number } };
                toast.success(`Spreadsheet processing completed: ${result.results.successful} successful, ${result.results.failed} failed.`);
                setIsBulkUploadOpen(false);
                setUploadFile(null);
                fetchMembers(1);
            } else {
                const errData = await res.json() as { message?: string };
                toast.error(errData.message || 'Excel layout parsing failed.');
            }
        } catch {
            toast.error('Bulk file submission failure.');
        } finally {
            setUploadLoading(false);
        }
    };

    const handleStartEdit = (member: Member) => {
        setMemberFormValues({
            firstName: member.firstName,
            lastName: member.lastName,
            otherNames: member.otherNames || '',
            email: member.email || '',
            phone: member.phone || '',
            indexNumber: member.indexNumber || '',
            referenceNumber: member.referenceNumber || '',
            department: member.department || '',
            programme: member.programme || '',
            level: member.level || '100'
        });
        setEditingIdentifier(member.indexNumber || member.referenceNumber || null);
        setIsMemberFormOpen(true);
    };

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-500">
            {/* Header & Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2">
                <div>
                    <h1 className="text-3xl font-black text-[#091530] tracking-tight">Members Directory</h1>
                    <p className="text-slate-500 text-sm">System record configurations, individual updates, and ledger analysis.</p>
                </div>
                <div className="flex gap-2 shrink-0">
                    <button onClick={() => setIsBulkUploadOpen(true)} className="px-4 py-2.5 bg-white border border-slate-200 text-[#091530] hover:bg-slate-50 rounded-xl text-sm font-bold flex items-center gap-2 transition">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                        </svg>
                        Bulk Upload
                    </button>
                    <button onClick={() => {
                        setEditingIdentifier(null);
                        setMemberFormValues({ firstName: '', lastName: '', otherNames: '', email: '', phone: '', indexNumber: '', referenceNumber: '', department: '', programme: '', level: '100' });
                        setIsMemberFormOpen(true);
                    }} className="px-4 py-2.5 bg-[#facc15] hover:bg-[#eab308] text-[#020817] rounded-xl text-sm font-bold flex items-center gap-2 transition shadow-md shadow-[#facc15]/15">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                        </svg>
                        Add Member
                    </button>
                </div>
            </div>

            {/* Search Filters */}
            <div className="bg-white border border-slate-200/80 p-4 rounded-2xl shadow-sm flex gap-3 animate-in fade-in duration-500" style={{ animationDelay: '75ms' }}>
                <div className="relative flex-1">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                    </span>
                    <input type="text" value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && fetchMembers(1)} placeholder="Search by userName, student index, reference number, or email..." className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] focus:border-[#facc15] focus:ring-1 focus:ring-[#facc15]/10" />
                </div>
                <button onClick={() => fetchMembers(1)} className="px-5 py-2.5 bg-[#091530] hover:bg-[#132347] text-white text-sm font-bold rounded-xl transition">
                    Filter Query
                </button>
            </div>

            {/* Main Table */}
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden animate-in fade-in duration-500" style={{ animationDelay: '150ms' }}>
                {membersLoading ? (
                    <div className="text-center py-20 text-slate-500 font-semibold flex flex-col items-center gap-3">
                        <div className="w-6 h-6 border-2 border-t-[#facc15] border-transparent rounded-full animate-spin" />
                        <span>Loading directory profiles...</span>
                    </div>
                ) : members.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100">
                            <thead className="bg-slate-50">
                            <tr>
                                <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Name</th>
                                <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Identifiers</th>
                                <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Academics</th>
                                <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Category</th>
                                <th scope="col" className="px-6 py-4 text-right text-xs font-bold text-slate-500 uppercase tracking-widest">Actions</th>
                            </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                            {members.map((member) => (
                                <tr key={member.id} className="hover:bg-slate-50/50 transition">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="text-sm font-bold text-[#091530]">{member.firstName} {member.lastName}</div>
                                        <div className="text-xs text-slate-400">{member.email || 'No email registered'}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="text-xs font-bold text-[#091530]">Index: {member.indexNumber || 'N/A'}</div>
                                        <div className="text-xs text-slate-400">Ref: {member.referenceNumber || 'N/A'}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="text-xs font-semibold text-[#091530]">{member.programme || 'N/A'}</div>
                                        <div className="text-[10px] text-slate-400">Lvl {member.level} • {member.department || 'N/A'}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                            member.memberCategory === 'CONTINUING' ? 'bg-blue-50 text-blue-700 border border-blue-100' :
                                                member.memberCategory === 'FRESHER' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' :
                                                    'bg-purple-50 text-purple-700 border border-purple-100'
                                        }`}>
                                            {member.memberCategory}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-1.5">
                                        <button onClick={() => handleViewMemberDetails(member.indexNumber || member.referenceNumber || '')} disabled={selectedMemberLoading} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 hover:text-[#091530] transition disabled:opacity-40" title="Payment History">
                                            <EyeIcon />
                                        </button>
                                        <button onClick={() => handleStartEdit(member)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 hover:text-blue-600 transition" title="Edit Record">
                                            <PencilIcon />
                                        </button>
                                        <button onClick={() => triggerDeleteConfirmation(member.indexNumber || member.referenceNumber || '', `${member.firstName} ${member.lastName}`)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 hover:text-red-600 transition" title="Delete Record">
                                            <TrashIcon />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between">
                            <span className="text-xs text-slate-500 font-semibold">
                                Showing page {memberMeta.page} of {memberMeta.totalPages || 1} ({memberMeta.total} records total)
                            </span>
                            <div className="flex gap-1.5">
                                <button disabled={memberMeta.page <= 1} onClick={() => fetchMembers(memberMeta.page - 1)} className="px-3.5 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-bold transition disabled:opacity-50 disabled:hover:bg-transparent">Previous</button>
                                <button disabled={memberMeta.page >= memberMeta.totalPages} onClick={() => fetchMembers(memberMeta.page + 1)} className="px-3.5 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-bold transition disabled:opacity-50 disabled:hover:bg-transparent">Next</button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-12 text-center text-slate-400 font-semibold">No members matched the search criteria.</div>
                )}
            </div>

            {/* --- MODAL 1: ADD / UPDATE MEMBER MODAL --- */}
            {isMemberFormOpen && (
                <div className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
                            <h3 className="text-lg font-bold text-[#091530]">
                                {editingIdentifier ? 'Modify Member Profile' : 'Register New Member'}
                            </h3>
                            <button onClick={() => setIsMemberFormOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-50 transition">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>
                        <form onSubmit={handleMemberFormSubmit} className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">First Name</label>
                                    <input type="text" required value={memberFormValues.firstName} onChange={(e) => setMemberFormValues({...memberFormValues, firstName: e.target.value})} className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15] focus:ring-1 focus:ring-[#facc15]/10" />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Last Name</label>
                                    <input type="text" required value={memberFormValues.lastName} onChange={(e) => setMemberFormValues({...memberFormValues, lastName: e.target.value})} className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15] focus:ring-1 focus:ring-[#facc15]/10" />
                                </div>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Other Names</label>
                                <input type="text" value={memberFormValues.otherNames} onChange={(e) => setMemberFormValues({...memberFormValues, otherNames: e.target.value})} className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]" />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email Address</label>
                                    <input type="email" value={memberFormValues.email} onChange={(e) => setMemberFormValues({...memberFormValues, email: e.target.value})} className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]" />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Phone</label>
                                    <input type="tel" value={memberFormValues.phone} onChange={(e) => setMemberFormValues({...memberFormValues, phone: e.target.value})} className="w-full mt-1 p-2.5 bg-[#f4f6f9] border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]" />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Index Number</label>
                                    <input type="text" value={memberFormValues.indexNumber} onChange={(e) => setMemberFormValues({...memberFormValues, indexNumber: e.target.value})} className="w-full mt-1 p-2.5 bg-[#f4f6f9] border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15] disabled:opacity-50" disabled={!!editingIdentifier} />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Reference Number</label>
                                    <input type="text" value={memberFormValues.referenceNumber} onChange={(e) => setMemberFormValues({...memberFormValues, referenceNumber: e.target.value})} className="w-full mt-1 p-2.5 bg-[#f4f6f9] border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]" />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Programme</label>
                                    <select
                                        value={memberFormValues.programme}
                                        onChange={(e) => setMemberFormValues({
                                            ...memberFormValues,
                                            programme: e.target.value,
                                            department: departmentForProgramme(e.target.value) || memberFormValues.department
                                        })}
                                        className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]"
                                    >
                                        <option value="" disabled>Select Programme</option>
                                        {memberFormValues.programme && !PROGRAMMES.some(p => p.programme === memberFormValues.programme) && (
                                            <option value={memberFormValues.programme}>{memberFormValues.programme}</option>
                                        )}
                                        {PROGRAMMES.map(p => (
                                            <option key={p.programme} value={p.programme}>{p.programme}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Department</label>
                                    <input type="text" value={memberFormValues.department} disabled placeholder="Auto-filled from Programme" className="w-full mt-1 p-2.5 bg-[#f4f6f9] border border-slate-200 rounded-xl outline-none text-sm text-slate-400 cursor-not-allowed" />
                                </div>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Academic Level</label>
                                <select value={memberFormValues.level} onChange={(e) => setMemberFormValues({...memberFormValues, level: e.target.value})} className="w-full mt-1 p-2.5 bg-[#f4f6f9] border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]">
                                    <option value="100">100</option>
                                    <option value="200">200</option>
                                    <option value="300">300</option>
                                    <option value="400">400</option>
                                    <option value="500">500</option>
                                </select>
                            </div>
                            <div className="flex gap-3 pt-4 border-t border-slate-100">
                                <button type="button" onClick={() => setIsMemberFormOpen(false)} className="w-1/3 py-2.5 border border-slate-200 text-slate-600 font-bold text-sm rounded-xl hover:bg-slate-50 transition">Cancel</button>
                                <button type="submit" disabled={formLoading} className="w-2/3 py-2.5 bg-[#facc15] hover:bg-[#eab308] text-[#020817] font-bold text-sm rounded-xl transition disabled:opacity-50">
                                    {formLoading ? 'Processing...' : editingIdentifier ? 'Commit Changes' : 'Publish Member'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* --- MODAL 2: BULK EXCEL UPLOAD MODAL --- */}
            {isBulkUploadOpen && (
                <div className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
                            <h3 className="text-lg font-bold text-[#091530]">Bulk Spreadsheet Processing</h3>
                            <button onClick={() => setIsBulkUploadOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-50 transition">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>
                        <form onSubmit={handleBulkUploadSubmit} className="space-y-5">
                            <div className="border-2 border-dashed border-slate-200 hover:border-[#facc15] rounded-2xl p-8 text-center bg-slate-50 transition relative flex flex-col items-center">
                                <svg className="w-10 h-10 text-slate-400 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                                <span className="text-xs font-bold text-slate-600 block mb-1">Select spreadsheet directory file</span>
                                <span className="text-[10px] text-slate-400 block mb-4">Accepts files in format .xlsx, .xls</span>
                                <input type="file" accept=".xlsx, .xls" required onChange={(e) => setUploadFile(e.target.files ? e.target.files[0] : null)} className="absolute inset-0 opacity-0 cursor-pointer" />
                                {uploadFile && (
                                    <div className="p-2 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-800 flex items-center gap-1.5 z-10">
                                        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" /></svg>
                                        {uploadFile.name}
                                    </div>
                                )}
                            </div>
                            <div className="flex gap-3">
                                <button type="button" onClick={() => { setIsBulkUploadOpen(false); setUploadFile(null); }} className="w-1/3 py-2.5 border border-slate-200 text-slate-600 font-bold text-sm rounded-xl hover:bg-slate-50 transition">Cancel</button>
                                <button type="submit" disabled={uploadLoading} className="w-2/3 py-2.5 bg-[#facc15] hover:bg-[#eab308] text-[#020817] font-bold text-sm rounded-xl transition shadow-lg shadow-red-200 disabled:opacity-50">
                                    {uploadLoading ? 'Executing upload...' : 'Confirm spreadsheet'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* --- MODAL 3: MEMBER DETAILS DRAWER --- */}
            {selectedMemberPayments && (
                <div className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-end">
                    <div className="bg-white h-full max-w-lg w-full p-6 shadow-2xl border-l border-slate-200 flex flex-col justify-between animate-in slide-in-from-right-10 duration-300">
                        <div>
                            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
                                <h3 className="text-lg font-black text-[#091530]">Payment Audit Profile</h3>
                                <button onClick={() => setSelectedMemberPayments(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-50 transition">
                                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                                </button>
                            </div>
                            <div className="bg-slate-50 border border-slate-200/60 rounded-2xl p-4 space-y-2 mb-6 text-sm">
                                <div className="flex justify-between"><span className="text-slate-400 font-bold text-xs uppercase tracking-wider">Member Name</span><span className="font-bold text-[#091530]">{selectedMemberPayments.member.firstName} {selectedMemberPayments.member.lastName}</span></div>
                                <div className="flex justify-between"><span className="text-slate-400 font-bold text-xs uppercase tracking-wider">Student Index</span><span className="font-semibold text-[#091530]">{selectedMemberPayments.member.indexNumber || 'N/A'}</span></div>
                                <div className="flex justify-between"><span className="text-slate-400 font-bold text-xs uppercase tracking-wider">Programme</span><span className="font-semibold text-[#091530] truncate max-w-50">{selectedMemberPayments.member.programme || 'N/A'}</span></div>
                            </div>
                            <div className="grid grid-cols-2 gap-4 mb-6">
                                <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-xl text-center">
                                    <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Total Dues Paid</span>
                                    <p className="text-xl font-black text-emerald-700 mt-1">GH₵ {selectedMemberPayments.summary.duesPaid}</p>
                                </div>
                                <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl text-center">
                                    <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Donations</span>
                                    <p className="text-xl font-black text-blue-700 mt-1">GH₵ {selectedMemberPayments.summary.donations}</p>
                                </div>
                            </div>
                            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Audit Transaction List</h4>
                            <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-1">
                                {selectedMemberPayments.payments.length > 0 ? (
                                    selectedMemberPayments.payments.map((p: MemberPayment) => (
                                        <div key={p.id} className="flex items-center justify-between p-3 border border-slate-100 rounded-xl hover:bg-slate-50/50 transition">
                                            <div>
                                                <span className="text-xs font-bold text-[#091530] block">{p.paymentType}</span>
                                                <span className="text-[10px] text-slate-400 block">{new Date(p.paymentDate).toLocaleDateString()}</span>
                                            </div>
                                            <div className="text-right">
                                                <span className="text-xs font-black text-[#091530] block">GH₵ {p.amount}</span>
                                                <span className="text-[9px] uppercase font-bold text-slate-500">{p.paymentStatus}</span>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="py-10 text-center text-xs text-slate-400 font-semibold">No payments detected on profile.</div>
                                )}
                            </div>
                        </div>
                        <button onClick={() => setSelectedMemberPayments(null)} className="w-full py-3 bg-[#091530] hover:bg-[#132347] text-white rounded-xl text-xs font-bold transition mt-6">Close record</button>
                    </div>
                </div>
            )}

            {/* --- MODAL 4: DELETE CONFIRMATION --- */}
            {isDeleteModalOpen && (
                <div className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
                        <div className="flex flex-col items-center text-center p-2">
                            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 border border-red-100 mb-4 text-red-600">
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                            </div>
                            <h3 className="text-lg font-black text-[#091530] mb-2">Confirm Delete Record</h3>
                            <p className="text-slate-500 text-sm max-w-xs leading-relaxed mb-6">
                                Are you sure you want to delete member <span className="font-bold text-[#091530]">({memberToDelete?.userName})</span>? This process cannot be undone and all transaction history links will be purged.
                            </p>
                            <div className="flex gap-3 w-full">
                                <button type="button" disabled={deleteLoading} onClick={() => { setIsDeleteModalOpen(false); setMemberToDelete(null); }} className="w-1/3 py-2.5 border border-slate-200 text-slate-600 font-bold text-sm rounded-xl hover:bg-slate-50 transition disabled:opacity-50">Cancel</button>
                                <button type="button" disabled={deleteLoading} onClick={handleDeleteMember} className="w-2/3 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-xl transition shadow-lg shadow-red-200 disabled:opacity-50">
                                    {deleteLoading ? 'Purging Record...' : 'Delete Permanently'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}