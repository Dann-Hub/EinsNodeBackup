'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { EyeIcon, PencilIcon, TrashIcon } from '../icons';
import { useProgrammes } from '@/utils/programmes';
import * as XLSX from 'xlsx';

// --- INTERFACES ---
interface Member {
    id: string;
    firstName: string;
    lastName: string;
    otherNames?: string | null;
    gender: string;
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
    member: Member;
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

export default function MembersListPage() {
    // The programme picklist is association-configured (Settings → Programmes),
    // so the department filter is derived from whatever this association set up.
    const { programmes: PROGRAMMES, departments: DEPARTMENTS, departmentForProgramme, isConfigured: hasProgrammes } = useProgrammes();
    // --- CONSTANTS ---
    const INITIAL_FORM_STATE = {
        firstName: '', lastName: '', otherNames: '', gender: '', email: '', phone: '',
        indexNumber: '', referenceNumber: '', department: '', programme: '', level: ''
    };

    // --- MEMBER DIRECTORY STATES ---
    const [members, setMembers] = useState<Member[]>([]);
    const [memberMeta, setMemberMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
    const [memberSearch, setMemberSearch] = useState('');
    const [membersLoading, setMembersLoading] = useState(false);

    // Filter States
    const [filterDepartment, setFilterDepartment] = useState<string>('');
    const [filterProgramme, setFilterProgramme] = useState<string>('');
    const [filterLevel, setFilterLevel] = useState<string>('');
    const [filterGender, setFilterGender] = useState<string>('');

    // Detail Profile & Async Payment States
    const [selectedMember, setSelectedMember] = useState<Member | null>(null);
    const [selectedMemberPayments, setSelectedMemberPayments] = useState<MemberPayment[]>([]);
    const [paymentsLoading, setPaymentsLoading] = useState(false);

    // Modal Control & Operations States
    const [isMemberFormOpen, setIsMemberFormOpen] = useState(false);
    const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);
    const [editingIdentifier, setEditingIdentifier] = useState<string | null>(null);
    const [uploadFile, setUploadFile] = useState<File | null>(null);

    // Loading States
    const [uploadLoading, setUploadLoading] = useState(false);
    const [formLoading, setFormLoading] = useState(false);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [exportLoading, setExportLoading] = useState(false);

    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [memberToDelete, setMemberToDelete] = useState<{ identifier: string; userName: string } | null>(null);

    const [memberFormValues, setMemberFormValues] = useState(INITIAL_FORM_STATE);

    // --- FETCH MEMBERS LIST ---
    const fetchMembers = useCallback(async (pageNumber = 1) => {
        setMembersLoading(true);
        try {
            const queryParams = new URLSearchParams({
                page: String(pageNumber),
                limit: '100',
                ...(memberSearch && { search: memberSearch }),
                ...(filterDepartment && { department: filterDepartment }),
                ...(filterProgramme && { programme: filterProgramme }),
                ...(filterLevel && { level: filterLevel }),
                ...(filterGender && { gender: filterGender }),
            });

            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members?${queryParams.toString()}`, {
                credentials: 'include'
            });

            if (res.ok) {
                const result = await res.json() as MembersResponse;
                setMembers(result.data);
                setMemberMeta(result.meta);
            } else {
                toast.error('Failed to load members list. Please sign in again.');
            }
        } catch {
            toast.error('Network error loading members.');
        } finally {
            setMembersLoading(false);
        }
    }, [memberSearch, filterDepartment, filterProgramme, filterLevel, filterGender]);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchMembers(1);
        }, 0);

        return () => clearTimeout(timer); // cleanup
    }, [fetchMembers]);

    // --- OPERATION HANDLERS ---

    // 1. Fetch Transactions Separately from Member Object
    const handleViewMemberDetails = async (member: Member) => {
        setSelectedMember(member);
        setSelectedMemberPayments([]);
        setPaymentsLoading(true);

        const identifier = member.indexNumber || member.referenceNumber || member.id;

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/${identifier}/payments`, {
                credentials: 'include'
            });
            if (res.ok) {
                const result = await res.json() as MemberPaymentHistory;
                setSelectedMemberPayments(result.payments || []);
            } else {
                toast.error('Could not fetch transaction audit ledger.');
            }
        } catch {
            toast.error('Network error loading payments ledger.');
        } finally {
            setPaymentsLoading(false);
        }
    };

    const handleCloseMemberDrawer = () => {
        setSelectedMember(null);
        setSelectedMemberPayments([]);
    };

    // 2. Member Form (Create / Update)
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
                setMemberFormValues(INITIAL_FORM_STATE); // Used constant to DRY code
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

    // 3. Delete Member Handlers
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
                toast.error('Cannot delete this member because they have associated payment records. Financial history must be preserved.');
            }
        } catch {
            toast.error('Network failure executing removal sequence.');
        } finally {
            setDeleteLoading(false);
        }
    };

    // 4. Bulk Spreadsheet Upload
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

    // 5. Open Edit Form
    const handleStartEdit = (member: Member) => {
        // Fallback to empty string for null values to prevent React uncontrolled input warnings
        setMemberFormValues({
            firstName: member.firstName || '',
            lastName: member.lastName || '',
            otherNames: member.otherNames || '',
            gender: member.gender || '',
            email: member.email || '',
            phone: member.phone || '',
            indexNumber: member.indexNumber || '',
            referenceNumber: member.referenceNumber || '',
            department: member.department || '',
            programme: member.programme || '',
            level: member.level || ''
        });
        setEditingIdentifier(member.indexNumber || member.referenceNumber || member.id);
        setIsMemberFormOpen(true);
    };

    // 6. Reset Filters
    const handleResetFilters = () => {
        setMemberSearch('');
        setFilterDepartment('');
        setFilterProgramme('');
        setFilterLevel('');
        setFilterGender('');
        // We don't call fetchMembers(1) here because changing the states above
        // will automatically trigger the useEffect that depends on fetchMembers!
    };

    // 7. Fixed Excel Export Handler
    const handleDownloadFilteredList = async () => {
        setExportLoading(true);
        try {
            // Added a massive limit so exports don't truncate at page 1 limits
            const queryParams = new URLSearchParams({
                page: '1',
                limit: '10000',
                ...(memberSearch && { search: memberSearch }),
                ...(filterDepartment && { department: filterDepartment }),
                ...(filterProgramme && { programme: filterProgramme }),
                ...(filterLevel && { level: filterLevel }),
                ...(filterGender && { gender: filterGender }),
            });

            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members?${queryParams.toString()}`, {
                credentials: 'include'
            });

            if (!res.ok) {
                toast.error('Failed to retrieve full records for export.');
                return;
            }

            const result = await res.json() as MembersResponse;
            const exportData = result.data;

            if (!exportData || exportData.length === 0) {
                toast.error('No filtered records available to export.');
                return;
            }

            const formattedData = exportData.map((m) => ({
                'First Name': m.firstName || '',
                'Other Names': m.otherNames || '',
                'Last Name': m.lastName || '',
                'Gender': m.gender || '',
                'Email': m.email || '',
                'Phone': m.phone || '',
                'Index Number': m.indexNumber || '',
                'Ref Number': m.referenceNumber || '',
                'Department': m.department || '',
                'Programme': m.programme || '',
                'Level': m.level || '',
                'Category': m.memberCategory || ''
            }));

            const worksheet = XLSX.utils.json_to_sheet(formattedData);

            const colWidths = Object.keys(formattedData[0] || {}).map((key) => ({
                wch: Math.max(key.length, ...formattedData.map(row => String(row[key as keyof typeof row] || '').length)) + 3
            }));
            worksheet['!cols'] = colWidths;

            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Members Directory');

            const fileName = `members_directory_${new Date().toISOString().slice(0, 10)}.xlsx`;
            XLSX.writeFile(workbook, fileName);

            toast.success(`Exported ${exportData.length} records to Excel successfully.`);
        } catch (error) {
            console.error('Export error:', error);
            toast.error('Network error during file download.');
        } finally {
            setExportLoading(false);
        }
    };

    return (
        <div className="space-y-6 pb-12">
            {/* Page Header & Top Actions */}
            <div
                className="flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
                <div>
                    <h1 className="font-display text-2xl font-bold text-ink">Member Directory</h1>
                    <p className="text-sm text-ink-muted mt-1">Manage profiles, academic details, and financial
                        ledgers.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button onClick={handleDownloadFilteredList} disabled={exportLoading}
                            className="px-4 py-2 bg-panel border border-line hover:bg-panel-alt text-ink-muted text-sm font-bold rounded-md transition flex items-center gap-2 disabled:opacity-50">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
                        </svg>
                        {exportLoading ? 'Exporting...' : 'Export List'}
                    </button>
                    <button onClick={() => setIsBulkUploadOpen(true)}
                            className="px-4 py-2 bg-panel border border-line hover:bg-panel-alt text-ink-muted text-sm font-bold rounded-md transition flex items-center gap-2">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
                        </svg>
                        Bulk Upload
                    </button>
                    <button onClick={() => {
                        setEditingIdentifier(null);
                        setMemberFormValues({
                            firstName: '', lastName: '', otherNames: '', gender: '', email: '', phone: '',
                            indexNumber: '', referenceNumber: '', department: '', programme: '', level: ''
                        });
                        setIsMemberFormOpen(true);
                    }}
                            className="px-4 py-2 bg-amber-accent hover:opacity-90 text-navy-950 text-sm font-bold rounded-md transition flex items-center gap-2">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"/>
                        </svg>
                        Add Member
                    </button>
                </div>
            </div>

            {/* Filters & Search */}
            <div
                className="bg-card border border-line p-4 rounded-md flex flex-col gap-4 animate-in fade-in duration-500"
                style={{animationDelay: '75ms'}}>
                <div className="flex flex-col md:flex-row gap-3">
                    <div className="relative flex-1">
                        <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-faint">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                            </svg>
                        </span>
                            <input type="text" value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)}
                                   onKeyDown={(e) => e.key === 'Enter' && fetchMembers(1)}
                                   placeholder="Search by name, student index, reference number, or email..."
                                   className="w-full pl-10 pr-4 py-2.5 bg-panel border border-line rounded-md outline-none text-sm text-ink focus:border-navy-900"/>
                    </div>

                    <div className="flex gap-2">
                        <button onClick={() => fetchMembers(1)}
                                className="px-5 py-2.5 bg-navy-950 hover:bg-navy-900 text-ink-inverse text-sm font-bold rounded-md transition whitespace-nowrap">
                            Filter Query
                        </button>

                        {/* --- RESET BUTTON --- */}
                        {(memberSearch || filterDepartment || filterProgramme || filterLevel || filterGender) && (
                            <button
                                onClick={handleResetFilters}
                                className="px-4 py-2.5 bg-panel border border-line hover:bg-panel-alt text-ink-muted text-sm font-bold rounded-md transition whitespace-nowrap flex items-center gap-1.5"
                                title="Reset all search filters"
                            >
                                <svg className="w-4 h-4 text-ink-faint" fill="none" viewBox="0 0 24 24"
                                     stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                          d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                                </svg>
                                Reset
                            </button>
                        )}
                    </div>
                </div>

                {/* Categorical Dropdown Filters */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-3 border-t border-line-soft">
                    <div>
                        <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider mb-1 block">Department</label>
                        <select
                            value={filterDepartment}
                            onChange={(e) => {
                                setFilterDepartment(e.target.value);
                                setFilterProgramme('');
                                setFilterLevel('');
                            }}
                            className="w-full p-2 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900 text-ink"
                        >
                            <option value="">All Departments</option>
                            {DEPARTMENTS.map((dept) => (
                                <option key={dept} value={dept}>{dept}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider mb-1 block">Programme</label>
                        <select
                            value={filterProgramme}
                            onChange={(e) => {
                                setFilterProgramme(e.target.value);
                                setFilterLevel('');
                            }}
                            disabled={!filterDepartment}
                            className="w-full p-2 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900 text-ink disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <option value="">All Programmes</option>
                            {PROGRAMMES.filter((p) => p.department === filterDepartment).map((p) => (
                                <option key={p.programme} value={p.programme}>{p.programme}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider mb-1 block">Level</label>
                        <select
                            value={filterLevel}
                            onChange={(e) => setFilterLevel(e.target.value)}
                            // disabled={!filterProgramme}
                            className="w-full p-2 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900 text-ink disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <option value="">All Levels</option>
                            <option value="100">100</option>
                            <option value="200">200</option>
                            <option value="300">300</option>
                            <option value="400">400</option>
                            <option value="500">500</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider mb-1 block">Gender</label>
                        <select
                            value={filterGender}
                            onChange={(e) => setFilterGender(e.target.value)}
                            className="w-full p-2 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900 text-ink"
                        >
                            <option value="">All Genders</option>
                            <option value="MALE">Male</option>
                            <option value="FEMALE">Female</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Main Table */}
            <div className="bg-card border border-line rounded-md overflow-hidden animate-in fade-in duration-500"
                 style={{animationDelay: '150ms'}}>
                {membersLoading ? (
                    <div className="text-center py-20 text-ink-muted font-semibold flex flex-col items-center gap-3">
                        <div
                            className="w-6 h-6 border-2 border-t-amber-accent border-transparent rounded-full animate-spin"/>
                        <span>Loading List profiles...</span>
                    </div>
                ) : members.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="min-w-full">
                            <thead className="bg-panel-alt">
                                <tr>
                                    <th scope="col"
                                        className="px-6 py-3.5 text-left text-[11px] font-bold text-ink-faint uppercase tracking-wider">Name
                                    </th>
                                    <th scope="col"
                                        className="px-6 py-3.5 text-left text-[11px] font-bold text-ink-faint uppercase tracking-wider">Identifiers
                                    </th>
                                    <th scope="col"
                                        className="px-6 py-3.5 text-left text-[11px] font-bold text-ink-faint uppercase tracking-wider">Academics
                                    </th>
                                    <th scope="col"
                                        className="px-6 py-3.5 text-left text-[11px] font-bold text-ink-faint uppercase tracking-wider">Gender
                                    </th>
                                    <th scope="col"
                                        className="px-6 py-3.5 text-left text-[11px] font-bold text-ink-faint uppercase tracking-wider">Category
                                    </th>
                                    <th scope="col"
                                        className="px-6 py-3.5 text-right text-[11px] font-bold text-ink-faint uppercase tracking-wider">Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                            {members.map((member) => (
                                <tr key={member.id}
                                    className="border-t border-line-soft hover:bg-panel-alt/60 transition">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div
                                            className="text-sm font-semibold text-ink">{member.firstName} {member.otherNames} {member.lastName}</div>
                                        <div
                                            className="text-xs text-ink-faint mt-0.5">{member.email || 'No email registered'}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="text-[13px] text-ink">Index: {member.indexNumber || 'N/A'}</div>
                                        <div
                                            className="text-xs text-ink-faint mt-0.5">Ref: {member.referenceNumber || 'N/A'}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div
                                            className="text-[13px] font-semibold text-ink">{member.programme || 'N/A'}
                                        </div>
                                        <div
                                            className="text-xs text-ink-faint mt-0.5">Lvl {member.level} &middot; {member.department || 'N/A'}</div>
                                    </td>
                                    <td>
                                        <div className="px-6 py-3.5 text-[13px] font-semibold text-ink">{member.gender || 'N/A'}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                            <span
                                                className={`inline-flex items-center px-2.5 py-1 rounded text-[11px] font-bold uppercase ${member.memberCategory === 'CONTINUING' ? 'bg-badge-blue-bg text-badge-blue-text' :
                                                    member.memberCategory === 'FRESHER' ? 'bg-badge-green-bg text-badge-green-text' :
                                                        'bg-badge-amber-bg text-badge-amber-text'
                                                }`}>
                                                {member.memberCategory}
                                            </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-1.5">
                                        <button
                                            onClick={() => handleViewMemberDetails(member)}
                                            className="p-1.5 hover:bg-panel-alt rounded-md text-ink-faint hover:text-ink transition disabled:opacity-40"
                                            title="View Profile">
                                            <EyeIcon/>
                                        </button>
                                        <button onClick={() => handleStartEdit(member)}
                                                className="p-1.5 hover:bg-panel-alt rounded-md text-ink-faint hover:text-badge-blue-text transition"
                                                title="Edit Record">
                                            <PencilIcon/>
                                        </button>
                                        <button
                                            onClick={() => triggerDeleteConfirmation(member.indexNumber || member.referenceNumber || member.id, `${member.firstName} ${member.lastName}`)}
                                            className="p-1.5 hover:bg-panel-alt rounded-md text-ink-faint hover:text-danger transition"
                                            title="Delete Record">
                                            <TrashIcon/>
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                        <div className="px-6 py-4 border-t border-line-soft flex items-center justify-between">
                            <span className="text-xs text-ink-muted font-semibold">
                                Showing page {memberMeta.page} of {memberMeta.totalPages || 1} ({memberMeta.total} records total)
                            </span>
                            <div className="flex gap-1.5">
                                <button disabled={memberMeta.page <= 1}
                                        onClick={() => fetchMembers(memberMeta.page - 1)}
                                        className="px-3.5 py-1.5 border border-line text-ink-muted hover:bg-panel-alt rounded-md text-xs font-bold transition disabled:opacity-50 disabled:hover:bg-transparent">Previous
                                </button>
                                <button disabled={memberMeta.page >= memberMeta.totalPages}
                                        onClick={() => fetchMembers(memberMeta.page + 1)}
                                        className="px-3.5 py-1.5 border border-line text-ink-muted hover:bg-panel-alt rounded-md text-xs font-bold transition disabled:opacity-50 disabled:hover:bg-transparent">Next
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-12 text-center text-ink-muted font-semibold">No members matched the search
                        criteria.</div>
                )}
            </div>

            {/* --- MODAL 1: ADD / UPDATE MEMBER MODAL --- */}
            {isMemberFormOpen && (
                <div
                    className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div
                        className="bg-card rounded-lg border border-line shadow-2xl max-w-lg w-full p-6 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-4 border-b border-line-soft mb-5">
                            <h3 className="font-display text-lg font-bold text-ink">
                                {editingIdentifier ? 'Modify Member Profile' : 'Register New Member'}
                            </h3>
                            <button onClick={() => setIsMemberFormOpen(false)}
                                    className="p-1 rounded-md text-ink-faint hover:bg-panel-alt transition">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                          d="M6 18L18 6M6 6l12 12"/>
                                </svg>
                            </button>
                        </div>
                        <form onSubmit={handleMemberFormSubmit} className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">First Name</label>
                                    <input type="text" required value={memberFormValues.firstName}
                                           onChange={(e) => setMemberFormValues({
                                               ...memberFormValues,
                                               firstName: e.target.value
                                           })}
                                           className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900"/>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">Last Name</label>
                                    <input type="text" required value={memberFormValues.lastName}
                                           onChange={(e) => setMemberFormValues({
                                               ...memberFormValues,
                                               lastName: e.target.value
                                           })}
                                           className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900"/>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">Other Name(s)</label>
                                    <input type="text" value={memberFormValues.otherNames}
                                           onChange={(e) => setMemberFormValues({
                                               ...memberFormValues,
                                               otherNames: e.target.value
                                           })}
                                           className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900"/>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">Gender</label>
                                    <select
                                        required
                                        value={memberFormValues.gender || ''}
                                        onChange={(e) => setMemberFormValues({
                                            ...memberFormValues,
                                            gender: e.target.value
                                        })}
                                        className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900"
                                    >
                                        <option value="" disabled>Select Gender</option>
                                        <option value="MALE">Male</option>
                                        <option value="FEMALE">Female</option>
                                    </select>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">Email
                                        Address</label>
                                    <input type="email" value={memberFormValues.email}
                                           onChange={(e) => setMemberFormValues({
                                               ...memberFormValues,
                                               email: e.target.value
                                           })}
                                           className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900"/>
                                </div>
                                <div>
                                    <label
                                        className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">Phone</label>
                                    <input type="tel" value={memberFormValues.phone}
                                           onChange={(e) => setMemberFormValues({
                                               ...memberFormValues,
                                               phone: e.target.value
                                           })}
                                           className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900"/>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">Index Number</label>
                                    <input type="text" value={memberFormValues.indexNumber}
                                           onChange={(e) => setMemberFormValues({
                                               ...memberFormValues,
                                               indexNumber: e.target.value
                                           })}
                                           className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900 disabled:opacity-50"/>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">Reference
                                        Number</label>
                                    <input type="text" value={memberFormValues.referenceNumber}
                                           onChange={(e) => setMemberFormValues({
                                               ...memberFormValues,
                                               referenceNumber: e.target.value
                                           })}
                                           className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900"/>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label
                                        className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">Programme</label>
                                    {/* No configured picklist means free text — an empty
                                        dropdown would make the field unfillable. */}
                                    {hasProgrammes ? (
                                        <select
                                            value={memberFormValues.programme}
                                            onChange={(e) => setMemberFormValues({
                                                ...memberFormValues,
                                                programme: e.target.value,
                                                department: departmentForProgramme(e.target.value) || memberFormValues.department
                                            })}
                                            className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900"
                                        >
                                            <option value="" disabled>Select Programme</option>
                                            {memberFormValues.programme && !PROGRAMMES.some(p => p.programme === memberFormValues.programme) && (
                                                <option value={memberFormValues.programme}>{memberFormValues.programme}</option>
                                            )}
                                            {PROGRAMMES.map(p => (
                                                <option key={p.programme} value={p.programme}>{p.programme}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        <input type="text" value={memberFormValues.programme}
                                               onChange={(e) => setMemberFormValues({ ...memberFormValues, programme: e.target.value })}
                                               placeholder="Programme"
                                               className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900"/>
                                    )}
                                </div>
                                <div>
                                    <label
                                        className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">Department</label>
                                    <input type="text" value={memberFormValues.department}
                                           onChange={(e) => setMemberFormValues({ ...memberFormValues, department: e.target.value })}
                                           disabled={hasProgrammes}
                                           placeholder={hasProgrammes ? 'Auto-filled from Programme' : 'Department'}
                                           className={hasProgrammes
                                               ? 'w-full mt-1 p-2.5 bg-panel-alt border border-line rounded-md outline-none text-sm text-ink-faint cursor-not-allowed'
                                               : 'w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900'}/>
                                </div>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">Academic
                                    Level</label>
                                <select value={memberFormValues.level} onChange={(e) => setMemberFormValues({
                                    ...memberFormValues,
                                    level: e.target.value
                                })}
                                        className="w-full mt-1 p-2.5 bg-panel border border-line rounded-md outline-none text-sm focus:border-navy-900">
                                    <option value="" disabled>Select Level</option>
                                    <option value="100">100</option>
                                    <option value="200">200</option>
                                    <option value="300">300</option>
                                    <option value="400">400</option>
                                    <option value="500">500</option>
                                </select>
                            </div>
                            <div className="flex gap-3 pt-4 border-t border-line-soft">
                                <button type="button" onClick={() => setIsMemberFormOpen(false)}
                                        className="w-1/3 py-2.5 border border-line text-ink-muted font-bold text-sm rounded-md hover:bg-panel-alt transition">Cancel
                                </button>
                                <button type="submit" disabled={formLoading}
                                        className="w-2/3 py-2.5 bg-amber-accent hover:opacity-90 text-navy-950 font-bold text-sm rounded-md transition disabled:opacity-50">
                                    {formLoading ? 'Processing...' : editingIdentifier ? 'Commit Changes' : 'Publish Member'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* --- MODAL 2: BULK EXCEL UPLOAD MODAL --- */}
            {isBulkUploadOpen && (
                <div
                    className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div
                        className="bg-card rounded-lg border border-line shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between pb-4 border-b border-line-soft mb-5">
                            <h3 className="font-display text-lg font-bold text-ink">Bulk Spreadsheet Processing</h3>
                            <button onClick={() => setIsBulkUploadOpen(false)}
                                    className="p-1 rounded-md text-ink-faint hover:bg-panel-alt transition">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                          d="M6 18L18 6M6 6l12 12"/>
                                </svg>
                            </button>
                        </div>
                        <form onSubmit={handleBulkUploadSubmit} className="space-y-5">
                            <div
                                className="border-2 border-dashed border-line hover:border-amber-accent rounded-md p-8 text-center bg-panel transition relative flex flex-col items-center">
                                <svg className="w-10 h-10 text-ink-faint mb-3" fill="none" viewBox="0 0 24 24"
                                     stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"
                                          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                                </svg>
                                <span className="text-xs font-bold text-ink-muted block mb-1">Select spreadsheet directory file</span>
                                <span className="text-[10px] text-ink-faint block mb-4">Accepts files in format .xlsx, .xls</span>
                                <input type="file" accept=".xlsx, .xls" required
                                       onChange={(e) => setUploadFile(e.target.files ? e.target.files[0] : null)}
                                       className="absolute inset-0 opacity-0 cursor-pointer"/>
                                {uploadFile && (
                                    <div
                                        className="p-2 bg-badge-amber-bg rounded-md text-xs font-semibold text-badge-amber-text flex items-center gap-1.5 z-10">
                                        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24"
                                             stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                                  d="M5 13l4 4L19 7"/>
                                        </svg>
                                        {uploadFile.name}
                                    </div>
                                )}
                            </div>
                            <div className="flex gap-3">
                                <button type="button" onClick={() => {
                                    setIsBulkUploadOpen(false);
                                    setUploadFile(null);
                                }}
                                        className="w-1/3 py-2.5 border border-line text-ink-muted font-bold text-sm rounded-md hover:bg-panel-alt transition">Cancel
                                </button>
                                <button type="submit" disabled={uploadLoading}
                                        className="w-2/3 py-2.5 bg-amber-accent hover:opacity-90 text-navy-950 font-bold text-sm rounded-md transition disabled:opacity-50">
                                    {uploadLoading ? 'Executing upload...' : 'Confirm spreadsheet'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* --- MODAL 3: MEMBER DETAILS DRAWER --- */}
            {selectedMember && (
                <div className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-end">
                    <div
                        className="bg-card h-full max-w-lg w-full p-6 shadow-2xl border-l border-line flex flex-col animate-in slide-in-from-right-10 duration-300 overflow-y-auto">
                        <div className="space-y-6">
                            {/* Drawer Header */}
                            <div className="flex items-center justify-between pb-4 border-b border-line-soft">
                                <div>
                                    <h3 className="font-display text-lg font-bold text-ink">Member Profile</h3>
                                    <p className="text-xs text-ink-muted">Manage and view member information</p>
                                </div>
                                <div className="">
                                    <button
                                        onClick={handleCloseMemberDrawer}
                                        className="p-0.5 rounded-md text-ink-faint text-white hover:bg-red-400 transition bg-red-500"
                                    >
                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                                  d="M6 18L18 6M6 6l12 12"/>
                                        </svg>
                                    </button>
                                </div>
                            </div>

                            {/* Complete Member Details */}
                            <div>

                                <div className="bg-panel border border-line rounded-md p-4 space-y-3 text-xs mb-7">
                                    <div className="flex justify-between items-center">
                                        <span className="text-ink-faint font-semibold">Index Number:</span>
                                        <span className="font-bold text-ink text-right">{selectedMember.indexNumber || 'N/A'}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-ink-faint font-semibold">Reference Number:</span>
                                        <span className="font-bold text-ink text-right">{selectedMember.referenceNumber || 'N/A'}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-ink-faint font-semibold">Level:</span>
                                        <span className="font-bold text-ink text-right">{selectedMember.level}</span>
                                    </div>
                                </div>

                                <h4 className="font-display text-sm font-bold text-ink mb-2">Personal Details</h4>
                                <div className="bg-panel border border-line rounded-md p-4 space-y-3 text-xs mb-7">
                                    <div className="flex justify-between items-center">
                                        <span className="text-ink-faint font-semibold">Full Name:</span>
                                        <span
                                            className="font-bold text-ink text-right">{selectedMember.firstName} {selectedMember.otherNames} {selectedMember.lastName}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-ink-faint font-semibold">Gender:</span>
                                        <span className="font-bold text-ink text-right">{selectedMember.gender || 'N/A'}</span>
                                    </div>
                                </div>

                                <h4 className="font-display text-sm font-bold text-ink mb-2">Contact Details</h4>
                                <div className="bg-panel border border-line rounded-md p-4 space-y-3 text-xs mb-7">
                                    <div className="flex justify-between items-center">
                                        <span className="text-ink-faint font-semibold">Email:</span>
                                        <span className="font-bold text-ink text-right">{selectedMember.email || 'N/A'}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-ink-faint font-semibold">Phone:</span>
                                        <span className="font-bold text-ink text-right">{selectedMember.phone || 'N/A'}</span>
                                    </div>

                                </div>

                                <h4 className="font-display text-sm font-bold text-ink mb-2">Academic Infomation</h4>
                                <div className="bg-panel border border-line rounded-md p-4 space-y-3 text-xs mb-7">
                                    <div className="flex justify-between items-center">
                                        <span className="text-ink-faint font-semibold">Programme:</span>
                                        <span className="font-bold text-ink text-right">{selectedMember.programme || 'N/A'}</span>
                                    </div>

                                    <div className="flex justify-between items-center">
                                        <span className="text-ink-faint font-semibold">Status:</span>
                                        <span className="font-bold text-ink text-right">{selectedMember.memberCategory}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Transaction Ledger */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <h4 className="font-display text-sm font-bold text-ink">Recent Payments</h4>
                                    <span
                                        className="text-[10px] font-bold text-ink-muted text-white bg-blue-400 border border-line px-2 py-0.5 rounded">
                                        {selectedMemberPayments.length} Records
                                    </span>
                                </div>

                                {paymentsLoading ? (
                                    <div
                                        className="bg-panel border border-line rounded-md p-8 text-center text-ink-muted text-xs flex flex-col items-center gap-2">
                                        <div className="w-5 h-5 border-2 border-t-amber-accent border-transparent rounded-full animate-spin"/>
                                        Fetching financial records...
                                    </div>
                                ) : selectedMemberPayments.length > 0 ? (
                                    <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
                                        {selectedMemberPayments.map((payment) => (
                                            <div key={payment.id}
                                                 className="p-3 bg-panel border border-line rounded-md flex justify-between items-center">
                                                <div>
                                                    <div
                                                        className="text-sm font-bold text-ink">{payment.paymentType}</div>
                                                    <div
                                                        className="text-[10px] text-ink-faint mt-0.5">{new Date(payment.paymentDate).toLocaleDateString()}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div
                                                        className="text-sm font-bold text-ink">GHS {Number(payment.amount).toFixed(2)}
                                                    </div>
                                                    <div
                                                        className={`text-[10px] font-bold mt-0.5 uppercase ${payment.paymentStatus === 'SUCCESS' ? 'text-badge-green-text' : 'text-badge-amber-text'}`}>
                                                        {payment.paymentStatus}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div
                                        className="bg-panel border border-line rounded-md p-8 text-center text-ink-muted text-xs">
                                        No financial transactions recorded for this member.
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="sticky bottom-0 z-10 mt-auto pt-4 pb-0 bg-card border-t border-line-soft">
                            <button
                                onClick={handleCloseMemberDrawer}
                                className="w-full flex items-center justify-center h-10 px-6 rounded-md bg-blue-950 text-white font-bold hover:bg-red-600 transition-colors shadow-md"
                            >
                                CLOSE
                            </button>
                        </div>
                    </div>


                </div>
            )}

            {/* --- MODAL 4: DELETE CONFIRMATION --- */}
            {isDeleteModalOpen && memberToDelete && (
                <div
                    className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div
                        className="bg-card rounded-lg border border-line shadow-2xl max-w-sm w-full p-6 animate-in zoom-in-95 duration-200 text-center">
                        <div
                            className="w-12 h-12 rounded-full bg-danger/10 text-danger flex items-center justify-center mx-auto mb-4">
                            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
                            </svg>
                        </div>
                        <h3 className="font-display text-lg font-bold text-ink mb-2">Confirm Record Purge</h3>
                        <p className="text-sm text-ink-muted mb-6">
                            Are you sure you want to permanently delete the record for <strong
                            className="text-ink">{memberToDelete.userName}</strong>? This action cannot be reversed.
                        </p>
                        <div className="flex gap-3">
                            <button onClick={() => setIsDeleteModalOpen(false)}
                                    className="w-1/2 py-2.5 border border-line text-ink-muted font-bold text-sm rounded-md hover:bg-panel-alt transition">
                                Cancel
                            </button>
                            <button onClick={handleDeleteMember} disabled={deleteLoading}
                                    className="w-1/2 py-2.5 bg-danger hover:opacity-90 text-white font-bold text-sm rounded-md transition disabled:opacity-50">
                                {deleteLoading ? 'Purging...' : 'Delete Record'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}