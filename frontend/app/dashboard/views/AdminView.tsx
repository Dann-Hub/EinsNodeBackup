'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useDashboardSocket } from '../../hooks/useDashboardSocket';
import { toast } from 'sonner';

interface Transaction {
    id: string;
    amount: number;
    paymentDate: string;
    paymentType: string;
    member: { firstName: string; lastName: string; department: string; level: string; };
}

interface DashboardData {
    members: { total: number; active: number; alumni: number; inactive: number; };
    payments: { totalRevenue: number; thisMonth: number; duesRevenue: number; donationRevenue: number; };
    academics: { byLevel: Record<string, number>; byDepartment: Record<string, number>; byProgramme: Record<string, number>; };
    dues: { fullPaidMembers: number; partialPaidMembers: number; unpaidMembers: number; };
    activity: { newMembersThisMonth: number; newPaymentsThisMonth: number; };
    recentTransactions: Transaction[];
}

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
    memberCategory: 'NEW' | 'CONTINUING';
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

export default function AdminView() {
    const { user } = useAuth();

    // Core Layout & Synchronization States
    const [data, setData] = useState<DashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [activeTab, setActiveTab] = useState('Dashboard');
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

    // Deletion Overlay State
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [memberToDelete, setMemberToDelete] = useState<{ identifier: string; name: string } | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    // --- MEMBER DIRECTORY STATES (Strictly Typed) ---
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

    const [memberFormValues, setMemberFormValues] = useState({
        firstName: '', lastName: '', otherNames: '', email: '', phone: '',
        indexNumber: '', referenceNumber: '', department: '', programme: '', level: '100'
    });

    // --- REST FETCHERS ---

    // Fetch Global Statistics
    const fetchDashboardData = useCallback(async () => {
        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dashboard/statistics`, {
                credentials: 'include',
            });

            if (!response.ok) {
                setError('Could not load association data. Please try again.');
                return;
            }

            const result = await response.json() as DashboardData;
            setData(result);
            setError('');
        } catch {
            setError('An unexpected network error occurred.');
        } finally {
            setLoading(false);
        }
    }, []);

    // Fetch Paginated Directory (findAll mapping)
    const fetchMembers = useCallback(async (pageNumber = 1) => {
        setMembersLoading(true);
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
                toast.error('Failed to load members list.');
            }
        } catch {
            toast.error('Network error loading members.');
        } finally {
            setMembersLoading(false);
        }
    }, [memberSearch]);

    // Initial load configurations
    useEffect(() => {
        const loadData = async () => {
            if (user?.email) {
                await fetchDashboardData();
            }
        };
        loadData();
    }, [user?.email, fetchDashboardData]);

    // Sync Directory load with tab selections
    useEffect(() => {
        if (activeTab === 'Members') {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            fetchMembers(1);
        }
    }, [activeTab, fetchMembers]);

    useDashboardSocket('admin_dashboard_updated', fetchDashboardData);

    // --- OPERATION HANDLERS ---

    // Member Profile Summary & Transaction History (getPaymentHistory mapping)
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

    // Member Record Additions / Alterations (create & update mapping)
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

    // Prepares the deletion sequence by capturing the identifier and name, and opening the modal
    const triggerDeleteConfirmation = (identifier: string, name: string) => {
        setMemberToDelete({ identifier, name });
        setIsDeleteModalOpen(true);
    };

    // Member Eviction (remove mapping)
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

    // Excel Mass Processing (processBulkUpload mapping)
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

    const menuItems = [
        { id: 'Dashboard', label: 'Dashboard', icon: <DashboardIcon /> },
        { id: 'Users', label: 'Users', icon: <UsersIcon /> },
        { id: 'Members', label: 'Members', icon: <MembersIcon /> },
        { id: 'Payment', label: 'Payment', icon: <PaymentIcon /> },
        { id: 'Report', label: 'Report', icon: <ReportIcon /> },
        { id: 'Announcement', label: 'Announcement', icon: <AnnouncementIcon /> },
        { id: 'Events', label: 'Events', icon: <EventsIcon /> },
        { id: 'System Settings', label: 'System Settings', icon: <SettingsIcon /> },
    ];

    return (
        <div className="relative min-h-screen bg-[#f4f6f9] text-[#091530] flex overflow-hidden select-none">

            {/* --- LIGHT BACKGROUND PATTERNS & GLOWS --- */}
            <div className="absolute inset-0 overflow-hidden -z-10">
                <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-blue-100/40 blur-[130px]" />
                <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-[#facc15]/10 blur-[130px]" />
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f080_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f080_1px,transparent_1px)] bg-size-[32px_32px]" />
            </div>

            {/* --- DESKTOP SIDEBAR --- */}
            <aside className="hidden md:flex flex-col w-64 bg-white border-r border-slate-200/80 shrink-0 select-none z-20 shadow-sm">
                <div className="p-6 border-b border-slate-200/60 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#facc15] flex items-center justify-center font-black text-[#020817] shadow-lg shadow-[#facc15]/20">
                        E
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-[#091530] tracking-wide">Exec HQ</h2>
                        <p className="text-xs text-slate-500">Admin Control Panel</p>
                    </div>
                </div>

                <nav className="flex-1 py-6 px-4 space-y-1.5 overflow-y-auto">
                    {menuItems.map((item) => (
                        <button
                            key={item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold tracking-wide transition-all duration-200 ${
                                activeTab === item.id
                                    ? 'bg-[#facc15] text-[#020817] shadow-md shadow-[#facc15]/15'
                                    : 'text-slate-600 hover:bg-slate-100/70 hover:text-[#091530]'
                            }`}
                        >
                            {item.icon}
                            {item.label}
                        </button>
                    ))}
                </nav>

                <div className="p-4 border-t border-slate-200/60">
                    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200/40">
                        <div className="w-8 h-8 rounded-full bg-slate-200 border border-slate-300 flex items-center justify-center font-bold text-[#091530] text-sm">
                            {user?.email ? user.email.slice(0, 2).toUpperCase() : 'EX'}
                        </div>
                        <div className="overflow-hidden">
                            <p className="text-xs font-bold text-[#091530] truncate">{user?.email || 'Executive User'}</p>
                            <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Super Administrator</span>
                        </div>
                    </div>
                </div>
            </aside>

            {/* --- MOBILE SIDEBAR DRAWER --- */}
            <div className={`fixed inset-0 z-40 md:hidden transition-opacity duration-300 ${isMobileSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
                <div className="absolute inset-0 bg-[#020817]/40 backdrop-blur-sm" onClick={() => setIsMobileSidebarOpen(false)} />
                <aside className={`absolute left-0 top-0 bottom-0 w-64 bg-white border-r border-slate-200 flex flex-col z-50 transition-transform duration-300 transform ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                    <div className="p-6 border-b border-slate-200 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-[#facc15] flex items-center justify-center font-black text-[#020817]">
                                E
                            </div>
                            <span className="text-base font-bold text-[#091530]">Exec HQ</span>
                        </div>
                        <button onClick={() => setIsMobileSidebarOpen(false)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>

                    <nav className="flex-1 py-6 px-4 space-y-1.5 overflow-y-auto">
                        {menuItems.map((item) => (
                            <button
                                key={item.id}
                                onClick={() => {
                                    setActiveTab(item.id);
                                    setIsMobileSidebarOpen(false);
                                }}
                                className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200 ${
                                    activeTab === item.id
                                        ? 'bg-[#facc15] text-[#020817]'
                                        : 'text-slate-600 hover:bg-slate-100 hover:text-[#091530]'
                                }`}
                            >
                                {item.icon}
                                {item.label}
                            </button>
                        ))}
                    </nav>
                </aside>
            </div>

            {/* --- CORE WRAPPER --- */}
            <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
                <header className="md:hidden flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200/80 backdrop-blur-md shrink-0">
                    <div className="flex items-center gap-3">
                        <button onClick={() => setIsMobileSidebarOpen(true)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition">
                            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
                            </svg>
                        </button>
                        <h1 className="text-lg font-bold text-[#091530]">{activeTab}</h1>
                    </div>
                </header>

                <main className="flex-1 p-6 md:p-8 lg:p-10 select-text max-w-7xl w-full mx-auto">

                    {/* --- TAB 1: EXECUTIVE STATISTICS --- */}
                    {activeTab === 'Dashboard' && (
                        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-500">
                            <div className="flex flex-col gap-1.5 pb-2">
                                <h1 className="text-3xl font-black text-[#091530] tracking-tight">Executive Headquarters</h1>
                                <p className="text-slate-500 text-sm">Association overview and live tracking systems.</p>
                            </div>

                            {error && (
                                <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700 border border-red-200">{error}</div>
                            )}

                            {loading ? (
                                <div className="text-center py-20 text-slate-500 font-semibold tracking-wide flex flex-col items-center gap-3">
                                    <div className="w-6 h-6 border-2 border-t-[#facc15] border-transparent rounded-full animate-spin" />
                                    <span>Syncing tracking configurations...</span>
                                </div>
                            ) : data ? (
                                <div className="space-y-8">
                                    <div className="animate-in fade-in duration-500" style={{ animationDelay: '100ms' }}>
                                        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Membership Metrics</h2>
                                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                            <StatCard title="Total Members" value={data.members.total} subtitle={`${data.activity.newMembersThisMonth} registered this month`} />
                                            <StatCard title="Active Members" value={data.members.active} subtitle="Actively participating" />
                                            <StatCard title="Inactive Members" value={data.members.inactive} subtitle="Requires administrative review" />
                                            <StatCard title="Alumni" value={data.members.alumni} subtitle="Graduated association network" />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 animate-in fade-in duration-500" style={{ animationDelay: '200ms' }}>
                                        <div className="rounded-2xl bg-gradient-to-br from-[#091530] to-[#040c1d] border border-slate-200/10 p-6 shadow-xl flex flex-col justify-between relative overflow-hidden text-white">
                                            <div className="absolute top-0 right-0 w-24 h-24 bg-[#facc15]/5 rounded-full blur-xl pointer-events-none" />
                                            <div>
                                                <p className="text-slate-300 text-[10px] uppercase tracking-widest font-bold">Aggregate Revenue</p>
                                                <p className="mt-4 text-4xl font-black text-[#facc15]">
                                                    GH₵ {data.payments.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                </p>
                                            </div>
                                            <div className="mt-6 pt-4 border-t border-[#f3f4f6]/5 flex flex-col gap-1.5 text-xs text-slate-300">
                                                <div className="flex justify-between">
                                                    <span>Dues Collected</span>
                                                    <span className="font-semibold text-[#facc15]">GH₵ {data.payments.duesRevenue.toLocaleString()}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span>Donations Generated</span>
                                                    <span className="font-semibold text-[#facc15]">GH₵ {data.payments.donationRevenue.toLocaleString()}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="rounded-2xl bg-white border border-slate-200/80 p-6 shadow-sm lg:col-span-2">
                                            <p className="text-slate-500 text-xs uppercase tracking-widest font-bold mb-4">Dues Compliance Records</p>
                                            <div className="grid grid-cols-3 gap-4 text-center h-[calc(100%-2rem)] items-center">
                                                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100 transition-all duration-300 hover:border-emerald-300">
                                                    <p className="text-3xl font-black text-emerald-600">{data.dues.fullPaidMembers}</p>
                                                    <p className="text-[10px] text-slate-500 mt-1.5 uppercase font-bold tracking-wider">Fully Paid</p>
                                                </div>
                                                <div className="p-4 bg-[#facc15]/10 rounded-xl border border-[#facc15]/20 transition-all duration-300 hover:border-[#facc15]/40">
                                                    <p className="text-3xl font-black text-amber-600">{data.dues.partialPaidMembers}</p>
                                                    <p className="text-[10px] text-slate-500 mt-1.5 uppercase font-bold tracking-wider">Partial Payment</p>
                                                </div>
                                                <div className="p-4 bg-red-50 rounded-xl border border-red-100 transition-all duration-300 hover:border-red-300">
                                                    <p className="text-3xl font-black text-red-600">{data.dues.unpaidMembers}</p>
                                                    <p className="text-[10px] text-slate-500 mt-1.5 uppercase font-bold tracking-wider">Unpaid Balance</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="animate-in fade-in duration-500" style={{ animationDelay: '300ms' }}>
                                        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Recent Audit Ledger</h2>
                                        <div className="overflow-hidden rounded-2xl bg-white shadow-sm border border-slate-200/80">
                                            {data.recentTransactions.length > 0 ? (
                                                <div className="overflow-x-auto">
                                                    <table className="min-w-full divide-y divide-slate-100">
                                                        <thead className="bg-slate-50/80">
                                                        <tr>
                                                            <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Member</th>
                                                            <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Academic Info</th>
                                                            <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Verification Status</th>
                                                            <th scope="col" className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Date Received</th>
                                                            <th scope="col" className="px-6 py-4 text-right text-xs font-bold text-slate-500 uppercase tracking-widest">Amount Paid</th>
                                                        </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100 bg-white">
                                                        {data.recentTransactions.map((tx) => (
                                                            <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                                                                <td className="px-6 py-4 whitespace-nowrap">
                                                                    <div className="text-sm font-semibold text-[#091530]">{tx.member.firstName} {tx.member.lastName}</div>
                                                                </td>
                                                                <td className="px-6 py-4 whitespace-nowrap">
                                                                    <div className="text-sm text-[#091530]">{tx.member.department}</div>
                                                                    <div className="text-xs text-slate-400">Level {tx.member.level}</div>
                                                                </td>
                                                                <td className="px-6 py-4 whitespace-nowrap">
                                                                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-[#facc15]/10 text-[#5c4d00] border border-[#facc15]/20">
                                                                        {tx.paymentType.replace('_', ' ')}
                                                                    </span>
                                                                </td>
                                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-400">
                                                                    {new Date(tx.paymentDate).toLocaleDateString()}
                                                                </td>
                                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-black text-[#091530] text-right">
                                                                    GH₵ {tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            ) : (
                                                <div className="p-8 text-center text-slate-400 font-semibold">No transactions compiled.</div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    )}

                    {/* --- TAB 2: ACTIVE DIRECTORY MANAGEMENT (MEMBERS) --- */}
                    {activeTab === 'Members' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-500">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2">
                                <div>
                                    <h1 className="text-3xl font-black text-[#091530] tracking-tight">Members Directory</h1>
                                    <p className="text-slate-500 text-sm">System record configurations, individual updates, and ledger analysis.</p>
                                </div>
                                <div className="flex gap-2 shrink-0">
                                    <button
                                        onClick={() => setIsBulkUploadOpen(true)}
                                        className="px-4 py-2.5 bg-white border border-slate-200 text-[#091530] hover:bg-slate-50 rounded-xl text-sm font-bold flex items-center gap-2 transition"
                                    >
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                                        </svg>
                                        Bulk Upload
                                    </button>
                                    <button
                                        onClick={() => {
                                            setEditingIdentifier(null);
                                            setMemberFormValues({
                                                firstName: '', lastName: '', otherNames: '', email: '', phone: '',
                                                indexNumber: '', referenceNumber: '', department: '', programme: '', level: '100'
                                            });
                                            setIsMemberFormOpen(true);
                                        }}
                                        className="px-4 py-2.5 bg-[#facc15] hover:bg-[#eab308] text-[#020817] rounded-xl text-sm font-bold flex items-center gap-2 transition shadow-md shadow-[#facc15]/15"
                                    >
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                                        </svg>
                                        Add Member
                                    </button>
                                </div>
                            </div>

                            {/* Search Controls Filter bar */}
                            <div className="bg-white border border-slate-200/80 p-4 rounded-2xl shadow-sm flex gap-3 animate-in fade-in duration-500" style={{ animationDelay: '75ms' }}>
                                <div className="relative flex-1">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                        </svg>
                                    </span>
                                    <input
                                        type="text"
                                        value={memberSearch}
                                        onChange={(e) => setMemberSearch(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && fetchMembers(1)}
                                        placeholder="Search by name, student index, reference number, or email..."
                                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] focus:border-[#facc15] focus:ring-1 focus:ring-[#facc15]/10"
                                    />
                                </div>
                                <button
                                    onClick={() => fetchMembers(1)}
                                    className="px-5 py-2.5 bg-[#091530] hover:bg-[#132347] text-white text-sm font-bold rounded-xl transition"
                                >
                                    Filter Query
                                </button>
                            </div>

                            {/* Main Members Data Table */}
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
                                                            member.memberCategory === 'CONTINUING'
                                                                ? 'bg-blue-50 text-blue-700 border border-blue-100'
                                                                : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                                                        }`}>
                                                            {member.memberCategory}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-1.5">
                                                        <button
                                                            onClick={() => handleViewMemberDetails(member.indexNumber || member.referenceNumber || '')}
                                                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 hover:text-[#091530] transition"
                                                            title="Payment History"
                                                        >
                                                            <EyeIcon />
                                                        </button>
                                                        <button
                                                            onClick={() => handleStartEdit(member)}
                                                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 hover:text-blue-600 transition"
                                                            title="Edit Record"
                                                        >
                                                            <PencilIcon />
                                                        </button>
                                                        <button
                                                            onClick={() => triggerDeleteConfirmation(member.indexNumber || member.referenceNumber || '', `${member.firstName} ${member.lastName}`)}
                                                            // onClick={() => triggerDeleteConfirmation(member.indexNumber || member.referenceNumber, `${member.firstName} ${member.lastName}`)}
                                                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 hover:text-red-600 transition"
                                                            title="Delete Record"
                                                        >
                                                            <TrashIcon />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                            </tbody>
                                        </table>

                                        {/* Pagination Bar */}
                                        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between">
                                            <span className="text-xs text-slate-500 font-semibold">
                                                Showing page {memberMeta.page} of {memberMeta.totalPages || 1} ({memberMeta.total} records total)
                                            </span>
                                            <div className="flex gap-1.5">
                                                <button
                                                    disabled={memberMeta.page <= 1}
                                                    onClick={() => fetchMembers(memberMeta.page - 1)}
                                                    className="px-3.5 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-bold transition disabled:opacity-50 disabled:hover:bg-transparent"
                                                >
                                                    Previous
                                                </button>
                                                <button
                                                    disabled={memberMeta.page >= memberMeta.totalPages}
                                                    onClick={() => fetchMembers(memberMeta.page + 1)}
                                                    className="px-3.5 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-bold transition disabled:opacity-50 disabled:hover:bg-transparent"
                                                >
                                                    Next
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="p-12 text-center text-slate-400 font-semibold">
                                        No members matched the search criteria.
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* --- TAB VIEWS PLACEHOLDERS --- */}
                    {activeTab !== 'Dashboard' && activeTab !== 'Members' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-400">
                            <div className="flex flex-col gap-1.5 pb-2">
                                <h1 className="text-3xl font-extrabold text-[#091530] tracking-tight">{activeTab} Interface</h1>
                                <p className="text-slate-500 text-sm">Review status details and perform specialized workspace processes.</p>
                            </div>
                            <div className="rounded-2xl bg-white border border-slate-200/80 p-8 shadow-sm text-center flex flex-col items-center justify-center min-h-[400px]">
                                <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center text-[#091530] mb-4 border border-slate-200">
                                    <svg className="w-8 h-8 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                                    </svg>
                                </div>
                                <h3 className="text-lg font-bold text-[#091530] mb-2">{activeTab} System Module</h3>
                                <p className="text-slate-500 text-sm max-w-sm mx-auto leading-relaxed">
                                    The specialized dashboard system and execution features for this module are currently configured under background security permissions.
                                </p>
                            </div>
                        </div>
                    )}
                </main>
            </div>

            {/* =========================================================
                --- SYSTEM OVERLAY MODALS (LIGHT COHESIVE THEME) ---
               ========================================================= */}

            {/* --- MODAL 1: ADD / UPDATE MEMBER MODAL --- */}
            {isMemberFormOpen && (
                <div className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
                            <h3 className="text-lg font-bold text-[#091530]">
                                {editingIdentifier ? 'Modify Member Profile' : 'Register New Member'}
                            </h3>
                            <button
                                onClick={() => setIsMemberFormOpen(false)}
                                className="p-1 rounded-lg text-slate-400 hover:bg-slate-50 transition"
                            >
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <form onSubmit={handleMemberFormSubmit} className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">First Name</label>
                                    <input
                                        type="text"
                                        required
                                        value={memberFormValues.firstName}
                                        onChange={(e) => setMemberFormValues({...memberFormValues, firstName: e.target.value})}
                                        className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15] focus:ring-1 focus:ring-[#facc15]/10"
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Last Name</label>
                                    <input
                                        type="text"
                                        required
                                        value={memberFormValues.lastName}
                                        onChange={(e) => setMemberFormValues({...memberFormValues, lastName: e.target.value})}
                                        className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15] focus:ring-1 focus:ring-[#facc15]/10"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Other Names</label>
                                <input
                                    type="text"
                                    value={memberFormValues.otherNames}
                                    onChange={(e) => setMemberFormValues({...memberFormValues, otherNames: e.target.value})}
                                    className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email Address</label>
                                    <input
                                        type="email"
                                        value={memberFormValues.email}
                                        onChange={(e) => setMemberFormValues({...memberFormValues, email: e.target.value})}
                                        className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]"
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Phone</label>
                                    <input
                                        type="tel"
                                        value={memberFormValues.phone}
                                        onChange={(e) => setMemberFormValues({...memberFormValues, phone: e.target.value})}
                                        className="w-full mt-1 p-2.5 bg-[#f4f6f9] border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Index Number</label>
                                    <input
                                        type="text"
                                        value={memberFormValues.indexNumber}
                                        onChange={(e) => setMemberFormValues({...memberFormValues, indexNumber: e.target.value})}
                                        className="w-full mt-1 p-2.5 bg-[#f4f6f9] border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15] disabled:opacity-50"
                                        disabled={!!editingIdentifier}
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Reference Number</label>
                                    <input
                                        type="text"
                                        value={memberFormValues.referenceNumber}
                                        onChange={(e) => setMemberFormValues({...memberFormValues, referenceNumber: e.target.value})}
                                        className="w-full mt-1 p-2.5 bg-[#f4f6f9] border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Department</label>
                                    <input
                                        type="text"
                                        value={memberFormValues.department}
                                        onChange={(e) => setMemberFormValues({...memberFormValues, department: e.target.value})}
                                        className="w-full mt-1 p-2.5 bg-[#f4f6f9] border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]"
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Programme</label>
                                    <input
                                        type="text"
                                        value={memberFormValues.programme}
                                        onChange={(e) => setMemberFormValues({...memberFormValues, programme: e.target.value})}
                                        className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Academic Level</label>
                                <select
                                    value={memberFormValues.level}
                                    onChange={(e) => setMemberFormValues({...memberFormValues, level: e.target.value})}
                                    className="w-full mt-1 p-2.5 bg-[#f4f6f9] border border-slate-200 rounded-xl outline-none text-sm focus:border-[#facc15]"
                                >
                                    <option value="100">100</option>
                                    <option value="200">200</option>
                                    <option value="300">300</option>
                                    <option value="400">400</option>
                                    <option value="500">500</option>
                                </select>
                            </div>

                            <div className="flex gap-3 pt-4 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setIsMemberFormOpen(false)}
                                    className="w-1/3 py-2.5 border border-slate-200 text-slate-600 font-bold text-sm rounded-xl hover:bg-slate-50 transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={formLoading}
                                    className="w-2/3 py-2.5 bg-[#facc15] hover:bg-[#eab308] text-[#020817] font-bold text-sm rounded-xl transition disabled:opacity-50"
                                >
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
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <form onSubmit={handleBulkUploadSubmit} className="space-y-5">
                            <div className="border-2 border-dashed border-slate-200 hover:border-[#facc15] rounded-2xl p-8 text-center bg-slate-50 transition relative flex flex-col items-center">
                                <svg className="w-10 h-10 text-slate-400 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                                <span className="text-xs font-bold text-slate-600 block mb-1">Select spreadsheet directory file</span>
                                <span className="text-[10px] text-slate-400 block mb-4">Accepts files in format .xlsx, .xls</span>

                                <input
                                    type="file"
                                    accept=".xlsx, .xls"
                                    required
                                    onChange={(e) => setUploadFile(e.target.files ? e.target.files[0] : null)}
                                    className="absolute inset-0 opacity-0 cursor-pointer"
                                />

                                {uploadFile && (
                                    <div className="p-2 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-800 flex items-center gap-1.5 z-10">
                                        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                                        </svg>
                                        {uploadFile.name}
                                    </div>
                                )}
                            </div>

                            <div className="flex gap-3">
                                <button
                                    type="button"
                                    onClick={() => { setIsBulkUploadOpen(false); setUploadFile(null); }}
                                    className="w-1/3 py-2.5 border border-slate-200 text-slate-600 font-bold text-sm rounded-xl hover:bg-slate-50 transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={uploadLoading}
                                    className="w-2/3 py-2.5 bg-[#facc15] hover:bg-[#eab308] text-[#020817] font-bold text-sm rounded-xl transition shadow-lg shadow-red-200 disabled:opacity-50"
                                >
                                    {uploadLoading ? 'Executing upload...' : 'Confirm spreadsheet'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* --- MODAL 3: MEMBER DETAILS & PAYMENT HISTORY DRAWER --- */}
            {selectedMemberPayments && (
                <div className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-end">
                    <div className="bg-white h-full max-w-lg w-full p-6 shadow-2xl border-l border-slate-200 flex flex-col justify-between animate-in slide-in-from-right-10 duration-300">
                        <div>
                            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
                                <h3 className="text-lg font-black text-[#091530]">Payment Audit Profile</h3>
                                <button
                                    onClick={() => setSelectedMemberPayments(null)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-50 transition"
                                >
                                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </button>
                            </div>

                            {/* Member Bio Information */}
                            <div className="bg-slate-50 border border-slate-200/60 rounded-2xl p-4 space-y-2 mb-6 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-slate-400 font-bold text-xs uppercase tracking-wider">Member Name</span>
                                    <span className="font-bold text-[#091530]">
                                        {selectedMemberPayments.member.firstName} {selectedMemberPayments.member.lastName}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-400 font-bold text-xs uppercase tracking-wider">Student Index</span>
                                    <span className="font-semibold text-[#091530]">{selectedMemberPayments.member.indexNumber || 'N/A'}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-400 font-bold text-xs uppercase tracking-wider">Programme</span>
                                    <span className="font-semibold text-[#091530] truncate max-w-50">{selectedMemberPayments.member.programme || 'N/A'}</span>
                                </div>
                            </div>

                            {/* Aggregated totals Summary */}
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

                        <button
                            onClick={() => setSelectedMemberPayments(null)}
                            className="w-full py-3 bg-[#091530] hover:bg-[#132347] text-white rounded-xl text-xs font-bold transition mt-6"
                        >
                            Close record
                        </button>
                    </div>
                </div>
            )}

            {/* --- CUSTOM DELETE CONFIRMATION POPUP --- */}
            {isDeleteModalOpen && (
                <div className="fixed inset-0 bg-[#020817]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
                        <div className="flex flex-col items-center text-center p-2">

                            {/* Warning Indicator Ring */}
                            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 border border-red-100 mb-4 text-red-600">
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                            </div>

                            <h3 className="text-lg font-black text-[#091530] mb-2">Confirm Delete Record</h3>
                            <p className="text-slate-500 text-sm max-w-xs leading-relaxed mb-6">
                                Are you sure you want to delete member <span className="font-bold text-[#091530]">({memberToDelete?.name})</span>?? This process cannot be undone and all transaction history links will be purged.
                            </p>

                            {/* Operations Actions */}
                            <div className="flex gap-3 w-full">
                                <button
                                    type="button"
                                    disabled={deleteLoading}
                                    onClick={() => { setIsDeleteModalOpen(false); setMemberToDelete(null); }}
                                    className="w-1/3 py-2.5 border border-slate-200 text-slate-600 font-bold text-sm rounded-xl hover:bg-slate-50 transition disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={deleteLoading}
                                    onClick={handleDeleteMember}
                                    className="w-2/3 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-xl transition shadow-lg shadow-red-200 disabled:opacity-50"
                                >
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

// Sub-Component StatCard
function StatCard({ title, value, subtitle }: { title: string; value: number | string; subtitle: string }) {
    return (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200/80 transition-all duration-300 hover:shadow-md hover:border-[#facc15]/50 hover:-translate-y-0.5 group">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">{title}</p>
            <p className="mt-3 text-3xl font-black text-[#091530] group-hover:text-[#facc15] transition-colors">
                {typeof value === 'number' ? value.toLocaleString() : value}
            </p>
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">{subtitle}</p>
        </div>
    );
}

/* --- DECORATIVE INTERFACE ICONS --- */
function DashboardIcon() {
    return (
        <svg className="w-5 h-5 shrink-0 text-slate-500 group-hover:text-inherit" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
        </svg>
    );
}

function UsersIcon() {
    return (
        <svg className="w-5 h-5 shrink-0 text-slate-500 group-hover:text-inherit" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
    );
}

function MembersIcon() {
    return (
        <svg className="w-5 h-5 shrink-0 text-slate-500 group-hover:text-inherit" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
    );
}

function PaymentIcon() {
    return (
        <svg className="w-5 h-5 shrink-0 text-slate-500 group-hover:text-inherit" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
        </svg>
    );
}

function ReportIcon() {
    return (
        <svg className="w-5 h-5 shrink-0 text-slate-500 group-hover:text-inherit" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
    );
}

function AnnouncementIcon() {
    return (
        <svg className="w-5 h-5 shrink-0 text-slate-500 group-hover:text-inherit" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
        </svg>
    );
}

function EventsIcon() {
    return (
        <svg className="w-5 h-5 shrink-0 text-slate-500 group-hover:text-inherit" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
    );
}

function SettingsIcon() {
    return (
        <svg className="w-5 h-5 shrink-0 text-slate-500 group-hover:text-inherit" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
    );
}

function EyeIcon() {
    return (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        </svg>
    );
}

function PencilIcon() {
    return (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
        </svg>
    );
}

function TrashIcon() {
    return (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
    );
}