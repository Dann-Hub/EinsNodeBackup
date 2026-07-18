'use client';

import React, {useEffect, useState, useCallback, useMemo} from 'react';
import {toast} from 'sonner';
import axios from 'axios';
import {motion, AnimatePresence} from 'framer-motion';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {
    faPlus, faTrash, faInfoCircle, faEdit,
    faCalendarAlt, faTag, faLock,
    faCoins, faClock, faCircleNotch, faTimes, faSearch,
    faLayerGroup, faUniversity
} from '@fortawesome/free-solid-svg-icons';
import {duesApi} from './services/duesApi';
import {calculateMemberFeeSplit, NETWORK_RATE} from '@/utils/fees';
import {IconProp, IconLookup} from '@fortawesome/fontawesome-svg-core';
import {ReactNode} from 'react';

interface ActionBtnProps {
    icon: IconProp;      // The official type expected by FontAwesome
    color?: string;      // Optional string for Tailwind classes (e.g., 'text-red-500')
    onClick: () => void; // Standard click handler function
    disabled?: boolean;  // Optional boolean flag
}

interface DetailItemProps {
    icon: IconProp;
    label: string;
    value: ReactNode; // ReactNode allows strings, numbers, or even other JSX elements
    color?: string;   // Optional since you have a fallback 'text-slate-700'
}

interface ModalWrapperProps {
    children: ReactNode; // Standard type for React children
    onClose: () => void; // Standard click handler function
}

// Types
export interface PaymentAccountOption {
    id: string;
    businessName: string;
    bankName: string;
    accountNumber?: string;
    percentageCharge?: number; // platform commission %, drives the fee preview
}

export type FeeBearer = 'ASSOCIATION' | 'MEMBER';

// One account's slice of a multi-account bill; sharePercent is its % of the
// association's net.
export interface BillSplitEntry {
    id?: string;
    sharePercent: number;
    paymentAccount: PaymentAccountOption;
}

export interface DuesConfig {
    id: string;
    year: string;
    itemName: string;
    amount: number;
    isActive: boolean;
    createdAt: string;
    levels: string[]; // empty = applies to every level
    paymentAccountId: string | null;
    paymentAccount?: PaymentAccountOption | null;
    feeBearer: FeeBearer;
    // Backend-computed payer-facing price: equals amount, or the grossed-up
    // total when the member bears the fees.
    payableAmount?: number | null;
    // Present (2+ entries) on bills that split across multiple accounts.
    splitAccounts?: BillSplitEntry[];
}

// A blank row for the split editor.
const emptySplitRow = () => ({paymentAccountId: '', sharePercent: ''});

export type GroupedConfigs = Record<string, DuesConfig[]>;

// Mirrors the academic-level options on the member forms
const LEVEL_OPTIONS = ['100', '200', '300', '400', '500'];

