'use client';

import {useState, useEffect, useCallback} from 'react';
import {useDashboardSocket} from '@/app/hooks/useDashboardSocket';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faDownload} from '@fortawesome/free-solid-svg-icons';
import {toast} from 'sonner';
import {AuditLogViewer} from "@/components/admin/AuditLogViewer";

function triggerDownload(url: string, filename?: string) {
    const link = document.createElement('a');
    link.href = url;
    if (filename) {
        link.download = filename;
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

interface Transaction {
    id: string;
    amount: number;
    paymentDate: string;
    paymentType: string;
    member: { firstName: string; lastName: string; department: string; level: string; };
}

interface DashboardData {
    members: { total: number; active: number; alumni: number; inactive: number; byCategory: Record<string, number>; };
    payments: { totalRevenue: number; thisMonth: number; duesRevenue: number; donationRevenue: number; };
    academics: {
        byLevel: Record<string, number>;
        byDepartment: Record<string, number>;
        byProgramme: Record<string, number>;
    };
    dues: { fullPaidMembers: number; partialPaidMembers: number; unpaidMembers: number; };
    activity: { newMembersThisMonth: number; newPaymentsThisMonth: number; };
    recentTransactions: Transaction[];
}

export default function DashboardTab() {
    const [data, setData] = useState<DashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchDashboardData = useCallback(() => {
        fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dashboard/statistics`, {
            credentials: 'include',
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error('LOAD_FAILED');
                }
                return response.json() as Promise<DashboardData>;
            })
            .then((result) => {
                setData(result);
                setError('');
            })
            .catch((error) => {
                if (error.message === 'LOAD_FAILED') {
                    setError('Could not load association data. Please try again.');
                } else {
                    setError('An unexpected network error occurred.');
                }
            })
            .finally(() => {
                setLoading(false);
            });
    }, []);

    useEffect(() => {
        fetchDashboardData();
    }, [fetchDashboardData]);

    useDashboardSocket('admin_dashboard_updated', fetchDashboardData);

    if (error) {
        return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700 border border-red-200">{error}</div>;
    }

    if (loading) {
        return (
            <div
                className="text-center py-20 text-slate-500 font-semibold tracking-wide flex flex-col items-center gap-3">
                <div className="w-6 h-6 border-2 border-t-[#facc15] border-transparent rounded-full animate-spin"/>
                <span>Syncing tracking configurations...</span>
            </div>
        );
    }

    if (!data) return null;

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-500">
            <div className="flex flex-col gap-1.5 pb-2">
                <h1 className="text-3xl font-black text-[#091530] tracking-tight">Executive Headquarters</h1>
                <p className="text-slate-500 text-sm">Association overview and live tracking systems.</p>
            </div>

            <div className="space-y-8">
                <div className="animate-in fade-in duration-500" style={{animationDelay: '100ms'}}>
                    <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Membership
                        Metrics</h2>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {/* Download buttons added to ALL cards here */}
                        <StatCard
                            title="TOTAL MEMBERS"
                            value={data.members.total}
                            subtitle={`${data.activity.newMembersThisMonth} registered this month`}
                            onDownload={() => {
                                toast.success('Downloading total Members Ledger...');
                                triggerDownload(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/reports/members/export?filename=Total_Members.xlsx`);
                            }}
                        />
                        <StatCard
                            title="FRESHERS"
                            value={data.members.byCategory?.FRESHER || 0}
                            subtitle="First-year student members"
                            onDownload={() => {
                                toast.success('Downloading Freshers List...');
                                triggerDownload(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/reports/members/export?type=CATEGORY&value=FRESHER&filename=Freshers_List.xlsx`);
                            }}
                        />
                        <StatCard
                            title="CONTINUING STUDENTS"
                            value={data.members.byCategory?.CONTINUING || 0}
                            subtitle="Continuing students (L200 - L400)"
                            onDownload={() => {
                                toast.success('Downloading Continuing Students list...');
                                triggerDownload(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/reports/members/export?type=CATEGORY&value=CONTINUING&filename=Continuing_std_List.xlsx`);
                            }}
                        />
                        <StatCard
                            title="ALUMNI"
                            value={data.members.byCategory?.ALUMNI || 0}
                            subtitle="Graduated Association Network"
                            onDownload={() => {
                                toast.success('Downloading Alumni List...');
                                triggerDownload(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/reports/members/export?type=CATEGORY&value=ALUMNI&filename=Alumni_List.xlsx`);
                            }}
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 animate-in fade-in duration-500"
                     style={{animationDelay: '200ms'}}>
                    <div
                        className="rounded-2xl bg-linear-to-br from-[#091530] to-[#040c1d] border border-slate-200/10 p-6 shadow-xl flex flex-col justify-between relative overflow-hidden text-white">
                        <div
                            className="absolute top-0 right-0 w-24 h-24 bg-[#facc15]/5 rounded-full blur-xl pointer-events-none"/>
                        <div>
                            <p className="text-slate-300 text-[10px] uppercase tracking-widest font-bold">Aggregate
                                Revenue</p>
                            <p className="mt-4 text-4xl font-black text-[#facc15]">
                                GH₵ {data.payments.totalRevenue.toLocaleString(undefined, {minimumFractionDigits: 2})}
                            </p>
                        </div>
                        <div
                            className="mt-6 pt-4 border-t border-[#f3f4f6]/5 flex flex-col gap-1.5 text-xs text-slate-300">
                            <div className="flex justify-between">
                                <span>Dues Collected</span>
                                <span
                                    className="font-semibold text-[#facc15]">GH₵ {data.payments.duesRevenue.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Donations Generated</span>
                                <span
                                    className="font-semibold text-[#facc15]">GH₵ {data.payments.donationRevenue.toLocaleString()}</span>
                            </div>
                        </div>
                    </div>

                    <div className="rounded-2xl bg-white border border-slate-200/80 p-6 shadow-sm lg:col-span-2">
                        <p className="text-slate-500 text-xs uppercase tracking-widest font-bold mb-4">Dues Compliance
                            Records</p>
                        <div className="grid grid-cols-3 gap-4 text-center h-[calc(100%-2rem)] items-center">

                            {/* Fully Paid Card */}
                            <div
                                className="relative p-4 bg-emerald-50 rounded-xl border border-emerald-100 transition-all duration-300 hover:border-emerald-300 group">
                                <button
                                    onClick={() => {
                                        toast.success('Downloading Fully Paid ledger...');
                                        triggerDownload(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/reports/members/export?type=CATEGORY&value=FRESHER&filename=Full_Payment_Members.xlsx`);
                                    }}
                                    className="absolute top-2 right-2 p-1.5 text-emerald-400 hover:text-emerald-700 hover:bg-emerald-100 rounded-md transition-colors"
                                    title="Download Record"
                                >
                                    <FontAwesomeIcon icon={faDownload} className="w-3.5 h-3.5"/>
                                </button>
                                <p className="text-3xl font-black text-emerald-600">{data.dues.fullPaidMembers}</p>
                                <p className="text-[10px] text-slate-500 mt-1.5 uppercase font-bold tracking-wider">Full
                                    Payment</p>
                            </div>

                            {/* Partial Payment Card */}
                            <div
                                className="relative p-4 bg-[#facc15]/10 rounded-xl border border-[#facc15]/20 transition-all duration-300 hover:border-[#facc15]/40 group">
                                <button
                                    onClick={() => toast.success('Downloading Partial Payments list...')}
                                    className="absolute top-2 right-2 p-1.5 text-amber-500/50 hover:text-amber-700 hover:bg-amber-100 rounded-md transition-colors"
                                    title="Download Record"
                                >
                                    <FontAwesomeIcon icon={faDownload} className="w-3.5 h-3.5"/>
                                </button>
                                <p className="text-3xl font-black text-amber-600">{data.dues.partialPaidMembers}</p>
                                <p className="text-[10px] text-slate-500 mt-1.5 uppercase font-bold tracking-wider">Partial
                                    Payment</p>
                            </div>

                            {/* Unpaid Balance Card */}
                            <div
                                className="relative p-4 bg-red-50 rounded-xl border border-red-100 transition-all duration-300 hover:border-red-300 group">
                                <button
                                    onClick={() => toast.success('Downloading Unpaid Balance records...')}
                                    className="absolute top-2 right-2 p-1.5 text-red-400 hover:text-red-700 hover:bg-red-100 rounded-md transition-colors"
                                    title="Download Record"
                                >
                                    <FontAwesomeIcon icon={faDownload} className="w-3.5 h-3.5"/>
                                </button>
                                <p className="text-3xl font-black text-red-600">{data.dues.unpaidMembers}</p>
                                <p className="text-[10px] text-slate-500 mt-1.5 uppercase font-bold tracking-wider">No
                                    Payment</p>
                            </div>

                        </div>
                    </div>
                </div>
                {/*AUDIT LOGS AND RECENT TRANSACTIONS*/}
                <div className="lg:columns-2">
                    <div className="animate-in fade-in duration-500" style={{animationDelay: '300ms'}}>
                        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Recent
                            Transactions Ledger</h2>
                        <div className="overflow-hidden rounded-2xl bg-white shadow-sm border border-slate-200/80">
                            {data.recentTransactions.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-slate-100">
                                        <thead className="bg-slate-50/80">
                                        <tr>
                                            <th scope="col"
                                                className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Member
                                            </th>
                                            <th scope="col"
                                                className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Academic
                                                Info
                                            </th>
                                            <th scope="col"
                                                className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Verification
                                                Status
                                            </th>
                                            <th scope="col"
                                                className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-widest">Date
                                                Received
                                            </th>
                                            <th scope="col"
                                                className="px-6 py-4 text-right text-xs font-bold text-slate-500 uppercase tracking-widest">Amount
                                                Paid
                                            </th>
                                        </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 bg-white">
                                        {data.recentTransactions.map((tx) => (
                                            <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div
                                                        className="text-sm font-semibold text-[#091530]">{tx.member.firstName} {tx.member.lastName}</div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="text-sm text-[#091530]">{tx.member.department}</div>
                                                    <div
                                                        className="text-xs text-slate-400">Level {tx.member.level}</div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                <span
                                                    className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-[#facc15]/10 text-[#5c4d00] border border-[#facc15]/20">
                                                    {tx.paymentType.replace('_', ' ')}
                                                </span>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-400">
                                                    {new Date(tx.paymentDate).toLocaleDateString()}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-black text-[#091530] text-right">
                                                    GH₵ {tx.amount.toLocaleString(undefined, {minimumFractionDigits: 2})}
                                                </td>
                                            </tr>
                                        ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-slate-400 font-semibold">No transactions
                                    compiled.</div>
                            )}
                        </div>
                    </div>
                    <AuditLogViewer/>
                </div>
            </div>
        </div>
    );
}

// StatCard Sub-Component
function StatCard({title, value, subtitle, onDownload}: {
    title: string;
    value: number | string;
    subtitle: string;
    onDownload?: () => void;
}) {
    return (
        <div
            className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200/80 transition-all duration-300 hover:shadow-md hover:border-[#facc15]/50 hover:-translate-y-0.5 group">
            <div className="flex justify-between items-start">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">{title}</p>
                {onDownload && (
                    <button onClick={onDownload}
                            className="text-slate-400 hover:text-[#091530] transition-colors p-1 rounded-md hover:bg-slate-50"
                            title="Download Data">
                        <FontAwesomeIcon icon={faDownload} className="w-4 h-4"/>
                    </button>
                )}
            </div>
            <p className="mt-3 text-3xl font-black text-[#091530] group-hover:text-[#facc15] transition-colors">
                {typeof value === 'number' ? value.toLocaleString() : value}
            </p>
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">{subtitle}</p>
        </div>
    );
}