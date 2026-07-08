'use client';

import React, {useEffect, useState, useCallback, useMemo} from 'react';
import {toast} from 'sonner';
import axios from 'axios';
import {motion, AnimatePresence} from 'framer-motion';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {
    faPlus, faTrash, faInfoCircle, faEdit,
    faCalendarAlt, faTag, faLock,
    faCoins, faClock, faCircleNotch, faTimes, faFileInvoiceDollar, faSearch
} from '@fortawesome/free-solid-svg-icons';
import {duesApi} from './services/duesApi';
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
export interface DuesConfig {
    id: string;
    year: string;
    itemName: string;
    amount: number;
    isActive: boolean;
    createdAt: string;
}

export type GroupedConfigs = Record<string, DuesConfig[]>;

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
    const [formData, setFormData] = useState({itemName: '', amount: ''});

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
            setActiveSession(activeYearData.userName || 'None Active');
        } catch {
            toast.error('Sync failed. Please check your connection.');
        } finally {
            setLoading(false);
        }
    }, [searchQuery, yearFilter]);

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
        setFormData({itemName: '', amount: ''});
        setIsFormOpen(true);
    };

    const openEditModal = (config: DuesConfig) => {
        if (!config.isActive) return; // Guard
        setIsEditMode(true);
        setOriginalItemName(config.itemName);
        setFormData({itemName: config.itemName, amount: config.amount.toString()});
        setSelectedConfig(config);
        setIsFormOpen(true);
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
        const request = isEditMode && selectedConfig
            ? duesApi.update(selectedConfig.year, originalItemName, {
                itemName: formData.itemName,
                amount: parseFloat(formData.amount)
            })
            : duesApi.create({
                itemName: formData.itemName,
                amount: parseFloat(formData.amount)
            });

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
            <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-50">
                <FontAwesomeIcon icon={faCircleNotch} spin className="text-indigo-600 text-4xl mb-4"/>
                <span className="text-slate-400 font-bold tracking-widest text-[10px] uppercase text-center">
                    Syncing Financial Records...
                </span>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900 relative overflow-hidden font-sans pb-20">
            {/* Background Decorations */}
            <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
                <div className="absolute top-[-5%] right-[-2%] w-100 h-100 bg-indigo-100/40 blur-[100px] rounded-full"/>
                <div className="absolute bottom-[-5%] left-[-2%] w-100 h-100 bg-sky-100/40 blur-[100px] rounded-full"/>
            </div>

            <div className="relative z-10 max-w-5xl mx-auto px-6 py-10">
                {/* Header */}
                <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-10 gap-6">
                    <motion.div initial={{opacity: 0, x: -10}} animate={{opacity: 1, x: 0}}>
                        <div className="flex items-center gap-2.5 mb-1">
                            <div
                                className="bg-indigo-600 h-9 w-9 rounded-lg text-white flex items-center justify-center shadow-md">
                                <FontAwesomeIcon icon={faFileInvoiceDollar} size="sm"/>
                            </div>
                            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Billing Configuration</h1>
                        </div>
                        <div
                            className="flex items-center gap-2 mt-2 bg-white/60 border border-slate-200 py-1 px-3 rounded-full w-fit">
                            <span className="text-[9px] uppercase font-black tracking-widest text-slate-400">Current Session:</span>
                            <span className="text-[11px] font-bold text-slate-700">{activeSession}</span>
                        </div>
                    </motion.div>

                    <motion.button
                        whileHover={{scale: 1.02}}
                        whileTap={{scale: 0.98}}
                        onClick={openCreateModal}
                        className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold text-xs uppercase tracking-widest shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all"
                    >
                        <FontAwesomeIcon icon={faPlus} className="mr-2"/>
                        Add New Bill Item
                    </motion.button>
                </header>

                {/* Filters */}
                <div
                    className="flex flex-wrap gap-4 mb-8 bg-white/80 backdrop-blur-sm p-4 rounded-2xl border border-slate-100 shadow-sm">
                    <div className="flex-1 min-w-60 relative">
                        <FontAwesomeIcon icon={faSearch}
                                         className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300"/>
                        <input
                            type="text"
                            placeholder="Search bill items (e.g. Dues, Shirt...)"
                            className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm font-medium"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <select
                        className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm font-bold text-slate-600"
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
                    className="space-y-10 border border-slate-200/80 rounded-2xl shadow-sm animate-in fade-in duration-500"
                    style={{animationDelay: '75ms'}}>
                    {Object.entries(filteredAndGroupedConfigs).length > 0 ? (
                        Object.entries(filteredAndGroupedConfigs).map(([year, items], index) => (
                            <motion.div
                                key={year}
                                initial={{opacity: 0, y: 15}}
                                animate={{opacity: 1, y: 0}}
                                transition={{delay: index * 0.05}}
                                className={`bg-white/80 backdrop-blur-md border border-white rounded-3xl shadow-xl shadow-slate-200/40 overflow-hidden ${!items[0].isActive ? 'grayscale-[0.4] opacity-90' : ''}`}
                            >
                                {/* Group Header */}
                                <div
                                    className="px-6 py-4 border-b border-slate-50 flex justify-between items-center bg-slate-100">
                                    <div className="flex items-center gap-3">
                                        <div
                                            className={`h-10 w-10 rounded-xl flex items-center justify-center ${items[0].isActive ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                                            <FontAwesomeIcon icon={items[0].isActive ? faCalendarAlt : faLock}/>
                                        </div>
                                        <div>
                                            <h2 className="text-lg font-black text-slate-800">{year}</h2>
                                            {!items[0].isActive &&
                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">Archived
                                                    / Read-Only</p>}
                                        </div>
                                    </div>

                                    {items[0].isActive ? (
                                        <div
                                            className="px-3 py-1 bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-lg text-[9px] font-black tracking-widest flex items-center gap-1.5">
                                            <div className="h-1 w-1 bg-emerald-500 rounded-full animate-pulse"/>
                                            ACTIVE SESSION
                                        </div>
                                    ) : (
                                        <div
                                            className="px-3 py-1 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg text-[9px] font-black tracking-widest">
                                            LOCKED
                                        </div>
                                    )}
                                </div>

                                {/* Table */}
                                <div className="overflow-x-auto">
                                    <table className="w-full">
                                        <thead>
                                        <tr className="text-slate-400 text-[10px] uppercase font-black tracking-[0.15em] border-b border-slate-200">
                                            <th className="px-6 py-4 text-left">Bill Item</th>
                                            <th className="px-6 py-4 text-right pr-28">Set Amount <br/>(GH¢)</th>
                                            <th className="px-6 py-4 text-right">Actions</th>
                                        </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-200">
                                            {items.map((item) => (
                                            <tr key={item.id}
                                                className={`group transition-colors ${item.isActive ? 'hover:bg-indigo-50/30' : 'bg-slate-50/20'}`}>
                                                <td className="px-6 py-4">
                                                        <span
                                                            className={`text-sm font-bold ${item.isActive ? 'text-slate-700' : 'text-slate-500'}`}>
                                                            {item.itemName}
                                                        </span>
                                                </td>
                                                    <td className="px-6 py-4 text-right pr-28">
                                                        <span className={`font-mono text-xs font-black ${item.isActive ? 'text-indigo-600' : 'text-slate-400'}`}>
                                                            {new Intl.NumberFormat('en-GH', {
                                                                minimumFractionDigits: 2,
                                                                maximumFractionDigits: 2
                                                            }).format(item.amount)}
                                                        </span>
                                                    </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex justify-end gap-1.5">
                                                        <ActionBtn
                                                            icon={faInfoCircle}
                                                            color="text-slate-400 hover:text-blue-500"
                                                            onClick={() => {
                                                                setSelectedConfig(item);
                                                                setIsDetailsOpen(true);
                                                            }}
                                                        />
                                                        <ActionBtn
                                                            icon={faEdit}
                                                            disabled={!item.isActive}
                                                            color="text-slate-400 hover:text-amber-500"
                                                            onClick={() => openEditModal(item)}
                                                        />
                                                        <ActionBtn
                                                            icon={faTrash}
                                                            disabled={!item.isActive}
                                                            color="text-slate-400 hover:text-red-500"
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
                        <div className="py-20 text-center bg-white rounded-4xl border border-dashed border-slate-200">
                            <FontAwesomeIcon icon={faSearch} className="text-slate-200 text-4xl mb-4"/>
                            <p className="text-slate-400 font-bold text-sm">No billing configurations found.</p>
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
                                className="h-10 w-10 bg-indigo-600 text-white flex items-center justify-center rounded-xl shadow-md">
                                <FontAwesomeIcon icon={isEditMode ? faEdit : faPlus} size="sm"/>
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-slate-900">{isEditMode ? 'Modify Bill Item' : 'Create New Bill'}</h3>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Financial
                                    Policy Setup</p>
                            </div>
                        </div>

                        {/* Lock Indicator */}
                        <div
                            className="mb-6 p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div
                                    className="h-8 w-8 bg-white rounded-lg flex items-center justify-center text-indigo-600 shadow-sm">
                                    <FontAwesomeIcon icon={faCalendarAlt} size="sm"/>
                                </div>
                                <div>
                                    <p className="text-[10px] font-black uppercase text-indigo-400 tracking-widest leading-none mb-1">Target
                                        Academic Session</p>
                                    <p className="text-sm font-black text-slate-800">
                                        {isEditMode ? selectedConfig?.year : activeSession}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase text-slate-400 ml-1">Item
                                    Description</label>
                                <div className="relative">
                                    <FontAwesomeIcon icon={faTag}
                                                     className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 text-xs"/>
                                    <input
                                        required
                                        autoFocus
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-3.5 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all outline-none text-sm font-bold"
                                        placeholder="e.g. Annual Dues"
                                        value={formData.itemName}
                                        onChange={e => setFormData({...formData, itemName: e.target.value})}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase text-slate-400 ml-1">Bill Amount
                                    (GHS)</label>
                                <div className="relative">
                                    <FontAwesomeIcon icon={faCoins}
                                                     className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 text-xs"/>
                                    <input
                                        required
                                        type="number"
                                        step="0.01"
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-3.5 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all outline-none text-sm font-mono font-black"
                                        placeholder="0.00"
                                        value={formData.amount}
                                        onChange={e => setFormData({...formData, amount: e.target.value})}
                                    />
                                </div>
                            </div>

                            <div className="pt-2">
                                <button
                                    type="submit"
                                    className="w-full py-4 bg-indigo-600 text-white rounded-xl font-black text-[12px] uppercase tracking-widest hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 active:scale-95"
                                >
                                    {isEditMode ? 'Authorize Update' : 'Generate Bill Item'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsFormOpen(false)}
                                    className="w-full mt-2 py-2 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-colors"
                                >
                                    Discard Changes
                                </button>
                            </div>
                        </form>
                    </ModalWrapper>
                )}

                {isDetailsOpen && selectedConfig && (
                    <ModalWrapper onClose={() => setIsDetailsOpen(false)}>
                        <h3 className="text-xl font-black text-slate-900 mb-6 tracking-tight">Configuration
                            Metadata</h3>
                        <div className="space-y-3">
                            <DetailItem icon={faTag} label="Description" value={selectedConfig.itemName}
                                        color="text-indigo-600"/>
                            <DetailItem icon={faCoins} label="Current Valuation"
                                        value={`GHS ${selectedConfig.amount.toFixed(2)}`}/>
                            <DetailItem icon={faCalendarAlt} label="Assigned Session" value={selectedConfig.year}/>
                            <DetailItem icon={faClock} label="System Timestamp"
                                        value={new Date(selectedConfig.createdAt).toLocaleString()}/>
                            <DetailItem
                                icon={selectedConfig.isActive ? faCheckCircle : faLock}
                                label="Status"
                                value={selectedConfig.isActive ? 'Active & Editable' : 'Locked (Historical)'}
                                color={selectedConfig.isActive ? 'text-emerald-600' : 'text-slate-400'}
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
        className={`h-8 w-8 rounded-lg transition-all flex items-center justify-center text-xs 
            ${disabled
            ? 'opacity-20 cursor-not-allowed text-slate-300'
            : `hover:bg-white hover:shadow-sm ${color}`
        }`}
    >
        <FontAwesomeIcon icon={icon}/>
    </button>
);

const DetailItem = ({icon, label, value, color}: DetailItemProps) => (
    <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100/50">
        <div className="h-9 w-9 rounded-xl bg-white flex items-center justify-center text-slate-300 text-xs shadow-sm">
            <FontAwesomeIcon icon={icon}/>
        </div>
        <div>
            <p className="text-[8px] font-black uppercase text-slate-400 tracking-widest leading-none mb-1">{label}</p>
            <p className={`text-xs font-black ${color || 'text-slate-700'}`}>{value}</p>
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
            className="bg-white border border-white p-8 rounded-[2.5rem] w-full max-w-sm shadow-2xl relative"
        >
            <button onClick={onClose}
                    className="absolute top-8 right-8 text-slate-300 hover:text-slate-900 transition-colors">
                <FontAwesomeIcon icon={faTimes}/>
            </button>
            {children}
        </motion.div>
    </motion.div>
);

// Fallback Icon
const faCheckCircle: IconLookup = {prefix: 'fas', iconName: 'check-circle'};

export default DuesConfigDashboard;