const DuesConfigDashboard = () => {
    const [configs, setConfigs] = useState<DuesConfig[]>([]);
    const [activeSession, setActiveSession] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(true);

    // Modal States
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);
    const [selectedConfig, setSelectedConfig] = useState<DuesConfig | null>(null);

    // Form States
    const [isEditMode, setIsEditMode] = useState(false);
    const [originalItemName, setOriginalItemName] = useState('');
    const [formData, setFormData] = useState({
        itemName: '',
        amount: '',
        paymentAccountId: '',
        levels: [] as string[],
        feeBearer: 'ASSOCIATION' as FeeBearer,
    });
    // Multi-account settlement editor: rows of {account, share %}.
    const [splitMode, setSplitMode] = useState(false);
    const [splitRows, setSplitRows] = useState<{paymentAccountId: string; sharePercent: string}[]>([]);

    // Collection-account choices for the form select
    const [accounts, setAccounts] = useState<PaymentAccountOption[]>([]);

    // Filter States
    const [searchQuery, setSearchQuery] = useState('');
    const [yearFilter, setYearFilter] = useState('');

    const loadData = useCallback(async () => {
        try {
            setLoading(true);
            const [configsData, activeYearData] = await Promise.all([
                duesApi.findAll({search: searchQuery, year: yearFilter}),
                duesApi.getActiveYear()
            ]);
            setConfigs(configsData);
            setActiveSession(activeYearData.name || 'None Active');
        } catch {
            toast.error('Sync failed. Please check your connection.');
        } finally {
            setLoading(false);
        }
    }, [searchQuery, yearFilter]);

    useEffect(() => {
        // Accounts change rarely; one fetch per visit is enough. On failure the
        // list stays empty and the form points the admin at Payment Accounts.
        duesApi.getPaymentAccountOptions()
            .then((data: PaymentAccountOption[]) => setAccounts(data))
            .catch(() => setAccounts([]));
    }, []);

    useEffect(() => {
        // Wait 300ms before fetching
        const delayTimer = setTimeout(() => {
            void loadData();
        }, 300);

        // If loadData changes (e.g., user types another letter) before 300ms is up,
        // React runs this cleanup function, cancelling the previous timer.
        return () => clearTimeout(delayTimer);
    }, [loadData]);

    // Handlers
    const openCreateModal = () => {
        if (activeSession === 'None Active') {
            toast.error("Cannot create dues. No active academic year found.");
            return;
        }
        setIsEditMode(false);
        setFormData({itemName: '', amount: '', paymentAccountId: '', levels: [], feeBearer: 'ASSOCIATION'});
        setSplitMode(false);
        setSplitRows([emptySplitRow(), emptySplitRow()]);
        setIsFormOpen(true);
    };

    const openEditModal = (config: DuesConfig) => {
        if (!config.isActive) return; // Guard
        setIsEditMode(true);
        setOriginalItemName(config.itemName);
        setFormData({
            itemName: config.itemName,
            amount: config.amount.toString(),
            paymentAccountId: config.paymentAccountId || '',
            levels: config.levels || [],
            feeBearer: config.feeBearer || 'ASSOCIATION',
        });
        const existingSplit = config.splitAccounts ?? [];
        setSplitMode(existingSplit.length >= 2);
        setSplitRows(
            existingSplit.length >= 2
                ? existingSplit.map(s => ({paymentAccountId: s.paymentAccount.id, sharePercent: String(s.sharePercent)}))
                : [emptySplitRow(), emptySplitRow()],
        );
        setSelectedConfig(config);
        setIsFormOpen(true);
    };

    const toggleLevel = (level: string) => {
        setFormData(prev => ({
            ...prev,
            levels: prev.levels.includes(level)
                ? prev.levels.filter(l => l !== level)
                : [...prev.levels, level].sort(),
        }));
    };

    const handleDelete = async (year: string, itemName: string) => {
        if (!window.confirm(`Are you sure you want to delete "${itemName}"? This cannot be undone.`)) return;

        try {
            await duesApi.remove(year, itemName);
            toast.success('Configuration deleted');
            void loadData();
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                // TypeScript now knows 'err' is an AxiosError
                toast.error(err.response?.data?.message || 'Delete failed');
            } else {
                // Fallback for non-Axios errors (e.g., network failures, syntax errors)
                toast.error('Delete failed');
            }
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        let splitAccounts: {paymentAccountId: string; sharePercent: number}[] | null | undefined;
        let primaryAccountId = formData.paymentAccountId;
        if (splitMode) {
            const rows = splitRows
                .filter(r => r.paymentAccountId)
                .map(r => ({paymentAccountId: r.paymentAccountId, sharePercent: parseFloat(r.sharePercent) || 0}));
            if (rows.length < 2) {
                toast.error('A split bill needs at least two receiving accounts.');
                return;
            }
            if (new Set(rows.map(r => r.paymentAccountId)).size !== rows.length) {
                toast.error('Each account may appear only once in the split.');
                return;
            }
            const shareSum = rows.reduce((sum, r) => sum + r.sharePercent, 0);
            if (Math.abs(shareSum - 100) > 0.01) {
                toast.error(`Split shares must add up to 100% — currently ${shareSum.toFixed(2)}%.`);
                return;
            }
            splitAccounts = rows;
            primaryAccountId = rows[0].paymentAccountId;
        } else if (isEditMode) {
            // Explicit null clears a previous split back to single-account.
            splitAccounts = null;
        }

        const payload = {
            itemName: formData.itemName,
            amount: parseFloat(formData.amount),
            levels: formData.levels,
            paymentAccountId: primaryAccountId,
            feeBearer: formData.feeBearer,
            splitAccounts,
        };

        const request = isEditMode && selectedConfig
            ? duesApi.update(selectedConfig.year, originalItemName, payload)
            : duesApi.create(payload);

        toast.promise(request, {
            loading: isEditMode ? 'Updating policy...' : 'Creating policy...',
            success: () => {
                setIsFormOpen(false);
                void loadData();
                return isEditMode ? 'Policy Updated' : 'Policy Created';
            },
            error: (err) => err.response?.data?.message || 'Transaction failed',
        });
    };

    // Derived State: Filtering & Grouping
    const filteredAndGroupedConfigs = useMemo(() => {
        let filtered = configs;

        if (searchQuery) {
            filtered = filtered.filter(c =>
                c.itemName.toLowerCase().includes(searchQuery.toLowerCase())
            );
        }

        if (yearFilter) {
            filtered = filtered.filter(c => c.year === yearFilter);
        }

        return filtered.reduce((acc: GroupedConfigs, curr: DuesConfig) => {
            if (!acc[curr.year]) acc[curr.year] = [];
            acc[curr.year].push(curr);
            return acc;
        }, {});
    }, [configs, searchQuery, yearFilter]);

    if (loading && configs.length === 0) {
        return (
            <div className="py-20 w-full flex flex-col items-center justify-center">
                <FontAwesomeIcon icon={faCircleNotch} spin className="text-amber-accent text-4xl mb-4"/>
                <span className="text-ink-muted font-bold tracking-widest text-[10px] uppercase text-center">
                    Syncing Financial Records...
                </span>
            </div>
        );
    }

    return (
        <div className="text-ink">
            <div>
                {/* Header */}
                <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                    <motion.div initial={{opacity: 0, x: -10}} animate={{opacity: 1, x: 0}}>
                        <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Bill Management</h1>
                        <div
                            className="flex items-center gap-2 mt-2 bg-card border border-line py-1 px-3 rounded-full w-fit">
                            <span className="text-[9px] uppercase font-bold tracking-widest text-ink-faint">Current Session:</span>
                            <span className="text-[11px] font-bold text-ink">{activeSession}</span>
                        </div>
                    </motion.div>

                    <motion.button
                        whileHover={{scale: 1.02}}
                        whileTap={{scale: 0.98}}
                        onClick={openCreateModal}
                        className="px-6 py-2.5 bg-navy-950 text-ink-inverse rounded-md font-bold text-sm hover:bg-navy-900 transition-all"
                    >
                        <FontAwesomeIcon icon={faPlus} className="mr-2"/>
                        Add New Bill Item
                    </motion.button>
                </header>

                {/* Filters */}
                <div
                    className="flex flex-wrap gap-4 mb-5 bg-card p-5 rounded-md border border-line">
                    <div className="flex-1 min-w-60 relative">
                        <FontAwesomeIcon icon={faSearch}
                                         className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint"/>
                        <input
                            type="text"
                            placeholder="Search bill items (e.g. Dues, Shirt...)"
                            className="w-full pl-11 pr-4 py-2.5 bg-panel border border-line rounded-md outline-none focus:border-navy-900 transition-all text-sm font-medium"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <select
                        className="px-4 py-2.5 bg-panel border border-line rounded-md outline-none focus:border-navy-900 text-sm font-semibold text-ink-muted"
                        value={yearFilter}
                        onChange={(e) => setYearFilter(e.target.value)}
                    >
                        <option value="">All Academic Years</option>
                        {Array.from(new Set(configs.map(c => c.year))).map(y => (
                            <option key={y} value={y}>{y}</option>
                        ))}
                    </select>
                </div>

                {/* List View */}
                <div
                    className="space-y-6 animate-in fade-in duration-500"
                    style={{animationDelay: '75ms'}}>
                    {Object.entries(filteredAndGroupedConfigs).length > 0 ? (
                        Object.entries(filteredAndGroupedConfigs).map(([year, items], index) => (
                            <motion.div
                                key={year}
                                initial={{opacity: 0, y: 15}}
                                animate={{opacity: 1, y: 0}}
                                transition={{delay: index * 0.05}}
                                className={`bg-card border border-line rounded-md overflow-hidden ${!items[0].isActive ? 'opacity-80' : ''}`}
                            >
                                {/* Group Header */}
                                <div
                                    className="px-6 py-4 border-b border-line-soft flex justify-between items-center bg-panel-alt">
                                    <div className="flex items-center gap-3">
                                        <div
                                            className={`h-10 w-10 rounded-md flex items-center justify-center ${items[0].isActive ? 'bg-navy-950 text-amber-accent' : 'bg-line-soft text-ink-faint'}`}>
                                            <FontAwesomeIcon icon={items[0].isActive ? faCalendarAlt : faLock}/>
                                        </div>
                                        <div>
                                            <h2 className="font-display text-lg font-bold text-ink">{year}</h2>
                                            {!items[0].isActive &&
                                                <p className="text-[9px] font-bold text-ink-faint uppercase tracking-tighter">Archived
                                                    / Read-Only</p>}
                                        </div>
                                    </div>

                                    {items[0].isActive ? (
                                        <div
                                            className="px-3 py-1 bg-badge-green-bg text-badge-green-text rounded text-[9px] font-bold tracking-widest flex items-center gap-1.5">
                                            <div className="h-1 w-1 bg-success rounded-full animate-pulse"/>
                                            ACTIVE SESSION
                                        </div>
                                    ) : (
                                        <div
                                            className="px-3 py-1 bg-panel-alt text-ink-muted border border-line rounded text-[9px] font-bold tracking-widest">
                                            LOCKED
                                        </div>
                                    )}
                                </div>

                                {/* Table */}
                                <div className="overflow-x-auto">
                                    <table className="w-full">
                                        <thead>
                                        <tr className="text-ink-faint text-[11px] uppercase font-bold tracking-wider border-b border-line-soft">
                                            <th className="px-6 py-3.5 text-left">Bill Item</th>
                                            <th className="px-6 py-3.5 text-right pr-28">Set Amount <br/>(GH¢)</th>
                                            <th className="px-6 py-3.5 text-right">Actions</th>
                                        </tr>
                                        </thead>
                                        <tbody className="divide-y divide-line-soft">
                                            {items.map((item) => (
                                            <tr key={item.id}
                                                className={`group transition-colors ${item.isActive ? 'hover:bg-panel-alt/60' : 'bg-panel/40'}`}>
                                                <td className="px-6 py-4">
                                                        <span
                                                            className={`text-sm font-semibold ${item.isActive ? 'text-ink' : 'text-ink-muted'}`}>
                                                            {item.itemName}
                                                        </span>
                                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[10px] font-bold text-ink-faint">
                                                            <span>
                                                                <FontAwesomeIcon icon={faLayerGroup} className="mr-1"/>
                                                                {item.levels?.length ? `Level ${item.levels.join(', ')}` : 'All levels'}
                                                            </span>
                                                            {(item.splitAccounts?.length ?? 0) >= 2 ? (
                                                                <span>
                                                                    <FontAwesomeIcon icon={faUniversity} className="mr-1"/>
                                                                    Split across {item.splitAccounts!.length} accounts
                                                                </span>
                                                            ) : item.paymentAccount && (
                                                                <span>
                                                                    <FontAwesomeIcon icon={faUniversity} className="mr-1"/>
                                                                    {item.paymentAccount.businessName}
                                                                </span>
                                                            )}
                                                        </div>
                                                </td>
                                                    <td className="px-6 py-4 text-right pr-28">
                                                        <span className={`font-display text-[15px] font-bold ${item.isActive ? 'text-ink' : 'text-ink-faint'}`}>
                                                            {new Intl.NumberFormat('en-GH', {
                                                                minimumFractionDigits: 2,
                                                                maximumFractionDigits: 2
                                                            }).format(item.amount)}
                                                        </span>
                                                        {item.feeBearer === 'MEMBER' && item.payableAmount != null && item.payableAmount !== item.amount && (
                                                            <div className="text-[10px] font-bold text-amber-700 mt-0.5">
                                                                Student pays {new Intl.NumberFormat('en-GH', {
                                                                    minimumFractionDigits: 2,
                                                                    maximumFractionDigits: 2
                                                                }).format(item.payableAmount)} (fees added)
                                                            </div>
                                                        )}
                                                    </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex justify-end gap-1.5">
                                                        <ActionBtn
                                                            icon={faInfoCircle}
                                                            color="text-ink-faint hover:text-ink"
                                                            onClick={() => {
                                                                setSelectedConfig(item);
                                                                setIsDetailsOpen(true);
                                                            }}
                                                        />
                                                        <ActionBtn
                                                            icon={faEdit}
                                                            disabled={!item.isActive}
                                                            color="text-ink-faint hover:text-ink"
                                                            onClick={() => openEditModal(item)}
                                                        />
                                                        <ActionBtn
                                                            icon={faTrash}
                                                            disabled={!item.isActive}
                                                            color="text-ink-faint hover:text-danger"
                                                            onClick={() => handleDelete(year, item.itemName)}
                                                        />
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                        </tbody>
                                    </table>
                                </div>
                            </motion.div>
                        ))
                    ) : (
                        <div className="py-20 text-center bg-card rounded-md border border-dashed border-line">
                            <FontAwesomeIcon icon={faSearch} className="text-ink-faint/30 text-4xl mb-4"/>
                            <p className="text-ink-muted font-bold text-sm">No billing configurations found.</p>
                        </div>
                    )}
                </div>
            </div>

            {/* MODALS */}
            <AnimatePresence>
                {isFormOpen && (
                    <ModalWrapper onClose={() => setIsFormOpen(false)}>
                        <div className="flex items-center gap-3 mb-6">
                            <div
                                className="h-10 w-10 bg-navy-950 text-amber-accent flex items-center justify-center rounded-md">
                                <FontAwesomeIcon icon={isEditMode ? faEdit : faPlus} size="sm"/>
                            </div>
                            <div>
                                <h3 className="font-display text-xl font-bold text-ink">{isEditMode ? 'Modify Bill Item' : 'Create New Bill'}</h3>
                                <p className="text-[10px] font-bold text-ink-faint uppercase tracking-widest">Financial
                                    Policy Setup</p>
                            </div>
                        </div>

                        {/* Lock Indicator */}
                        <div
                            className="mb-6 p-4 bg-panel border border-line rounded-md flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div
                                    className="h-8 w-8 bg-card border border-line rounded-md flex items-center justify-center text-ink-muted">
                                    <FontAwesomeIcon icon={faCalendarAlt} size="sm"/>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-ink-faint tracking-widest leading-none mb-1">Target
                                        Academic Session</p>
                                    <p className="text-sm font-bold text-ink">
                                        {isEditMode ? selectedConfig?.year : activeSession}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">Item
                                    Description</label>
                                <div className="relative">
                                    <FontAwesomeIcon icon={faTag}
                                                     className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint text-xs"/>
                                    <input
                                        required
                                        autoFocus
                                        className="w-full bg-panel border border-line rounded-md pl-10 pr-4 py-3.5 focus:border-navy-900 transition-all outline-none text-sm font-semibold"
                                        placeholder="e.g. Annual Dues"
                                        value={formData.itemName}
                                        onChange={e => setFormData({...formData, itemName: e.target.value})}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">Bill Amount
                                    (GHS)</label>
                                <div className="relative">
                                    <FontAwesomeIcon icon={faCoins}
                                                     className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint text-xs"/>
                                    <input
                                        required
                                        type="number"
                                        step="0.01"
                                        className="w-full bg-panel border border-line rounded-md pl-10 pr-4 py-3.5 focus:border-navy-900 transition-all outline-none text-sm font-mono font-bold"
                                        placeholder="0.00"
                                        value={formData.amount}
                                        onChange={e => setFormData({...formData, amount: e.target.value})}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between ml-1">
                                    <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider">
                                        {splitMode ? 'Receiving Accounts (Split)' : 'Collection Account'}
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setSplitMode(!splitMode)}
                                        className="text-[10px] font-bold uppercase tracking-wider text-navy-900 hover:underline"
                                    >
                                        {splitMode ? 'Use a single account' : 'Split across accounts'}
                                    </button>
                                </div>

                                {!splitMode ? (
                                    <>
                                        <div className="relative">
                                            <FontAwesomeIcon icon={faUniversity}
                                                             className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint text-xs"/>
                                            <select
                                                required
                                                className="w-full bg-panel border border-line rounded-md pl-10 pr-4 py-3.5 focus:border-navy-900 transition-all outline-none text-sm font-semibold appearance-none"
                                                value={formData.paymentAccountId}
                                                onChange={e => setFormData({...formData, paymentAccountId: e.target.value})}
                                            >
                                                <option value="" disabled>Select an account…</option>
                                                {accounts.map(acct => (
                                                    <option key={acct.id} value={acct.id}>
                                                        {acct.businessName} — {acct.bankName}
                                                        {acct.accountNumber ? ` (${acct.accountNumber})` : ''}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <p className="text-[10px] text-ink-faint ml-1">
                                            {accounts.length === 0
                                                ? 'No active payment accounts found — create one under Payment Accounts first.'
                                                : 'Where online payments for this bill settle.'}
                                        </p>
                                    </>
                                ) : (
                                    <div className="space-y-2">
                                        {splitRows.map((row, index) => {
                                            const takenElsewhere = splitRows
                                                .filter((_, i) => i !== index)
                                                .map(r => r.paymentAccountId);
                                            return (
                                                <div key={index} className="flex gap-2 items-center">
                                                    <select
                                                        className="flex-1 min-w-0 bg-panel border border-line rounded-md px-3 py-3 focus:border-navy-900 transition-all outline-none text-[13px] font-semibold appearance-none"
                                                        value={row.paymentAccountId}
                                                        onChange={e => setSplitRows(rows => rows.map((r, i) => i === index ? {...r, paymentAccountId: e.target.value} : r))}
                                                    >
                                                        <option value="" disabled>Select an account…</option>
                                                        {accounts.filter(a => !takenElsewhere.includes(a.id)).map(acct => (
                                                            <option key={acct.id} value={acct.id}>
                                                                {acct.businessName} — {acct.bankName}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <div className="relative w-24 shrink-0">
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            min="0.01"
                                                            max="100"
                                                            placeholder="%"
                                                            className="w-full bg-panel border border-line rounded-md pl-3 pr-7 py-3 focus:border-navy-900 transition-all outline-none text-[13px] font-mono font-bold text-right"
                                                            value={row.sharePercent}
                                                            onChange={e => setSplitRows(rows => rows.map((r, i) => i === index ? {...r, sharePercent: e.target.value} : r))}
                                                        />
                                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-ink-faint">%</span>
                                                    </div>
                                                    {splitRows.length > 2 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSplitRows(rows => rows.filter((_, i) => i !== index))}
                                                            className="h-8 w-8 shrink-0 rounded-md text-ink-faint hover:text-danger transition-colors"
                                                            aria-label="Remove account"
                                                        >
                                                            <FontAwesomeIcon icon={faTimes} className="text-xs"/>
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                        <div className="flex items-center justify-between">
                                            <button
                                                type="button"
                                                disabled={splitRows.length >= accounts.length}
                                                onClick={() => setSplitRows(rows => [...rows, emptySplitRow()])}
                                                className="text-[10px] font-bold uppercase tracking-wider text-navy-900 hover:underline disabled:opacity-40 disabled:no-underline"
                                            >
                                                <FontAwesomeIcon icon={faPlus} className="mr-1"/> Add account
                                            </button>
                                            {(() => {
                                                const sum = splitRows.reduce((s, r) => s + (parseFloat(r.sharePercent) || 0), 0);
                                                const ok = Math.abs(sum - 100) <= 0.01;
                                                return (
                                                    <span className={`text-[10px] font-bold uppercase tracking-wider ${ok ? 'text-badge-green-text' : 'text-danger'}`}>
                                                        Total: {sum.toFixed(2)}% {ok ? '✓' : '(must be 100%)'}
                                                    </span>
                                                );
                                            })()}
                                        </div>
                                        <p className="text-[10px] text-ink-faint ml-1">
                                            Each account&apos;s percentage of the association&apos;s share. The
                                            charge is divided automatically at payment time.
                                        </p>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">Transaction
                                    Fees Borne By</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {([
                                        {value: 'ASSOCIATION', label: 'Association', hint: 'Fees deducted from amount'},
                                        {value: 'MEMBER', label: 'Student', hint: 'Fees added on top'},
                                    ] as const).map(opt => {
                                        const selected = formData.feeBearer === opt.value;
                                        return (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() => setFormData({...formData, feeBearer: opt.value})}
                                                className={`px-4 py-3 rounded-md border text-left transition-all ${
                                                    selected
                                                        ? 'bg-navy-950 border-navy-950'
                                                        : 'bg-panel border-line hover:border-navy-900'
                                                }`}
                                            >
                                                <span className={`block text-xs font-bold ${selected ? 'text-ink-inverse' : 'text-ink'}`}>
                                                    {opt.label}
                                                </span>
                                                <span className={`block text-[10px] mt-0.5 ${selected ? 'text-ink-inverse-muted' : 'text-ink-faint'}`}>
                                                    {opt.hint}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                                {formData.feeBearer === 'MEMBER' && parseFloat(formData.amount) > 0 && (() => {
                                    // The commission rate lives on the account(s): a single
                                    // account's percentageCharge, or the share-weighted
                                    // average across a split. Until the accounts are picked
                                    // a preview would silently change — ask first.
                                    let commissionRate: number | null = null;
                                    if (splitMode) {
                                        const rows = splitRows.filter(r => r.paymentAccountId && (parseFloat(r.sharePercent) || 0) > 0);
                                        const sum = rows.reduce((s, r) => s + (parseFloat(r.sharePercent) || 0), 0);
                                        if (rows.length >= 2 && Math.abs(sum - 100) <= 0.01) {
                                            commissionRate = rows.reduce((s, r) => {
                                                const pct = accounts.find(a => a.id === r.paymentAccountId)?.percentageCharge ?? 0;
                                                return s + ((parseFloat(r.sharePercent) || 0) / 100) * (pct / 100);
                                            }, 0);
                                        }
                                    } else {
                                        const account = accounts.find(a => a.id === formData.paymentAccountId);
                                        if (account) commissionRate = (account.percentageCharge ?? 0) / 100;
                                    }
                                    if (commissionRate === null) {
                                        return (
                                            <p className="mt-1 p-3.5 bg-panel border border-dashed border-line rounded-md text-[11px] text-ink-muted">
                                                {splitMode
                                                    ? 'Complete the split (accounts chosen, shares totalling 100%) to preview the student’s final price.'
                                                    : 'Select a collection account above to preview the student’s final price — the commission rate comes from the account.'}
                                            </p>
                                        );
                                    }
                                    const split = calculateMemberFeeSplit(parseFloat(formData.amount), commissionRate);
                                    return (
                                        <div className="mt-1 p-3.5 bg-panel border border-line rounded-md text-[11px] space-y-1">
                                            <div className="flex justify-between font-bold text-ink">
                                                <span>Student pays</span>
                                                <span className="font-mono">GH¢ {split.buyerTotal.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between text-ink-muted">
                                                <span>Association receives</span>
                                                <span className="font-mono">GH¢ {split.sellerGets.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between text-ink-faint">
                                                <span>Network fee ({(NETWORK_RATE * 100).toFixed(2)}%) + commission</span>
                                                <span className="font-mono">GH¢ {(split.networkFee + split.commission).toFixed(2)}</span>
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold uppercase text-ink-faint tracking-wider ml-1">Applies
                                    to Levels</label>
                                <div className="flex flex-wrap gap-2">
                                    {LEVEL_OPTIONS.map(level => {
                                        const selected = formData.levels.includes(level);
                                        return (
                                            <button
                                                key={level}
                                                type="button"
                                                onClick={() => toggleLevel(level)}
                                                className={`px-4 py-2 rounded-md text-xs font-bold border transition-all ${
                                                    selected
                                                        ? 'bg-navy-950 text-ink-inverse border-navy-950'
                                                        : 'bg-panel text-ink-muted border-line hover:border-navy-900'
                                                }`}
                                            >
                                                {level}
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="text-[10px] text-ink-faint ml-1">
                                    {formData.levels.length === 0
                                        ? 'No level selected — this bill applies to every level.'
                                        : `Billed to Level ${formData.levels.join(', ')} members only.`}
                                </p>
                            </div>

                            <div className="pt-2">
                                <button
                                    type="submit"
                                    className="w-full py-4 bg-navy-950 text-ink-inverse rounded-md font-bold text-[12px] uppercase tracking-widest hover:bg-navy-900 transition-all"
                                >
                                    {isEditMode ? 'Authorize Update' : 'Generate Bill Item'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsFormOpen(false)}
                                    className="w-full mt-2 py-2 text-[10px] font-bold text-ink-faint uppercase tracking-widest hover:text-ink-muted transition-colors"
                                >
                                    Discard Changes
                                </button>
                            </div>
                        </form>
                    </ModalWrapper>
                )}

                {isDetailsOpen && selectedConfig && (
                    <ModalWrapper onClose={() => setIsDetailsOpen(false)}>
                        <h3 className="font-display text-xl font-bold text-ink mb-6 tracking-tight">Configuration
                            Metadata</h3>
                        <div className="space-y-3">
                            <DetailItem icon={faTag} label="Description" value={selectedConfig.itemName}/>
                            <DetailItem icon={faCoins} label="Current Valuation"
                                        value={`GHS ${selectedConfig.amount.toFixed(2)}`}/>
                            <DetailItem icon={faCoins} label="Transaction Fees"
                                        value={selectedConfig.feeBearer === 'MEMBER'
                                            ? `Borne by student — pays GHS ${(selectedConfig.payableAmount ?? selectedConfig.amount).toFixed(2)}`
                                            : 'Borne by association'}/>
                            <DetailItem icon={faCalendarAlt} label="Assigned Session" value={selectedConfig.year}/>
                            <DetailItem icon={faLayerGroup} label="Applies to Levels"
                                        value={selectedConfig.levels?.length ? `Level ${selectedConfig.levels.join(', ')}` : 'All levels'}/>
                            {(selectedConfig.splitAccounts?.length ?? 0) >= 2 ? (
                                <DetailItem icon={faUniversity} label="Receiving Accounts (Split)"
                                            value={selectedConfig.splitAccounts!
                                                .map(s => `${s.paymentAccount.businessName} ${s.sharePercent}%`)
                                                .join(' · ')}/>
                            ) : (
                                <DetailItem icon={faUniversity} label="Collection Account"
                                            value={selectedConfig.paymentAccount
                                                ? `${selectedConfig.paymentAccount.businessName} — ${selectedConfig.paymentAccount.bankName}`
                                                : 'Not set (older bill)'}/>
                            )}
                            <DetailItem icon={faClock} label="System Timestamp"
                                        value={new Date(selectedConfig.createdAt).toLocaleString()}/>
                            <DetailItem
                                icon={selectedConfig.isActive ? faCheckCircle : faLock}
                                label="Status"
                                value={selectedConfig.isActive ? 'Active & Editable' : 'Locked (Historical)'}
                                color={selectedConfig.isActive ? 'text-badge-green-text' : 'text-ink-faint'}
                            />
                        </div>
                    </ModalWrapper>
                )}
            </AnimatePresence>
        </div>
    );
};

// COMPACT HELPER COMPONENTS
const ActionBtn = ({icon, color = '', onClick, disabled = false}: ActionBtnProps) => (
    <button
        disabled={disabled}
        onClick={disabled ? undefined : onClick}
        className={`h-8 w-8 rounded-md transition-all flex items-center justify-center text-xs border border-transparent
            ${disabled
            ? 'opacity-20 cursor-not-allowed text-ink-faint'
            : `hover:border-line ${color}`
        }`}
    >
        <FontAwesomeIcon icon={icon}/>
    </button>
);

const DetailItem = ({icon, label, value, color}: DetailItemProps) => (
    <div className="flex items-center gap-3 p-3.5 rounded-md bg-panel border border-line">
        <div className="h-9 w-9 rounded-md bg-card border border-line flex items-center justify-center text-ink-faint text-xs">
            <FontAwesomeIcon icon={icon}/>
        </div>
        <div>
            <p className="text-[8px] font-bold uppercase text-ink-faint tracking-widest leading-none mb-1">{label}</p>
            <p className={`text-xs font-bold ${color || 'text-ink'}`}>{value}</p>
        </div>
    </div>
);

const ModalWrapper = ({children, onClose}: ModalWrapperProps) => (
    <motion.div
        initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}}
        className="fixed inset-0 z-100 flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-md"
    >
        <motion.div
            initial={{scale: 0.95, opacity: 0, y: 20}}
            animate={{scale: 1, opacity: 1, y: 0}}
            exit={{scale: 0.95, opacity: 0, y: 20}}
            className="bg-card border border-line p-8 rounded-lg w-full max-w-sm shadow-2xl relative"
        >
            <button onClick={onClose}
                    className="absolute top-8 right-8 text-ink-faint hover:text-ink transition-colors">
                <FontAwesomeIcon icon={faTimes}/>
            </button>
            {children}
        </motion.div>
    </motion.div>
);

// Fallback Icon
const faCheckCircle: IconLookup = {prefix: 'fas', iconName: 'check-circle'};

export default DuesConfigDashboard;