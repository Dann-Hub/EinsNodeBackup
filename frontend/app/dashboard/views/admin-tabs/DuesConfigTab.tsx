import React, { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import {
    Plus, Trash2, CheckCircle, Loader2,
    Info, Edit3, Calendar, Tag, DollarSign, Clock
} from 'lucide-react';
import { duesApi } from './services/duesApi';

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
    // 1. States
    const [configs, setConfigs] = useState<DuesConfig[]>([]);
    const [activeSession, setActiveSession] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(true);

    // Modal States
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);
    const [selectedConfig, setSelectedConfig] = useState<DuesConfig | null>(null);

    // Form States
    const [isEditMode, setIsEditMode] = useState(false);
    const [originalItemName, setOriginalItemName] = useState(''); // Needed for composite key update
    const [formData, setFormData] = useState({ itemName: '', amount: '' });

    // 2. Fetching Logic
    const loadData = useCallback(async () => {
        try {
            setLoading(true);
            const [configsData, activeYearData] = await Promise.all([
                duesApi.findAll(),
                duesApi.getActiveYear()
            ]);

            setConfigs(configsData);
            setActiveSession(activeYearData.userName || 'None Active');
        } catch (err: unknown) {
            toast.error('Failed to sync with server');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    // 3. Handlers
    const openCreateModal = () => {
        setIsEditMode(false);
        setFormData({ itemName: '', amount: '' });
        setIsFormOpen(true);
    };

    const openEditModal = (config: DuesConfig) => {
        setIsEditMode(true);
        setOriginalItemName(config.itemName);
        setFormData({ itemName: config.itemName, amount: config.amount.toString() });
        setSelectedConfig(config);
        setIsFormOpen(true);
    };

    const openDetailsModal = (config: DuesConfig) => {
        setSelectedConfig(config);
        setIsDetailsOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const amountNum = parseFloat(formData.amount);

        const request = isEditMode && selectedConfig
            ? duesApi.update(selectedConfig.year, originalItemName, { itemName: formData.itemName, amount: amountNum })
            : duesApi.create({ itemName: formData.itemName, amount: amountNum });

        toast.promise(request, {
            loading: isEditMode ? 'Updating item...' : 'Creating item...',
            success: () => {
                setIsFormOpen(false);
                void loadData();
                return isEditMode ? 'Item updated' : 'Item created';
            },
            error: (err) => err.response?.data?.message || 'Action failed',
        });
    };

    const handleDelete = async (year: string, name: string) => {
        if (!window.confirm(`Are you sure you want to delete ${name}?`)) return;
        try {
            await duesApi.remove(year, name);
            toast.success('Deleted successfully');
            void loadData();
        } catch {
            toast.error('Delete failed');
        }
    };

    const handleActivate = async (year: string) => {
        try {
            await duesApi.activateYear(year);
            toast.success(`Session ${year} is now live`);
            void loadData();
        } catch {
            toast.error('Activation failed');
        }
    };

    // 4. Grouping
    const groupedConfigs: GroupedConfigs = configs.reduce((acc: GroupedConfigs, curr: DuesConfig) => {
        if (!acc[curr.year]) acc[curr.year] = [];
        acc[curr.year].push(curr);
        return acc;
    }, {});

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50">
                <Loader2 className="animate-spin text-blue-600 mb-2" size={40} />
                <p className="text-gray-500 animate-pulse">Synchronizing configurations...</p>
            </div>
        );
    }

    return (
        <div className="p-6 bg-gray-50 min-h-screen font-sans">
            <div className="max-w-6xl mx-auto">

                {/* Header Section */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-4">
                    <div>
                        <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Bills Configuration</h1>
                        <div className="flex items-center gap-2 mt-2">
                            <span className="text-sm font-medium text-gray-500">Current Academic Year:</span>
                            <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-bold uppercase tracking-wider">
                                {activeSession}
                            </span>
                        </div>
                    </div>
                    <button
                        onClick={openCreateModal}
                        className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 transition-all shadow-lg shadow-blue-200 active:scale-95"
                    >
                        <Plus size={20} strokeWidth={2.5} />
                        <span className="font-bold">Add New Bill Item</span>
                    </button>
                </div>

                {/* Main List */}
                {Object.keys(groupedConfigs).length === 0 ? (
                    <div className="bg-white border-2 border-dashed border-gray-200 rounded-3xl p-20 text-center">
                        <Tag className="mx-auto text-gray-300 mb-4" size={48} />
                        <p className="text-gray-500 text-lg">No configurations found for any academic year.</p>
                    </div>
                ) : (
                    Object.entries(groupedConfigs).map(([year, items]) => (
                        <div key={year} className="mb-10 bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                            <div className="bg-gray-50/80 px-6 py-5 flex justify-between items-center border-b border-gray-100">
                                <div className="flex items-center gap-4">
                                    <h2 className="text-xl font-bold text-gray-800 italic">{year} Academic Year</h2>
                                    {items[0].isActive && (
                                        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-green-50 text-green-700 border border-green-200 rounded-lg text-xs font-bold">
                                            <CheckCircle size={14} /> ACTIVE BILLING
                                        </div>
                                    )}
                                </div>
                                {!items[0].isActive && (
                                    <button
                                        onClick={() => handleActivate(year)}
                                        className="text-xs font-bold bg-white border border-gray-300 text-gray-600 px-4 py-2 rounded-lg hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all shadow-sm"
                                    >
                                        Activate Session
                                    </button>
                                )}
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="bg-gray-50/50 text-gray-400 text-[10px] uppercase tracking-[0.15em]">
                                    <tr>
                                        <th className="px-8 py-4 font-bold">Bill Item</th>
                                        <th className="px-8 py-4 font-bold">Amount</th>
                                        <th className="px-8 py-4 font-bold text-right">Actions</th>
                                    </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50">
                                    {items.map((item) => (
                                        <tr key={item.id} className="group hover:bg-blue-50/30 transition-colors">
                                            <td className="px-8 py-5 text-gray-700 font-semibold">{item.itemName}</td>
                                            <td className="px-8 py-5 text-gray-900 font-mono font-bold">
                                                {new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(item.amount)}
                                            </td>
                                            <td className="px-8 py-5">
                                                <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <button onClick={() => openDetailsModal(item)} className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition" title="View Details"><Info size={18}/></button>
                                                    <button onClick={() => openEditModal(item)} className="p-2 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition" title="Edit Item"><Edit3 size={18}/></button>
                                                    <button onClick={() => handleDelete(year, item.itemName)} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition" title="Delete Item"><Trash2 size={18}/></button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* FORM MODAL (Create/Edit) */}
            {isFormOpen && (
                <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-md flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl scale-in-center">
                        <div className="flex justify-between items-start mb-6">
                            <div>
                                <h3 className="text-2xl font-black text-gray-900">{isEditMode ? 'Edit Bill Item' : 'New Bill Item'}</h3>
                                <p className="text-sm text-gray-500 mt-1 flex items-center gap-1">
                                    Academic Year: <span className="text-blue-600 font-bold underline">{isEditMode ? selectedConfig?.year : activeSession}</span>
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div>
                                <label className="block text-xs font-black uppercase tracking-widest text-gray-400 mb-2">Item Description</label>
                                <div className="relative">
                                    <Tag className="absolute left-3 top-3 text-gray-400" size={18} />
                                    <input
                                        required
                                        className="w-full border border-gray-200 rounded-xl pl-10 pr-4 py-3 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all outline-none font-medium"
                                        placeholder="e.g. SRC Development Fund"
                                        value={formData.itemName}
                                        onChange={e => setFormData({...formData, itemName: e.target.value})}
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-black uppercase tracking-widest text-gray-400 mb-2">Amount Payable</label>
                                <div className="relative">
                                    <span className="absolute left-3 top-3 text-gray-400 font-bold">GH₵</span>
                                    <input
                                        required
                                        type="number"
                                        step="0.01"
                                        className="w-full border border-gray-200 rounded-xl pl-12 pr-4 py-3 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all outline-none font-mono font-bold"
                                        placeholder="0.00"
                                        value={formData.amount}
                                        onChange={e => setFormData({...formData, amount: e.target.value})}
                                    />
                                </div>
                            </div>

                            <div className="pt-4 flex flex-col gap-3">
                                <button type="submit" className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold text-lg hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all active:scale-95">
                                    {isEditMode ? 'Update Configuration' : 'Confirm & Save'}
                                </button>
                                <button type="button" onClick={() => setIsFormOpen(false)} className="w-full py-3 text-gray-400 font-bold hover:text-gray-600 transition">Discard Changes</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* DETAILS MODAL */}
            {isDetailsOpen && selectedConfig && (
                <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-md flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl">
                        <div className="flex items-center gap-3 mb-8">
                            <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl">
                                <Info size={24} />
                            </div>
                            <h3 className="text-2xl font-black text-gray-900">Item Details</h3>
                        </div>

                        <div className="space-y-6">
                            <DetailRow icon={<Tag size={18}/>} label="Description" value={selectedConfig.itemName} />
                            <DetailRow icon={<DollarSign size={18}/>} label="Amount" value={`GHS ${selectedConfig.amount.toFixed(2)}`} />
                            <DetailRow icon={<Calendar size={18}/>} label="Session" value={selectedConfig.year} />
                            <DetailRow icon={<Clock size={18}/>} label="Date Created" value={new Date(selectedConfig.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} />
                            <DetailRow
                                icon={<CheckCircle size={18}/>}
                                label="Status"
                                value={selectedConfig.isActive ? 'Actively Billing' : 'Inactive'}
                                color={selectedConfig.isActive ? 'text-green-600' : 'text-gray-400'}
                            />
                        </div>

                        <button
                            onClick={() => setIsDetailsOpen(false)}
                            className="mt-10 w-full py-4 bg-gray-100 text-gray-600 rounded-2xl font-bold hover:bg-gray-200 transition"
                        >
                            Close Details
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

// Helper Component for Details
const DetailRow = ({ icon, label, value, color = "text-gray-900" }: { icon: React.ReactNode, label: string, value: string, color?: string }) => (
    <div className="flex items-start gap-4">
        <div className="mt-1 text-gray-400">{icon}</div>
        <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-0.5">{label}</p>
            <p className={`font-bold ${color}`}>{value}</p>
        </div>
    </div>
);

export default DuesConfigDashboard;