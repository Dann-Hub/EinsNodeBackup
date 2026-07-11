'use client';

import { useState, useEffect, useCallback } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDownload, faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'sonner';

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

interface BillStat {
    id: string;
    itemName: string;
    year: string;
    amount: number | null;
    levels: string[];
    revenue: number;
    revenueThisMonth: number;
    compliance: { applicableMembers: number; fullPaidMembers: number; partialPaidMembers: number; unpaidMembers: number; };
}

interface DashboardData {
    members: { total: number; active: number; alumni: number; inactive: number; byCategory: Record<string, number>; };
    payments: { totalRevenue: number; thisMonth: number; duesRevenue: number; donationRevenue: number; };
    academics: { byLevel: Record<string, number>; byDepartment: Record<string, number>; byProgramme: Record<string, number>; };
    dues: { fullPaidMembers: number; partialPaidMembers: number; unpaidMembers: number; };
    activity: { newMembersThisMonth: number; newPaymentsThisMonth: number; };
    recentTransactions: Transaction[];
    bills: BillStat[];
}

export default function DashboardTab() {
    const [data, setData] = useState<DashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [billSlide, setBillSlide] = useState(0);
    const [slidePaused, setSlidePaused] = useState(false);
    const billCount = data?.bills?.length ?? 0;

    // Auto-advance the bill carousel; hovering it pauses the rotation.
    useEffect(() => {
        if (slidePaused || billCount < 2) return;
        const timer = setInterval(() => {
            setBillSlide((s) => (Math.min(s, billCount - 1) + 1) % billCount);
        }, 6000);
        return () => clearInterval(timer);
    }, [slidePaused, billCount]);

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

    if (error) {
        return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700 border border-red-200">{error}</div>;
    }

    if (loading) {
        return (
            <div className="text-center py-20 text-ink-muted font-semibold tracking-wide flex flex-col items-center gap-3">
                <div className="w-6 h-6 border-2 border-t-amber-accent border-transparent rounded-full animate-spin" />
                <span>Syncing tracking configurations...</span>
            </div>
        );
    }

    if (!data) return null;

    const totalDuesMembers = data.dues.fullPaidMembers + data.dues.partialPaidMembers + data.dues.unpaidMembers;
    const duesShare = (n: number) => totalDuesMembers > 0 ? (n / totalDuesMembers) * 100 : 0;

    const bills = data.bills ?? [];
    const slide = Math.min(billSlide, Math.max(bills.length - 1, 0));
    const stepSlide = (delta: number) => setBillSlide((slide + delta + bills.length) % bills.length);

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-500">
            <div className="flex flex-col gap-1.5 pb-2">
                <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Executive Headquarters</h1>
                <p className="text-ink-muted text-sm">Association overview and live tracking systems.</p>
            </div>

            <div className="space-y-6">
                <div className="grid grid-cols-1 gap-px bg-line border border-line rounded-md overflow-hidden sm:grid-cols-2 lg:grid-cols-4 animate-in fade-in duration-500" style={{ animationDelay: '100ms' }}>
                    <StatCard
                        title="Total Members"
                        value={data.members.total}
                        subtitle={`${data.activity.newMembersThisMonth} registered this month`}
                        onDownload={() => {
                            toast.success('Downloading total Members Ledger...');
                            triggerDownload(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/reports/members/export?filename=Total_Members.xlsx`);
                        }}
                    />
                    <StatCard
                        title="Freshers"
                        value={data.members.byCategory?.FRESHER || 0}
                        subtitle="First-year student members"
                        onDownload={() => {
                            toast.success('Downloading Freshers List...');
                            triggerDownload(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/reports/members/export?type=CATEGORY&value=FRESHER&filename=Freshers_List.xlsx`);
                        }}
                    />
                    <StatCard
                        title="Continuing"
                        value={data.members.byCategory?.CONTINUING || 0}
                        subtitle="Continuing students (L200 - L400)"
                        onDownload={() => {
                            toast.success('Downloading Continuing Students list...');
                            triggerDownload(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/reports/members/export?type=CATEGORY&value=CONTINUING&filename=Continuing_std_List.xlsx`);
                        }}
                    />
                    <StatCard
                        title="Alumni"
                        value={data.members.byCategory?.ALUMNI || 0}
                        subtitle="Graduated Association Network"
                        onDownload={() => {
                            toast.success('Downloading Alumni List...');
                            triggerDownload(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/reports/members/export?type=CATEGORY&value=ALUMNI&filename=Alumni_List.xlsx`);
                        }}
                    />
                </div>

                {bills.length > 0 ? (
                    <div
                        className="animate-in fade-in duration-500"
                        style={{ animationDelay: '200ms' }}
                        onMouseEnter={() => setSlidePaused(true)}
                        onMouseLeave={() => setSlidePaused(false)}
                    >
                        <div className="flex items-center justify-between mb-3">
                            <p className="text-ink-faint text-[11.5px] uppercase tracking-wider font-bold">
                                Bill Tracking &middot; {bills[slide].year}
                            </p>
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1.5">
                                    {bills.map((bill, i) => (
                                        <button
                                            key={bill.id}
                                            onClick={() => setBillSlide(i)}
                                            title={bill.itemName}
                                            className={`h-1.5 rounded-full transition-all duration-300 ${i === slide ? 'w-5 bg-amber-accent' : 'w-1.5 bg-line hover:bg-ink-faint'}`}
                                        />
                                    ))}
                                </div>
                                {bills.length > 1 && (
                                    <div className="flex items-center gap-1">
                                        <button onClick={() => stepSlide(-1)} className="text-ink-faint hover:text-ink transition-colors p-1.5 rounded-md hover:bg-panel-alt" title="Previous bill">
                                            <FontAwesomeIcon icon={faChevronLeft} className="w-3 h-3" />
                                        </button>
                                        <button onClick={() => stepSlide(1)} className="text-ink-faint hover:text-ink transition-colors p-1.5 rounded-md hover:bg-panel-alt" title="Next bill">
                                            <FontAwesomeIcon icon={faChevronRight} className="w-3 h-3" />
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="overflow-hidden">
                            <div
                                className="flex transition-transform duration-500 ease-out"
                                style={{ transform: `translateX(-${slide * 100}%)` }}
                            >
                                {bills.map((bill) => (
                                    <BillSlide key={bill.id} bill={bill} />
                                ))}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 animate-in fade-in duration-500" style={{ animationDelay: '200ms' }}>
                        <div className="rounded-md bg-navy-950 p-7">
                            <p className="text-ink-inverse-faint text-[11.5px] uppercase tracking-wider font-bold">Aggregate Revenue</p>
                            <RevenueFigure amount={data.payments.totalRevenue} />
                            <div className="mt-5 pt-4 border-t border-navy-800 flex gap-7 text-[13px]">
                                <div><span className="text-ink-inverse-faint">Dues </span><b className="text-ink-inverse">GH&#8373;{data.payments.duesRevenue.toLocaleString()}</b></div>
                                <div><span className="text-ink-inverse-faint">Donations </span><b className="text-ink-inverse">GH&#8373;{data.payments.donationRevenue.toLocaleString()}</b></div>
                            </div>
                        </div>

                        <div className="rounded-md bg-card border border-line p-6">
                            <p className="text-ink-faint text-[11.5px] uppercase tracking-wider font-bold mb-4">
                                Dues Compliance &middot; {totalDuesMembers} members
                            </p>
                            <div className="flex flex-col gap-3">
                                <ComplianceRow
                                    label="Full payment" value={data.dues.fullPaidMembers} percent={duesShare(data.dues.fullPaidMembers)}
                                    barClassName="bg-success"
                                />
                                <ComplianceRow
                                    label="Partial payment" value={data.dues.partialPaidMembers} percent={duesShare(data.dues.partialPaidMembers)}
                                    barClassName="bg-amber-accent"
                                />
                                <ComplianceRow
                                    label="No payment" value={data.dues.unpaidMembers} percent={duesShare(data.dues.unpaidMembers)}
                                    barClassName="bg-danger"
                                />
                            </div>
                        </div>
                    </div>
                )}

                <div className="animate-in fade-in duration-500" style={{ animationDelay: '300ms' }}>
                    <p className="text-ink-faint text-[11.5px] uppercase tracking-wider font-bold mb-3">Recent Transactions</p>
                    <div className="rounded-md border border-line overflow-hidden">
                        {data.recentTransactions.length > 0 ? (
                            data.recentTransactions.map((tx, i) => (
                                <div
                                    key={tx.id}
                                    className={`grid grid-cols-2 lg:grid-cols-5 gap-2 px-5 py-3.5 bg-card items-center ${i > 0 ? 'border-t border-line-soft' : ''}`}
                                >
                                    <div className="text-sm font-semibold text-ink">{tx.member.firstName} {tx.member.lastName}</div>
                                    <div className="text-[13px] text-ink-muted">{tx.member.department} &middot; Lvl {tx.member.level}</div>
                                    <div>
                                        <span className="inline-flex items-center text-[11px] font-bold bg-badge-amber-bg text-badge-amber-text px-2.5 py-0.5 rounded">
                                            {tx.paymentType.replace('_', ' ')}
                                        </span>
                                    </div>
                                    <div className="text-[13px] text-ink-muted">{new Date(tx.paymentDate).toLocaleDateString()}</div>
                                    <div className="font-display text-[15px] font-bold text-ink lg:text-right">
                                        GH&#8373;{tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="p-8 text-center text-ink-muted font-semibold bg-card">No transactions compiled.</div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

// Shared big-money figure for the dark revenue cards
function RevenueFigure({ amount }: { amount: number }) {
    return (
        <p className="font-display mt-2 text-4xl font-bold text-ink-inverse">
            GH&#8373;{amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            <span className="text-xl text-amber-accent">
                .{amount.toFixed(2).split('.')[1]}
            </span>
        </p>
    );
}

// One carousel slide: a bill's revenue card + its compliance card
function BillSlide({ bill }: { bill: BillStat }) {
    const { applicableMembers, fullPaidMembers, partialPaidMembers, unpaidMembers } = bill.compliance;
    const share = (n: number) => applicableMembers > 0 ? (n / applicableMembers) * 100 : 0;
    const exportUrl = (exportType: 'full' | 'partial' | 'none') =>
        `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/export?exportType=${exportType}&paymentType=${encodeURIComponent(bill.itemName)}&academicYear=${encodeURIComponent(bill.year)}`;

    return (
        <div className="w-full shrink-0 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-md bg-navy-950 p-7">
                <p className="text-ink-inverse-faint text-[11.5px] uppercase tracking-wider font-bold">{bill.itemName} Revenue</p>
                <RevenueFigure amount={bill.revenue} />
                <div className="mt-5 pt-4 border-t border-navy-800 flex gap-7 text-[13px]">
                    <div><span className="text-ink-inverse-faint">This month </span><b className="text-ink-inverse">GH&#8373;{bill.revenueThisMonth.toLocaleString()}</b></div>
                    {bill.amount !== null && (
                        <div><span className="text-ink-inverse-faint">Billed </span><b className="text-ink-inverse">GH&#8373;{bill.amount.toLocaleString()}/member</b></div>
                    )}
                    {bill.levels.length > 0 && (
                        <div><span className="text-ink-inverse-faint">Levels </span><b className="text-ink-inverse">{bill.levels.join(', ')}</b></div>
                    )}
                </div>
            </div>

            <div className="rounded-md bg-card border border-line p-6">
                <p className="text-ink-faint text-[11.5px] uppercase tracking-wider font-bold mb-4">
                    {bill.itemName} Compliance &middot; {applicableMembers} members
                </p>
                <div className="flex flex-col gap-3">
                    <ComplianceRow
                        label="Full payment" value={fullPaidMembers} percent={share(fullPaidMembers)}
                        barClassName="bg-success"
                        onDownload={() => {
                            toast.success(`Downloading ${bill.itemName} full-payment ledger...`);
                            triggerDownload(exportUrl('full'));
                        }}
                    />
                    <ComplianceRow
                        label="Partial payment" value={partialPaidMembers} percent={share(partialPaidMembers)}
                        barClassName="bg-amber-accent"
                        onDownload={() => {
                            toast.success(`Downloading ${bill.itemName} partial-payment list...`);
                            triggerDownload(exportUrl('partial'));
                        }}
                    />
                    <ComplianceRow
                        label="No payment" value={unpaidMembers} percent={share(unpaidMembers)}
                        barClassName="bg-danger"
                        onDownload={() => {
                            toast.success(`Downloading ${bill.itemName} unpaid list...`);
                            triggerDownload(exportUrl('none'));
                        }}
                    />
                </div>
            </div>
        </div>
    );
}

// StatCard Sub-Component
function StatCard({ title, value, subtitle, onDownload }: { title: string; value: number | string; subtitle: string; onDownload?: () => void; }) {
    const display = typeof value === 'number' ? (value < 100 ? String(value).padStart(2, '0') : value.toLocaleString()) : value;
    return (
        <div className="bg-card p-5 transition-colors group">
            <div className="flex justify-between items-start">
                <p className="text-[11.5px] font-bold text-ink-faint uppercase tracking-wider">{title}</p>
                {onDownload && (
                    <button onClick={onDownload} className="text-ink-faint hover:text-ink transition-colors p-1 -m-1 rounded-md hover:bg-panel-alt" title="Download Data">
                        <FontAwesomeIcon icon={faDownload} className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>
            <p className="font-display mt-1.5 text-[34px] leading-tight font-bold text-ink">{display}</p>
            <p className="mt-1 text-xs text-ink-muted leading-relaxed">{subtitle}</p>
        </div>
    );
}

// Dues compliance progress row
function ComplianceRow({ label, value, percent, barClassName, onDownload }: { label: string; value: number; percent: number; barClassName: string; onDownload?: () => void; }) {
    return (
        <div className="group">
            <div className="flex justify-between items-center text-[13px] text-ink mb-1">
                <span>{label}</span>
                <span className="flex items-center gap-2">
                    <b>{value}</b>
                    {onDownload && (
                        <button onClick={onDownload} className="text-ink-faint hover:text-ink transition-colors" title="Download Record">
                            <FontAwesomeIcon icon={faDownload} className="w-3 h-3" />
                        </button>
                    )}
                </span>
            </div>
            <div className="h-2 bg-panel-alt rounded overflow-hidden">
                <div className={`h-full rounded ${barClassName}`} style={{ width: `${percent}%` }} />
            </div>
        </div>
    );
}