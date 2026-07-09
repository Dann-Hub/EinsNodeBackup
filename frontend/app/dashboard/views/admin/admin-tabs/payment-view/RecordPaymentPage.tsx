"use client";

import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import {
    User, Search, CheckCircle2, Upload, FileDown,
    Loader2, AlertCircle, DollarSign, Download
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface Member {
    firstName: string;
    otherNames?: string;
    lastName: string;
    indexNumber: string;
    referenceNumber: string;
    programme: string;
    level: string;
}

interface DuesConfig {
    id: string;
    itemName: string;
    amount: number;
    year: string;
}

interface BulkSummary {
    total: number;
    successful: number;
    failed: number;
    errors: string[];
}

interface TabBtnProps {
    active: boolean;
    onClick: () => void;
    label: string;
}

interface ResultStatProps {
    label: string;
    val: string | number;
    color: string;
}

export default function RecordPaymentPage() {
    const [activeTab, setActiveTab] = useState<'single' | 'bulk'>('single');

    // Single Entry State
    const [identifier, setIdentifier] = useState('');
    const [loading, setLoading] = useState(false);
    const [foundMember, setFoundMember] = useState<Member | null>(null);
    const [configs, setConfigs] = useState<DuesConfig[]>([]);
    const [selectedConfig, setSelectedConfig] = useState<DuesConfig | null>(null);
    const [form, setForm] = useState({
        amount: '',
        paymentType: '',
        academicYear: '',
        paymentMethod: 'CASH',
        transactionReference: '',
        notes: ''
    });

    // Bulk Entry State
    const [file, setFile] = useState<File | null>(null);
    const [bulkResults, setBulkResults] = useState<BulkSummary | null>(null);

    useEffect(() => {
        // Fetch billing configs to populate types and amounts
        fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dues-config`, { credentials: 'include' })
            .then(res => res.json())
            .then(data => setConfigs(data))
            .catch(() => toast.error("Failed to sync billing configurations"));
    }, []);

    const handleLookup = async () => {
        if (!identifier) return;
        setLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/${identifier}`, { credentials: 'include' });
            if (!res.ok) throw new Error();
            const data = await res.json();
            setFoundMember(data);
            toast.success(`Identity Verified: ${data.firstName}`);
        } catch {
            toast.error("Student not found in database");
            setFoundMember(null);
        } finally {
            setLoading(false);
        }
    };

    const handleSingleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...form,
                    memberIdentifier: identifier,
                    amount: Number(form.amount),
                    paymentChannel: 'OFFLINE' // Hardcoded as requested
                }),
                credentials: 'include'
            });
            if (!res.ok) throw new Error();
            toast.success("Transaction Authorised & Receipt Generated");
            setFoundMember(null);
            setIdentifier('');
            setForm({ amount: '', paymentType: '', academicYear: '', paymentMethod: 'CASH', transactionReference: '', notes: '' });
        } catch {
            toast.error("Authorization failed. Check balance or network.");
        } finally {
            setLoading(false);
        }
    };

    const handleBulkUpload = async () => {
        if (!file) return;
        setLoading(true);
        const formData = new FormData();
        formData.append('file', file);

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/bulk-upload`, {
                method: 'POST',
                body: formData,
                credentials: 'include'
            });
            const data = await res.json();
            setBulkResults(data);
            if (data.failed > 0) toast.warning(`Processed with ${data.failed} errors`);
            else toast.success(`Successfully uploaded ${data.successful} records`);
        } catch {
            toast.error("Bulk process failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="p-8 max-w-5xl mx-auto space-y-8 bg-[#F8FAFC] min-h-screen">
            <header>
                <h1 className="text-3xl font-black text-slate-900 tracking-tight">Post Transaction</h1>
                <p className="text-slate-500 font-medium">Record single entries or process batch files</p>
            </header>

            {/* Tab Switcher */}
            <div className="flex bg-white p-1.5 rounded-2xl border border-slate-200 w-fit shadow-sm">
                <TabBtn active={activeTab === 'single'} onClick={() => setActiveTab('single')} label="Single Entry" />
                <TabBtn active={activeTab === 'bulk'} onClick={() => setActiveTab('bulk')} label="Bulk Upload" />
            </div>

            <AnimatePresence mode="wait">
                {activeTab === 'single' ? (
                    <motion.div
                        key="single" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}
                        className="grid grid-cols-1 lg:grid-cols-3 gap-8"
                    >
                        {/* Member Verification Section */}
                        <div className="lg:col-span-1 space-y-6">
                            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm space-y-4">
                                <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Identity Verification</label>
                                <div className="relative">
                                    <Search className="absolute left-4 top-3.5 text-slate-300" size={18} />
                                    <input
                                        className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-4 focus:ring-indigo-500/10 font-bold text-sm"
                                        placeholder="Index / Ref Number"
                                        value={identifier}
                                        onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
                                        onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
                                    />
                                </div>
                                <button onClick={handleLookup} disabled={loading} className="w-full bg-slate-900 text-white py-3 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-indigo-600 transition-all">
                                    {loading ? <Loader2 className="animate-spin mx-auto" /> : "Verify Member"}
                                </button>
                            </div>

                            {foundMember && (
                                <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-indigo-600 p-6 rounded-[2rem] text-white shadow-xl shadow-indigo-100">
                                    <div className="flex items-center gap-4 mb-4">
                                        <div className="h-12 w-12 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-md"><User size={24}/></div>
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-widest opacity-60">Verified Member</p>
                                            <h3 className="font-black text-lg leading-tight">{foundMember.firstName} {foundMember.otherNames} {foundMember.lastName}</h3>
                                        </div>
                                    </div>
                                    <div className="space-y-2 border-t border-white/10 pt-4 text-[11px] font-bold opacity-90">
                                        <p>Programme: {foundMember.programme}</p>
                                        <p>Level: {foundMember.level}</p>
                                    </div>
                                </motion.div>
                            )}
                        </div>

                        {/* Payment Form Section */}
                        <div className={`lg:col-span-2 transition-opacity ${!foundMember ? 'opacity-30 pointer-events-none' : 'opacity-100'}`}>
                            <form onSubmit={handleSingleSubmit} className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6">
                                <div className="grid grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Academic Year</label>
                                        <select required className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm outline-none" onChange={(e) => setForm({...form, academicYear: e.target.value})}>
                                            <option value="">Select Year...</option>
                                            {Array.from(new Set(configs.map(c => c.year))).map(year => <option key={year} value={year}>{year}</option>)}
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Billing Item</label>
                                        <select required className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm outline-none" onChange={(e) => {
                                            const cfg = configs.find(c => c.itemName === e.target.value && c.year === form.academicYear);
                                            setSelectedConfig(cfg || null);
                                            setForm({...form, paymentType: e.target.value, amount: cfg ? cfg.amount.toString() : ''});
                                        }}>
                                            <option value="">Select Item...</option>
                                            {configs.filter(c => c.year === form.academicYear).map(c => <option key={c.id} value={c.itemName}>{c.itemName}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Expected: <span className="text-indigo-600">GHS {selectedConfig?.amount ?? '0.00'}</span></label>
                                        <div className="relative">
                                            <DollarSign className="absolute left-4 top-3.5 text-slate-300" size={18} />
                                            <input required type="number" step="0.01" className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-sm outline-none" placeholder="0.00" value={form.amount} onChange={(e) => setForm({...form, amount: e.target.value})} />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Payment Method</label>
                                        <select className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm outline-none" value={form.paymentMethod} onChange={(e) => setForm({...form, paymentMethod: e.target.value})}>
                                            <option value="CASH">Cash</option>
                                            <option value="MOMO">Mobile Money</option>
                                            <option value="BANK">Bank Transfer</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Reference (Optional)</label>
                                    <input className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm outline-none" placeholder="Transaction ID or Slip Number" value={form.transactionReference} onChange={(e) => setForm({...form, transactionReference: e.target.value})} />
                                </div>

                                <button type="submit" disabled={loading} className="w-full bg-emerald-600 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-emerald-700 shadow-xl shadow-emerald-100 flex items-center justify-center gap-2">
                                    <CheckCircle2 size={18}/> Authorize Transaction
                                </button>
                            </form>
                        </div>
                    </motion.div>
                ) : (
                    <motion.div key="bulk" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-8">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6">
                                <div className="h-16 w-16 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-600"><FileDown/></div>
                                <div>
                                    <h3 className="text-xl font-black text-slate-800">Batch Processing</h3>
                                    <p className="text-sm text-slate-500">Standardize your data using our official Excel template to prevent validation errors.</p>
                                </div>
                                <button
                                    onClick={() => window.open(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/bulk-template`, '_blank')}
                                    className="flex items-center gap-2 text-xs font-black uppercase text-indigo-600 tracking-widest hover:underline"
                                >
                                    <Download size={16}/> Download Excel Template
                                </button>
                            </div>

                            <div className="bg-white p-8 rounded-[2.5rem] border-2 border-dashed border-slate-200 flex flex-col items-center justify-center space-y-4">
                                <Upload className="text-slate-300" size={40} />
                                <input type="file" className="hidden" id="bulk-file" accept=".xlsx" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                                <label htmlFor="bulk-file" className="cursor-pointer bg-slate-100 px-6 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-200 transition-all">
                                    {file ? file.name : "Select Spreadsheet"}
                                </label>
                                {file && (
                                    <button onClick={handleBulkUpload} disabled={loading} className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-widest">
                                        {loading ? <Loader2 className="animate-spin mx-auto" /> : "Start Processing"}
                                    </button>
                                )}
                            </div>
                        </div>

                        {bulkResults && (
                            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm space-y-6">
                                <div className="flex gap-6">
                                    <ResultStat label="Successful" val={bulkResults.successful} color="text-emerald-600" />
                                    <ResultStat label="Failed" val={bulkResults.failed} color="text-rose-600" />
                                </div>
                                {bulkResults.errors.length > 0 && (
                                    <div className="space-y-2 max-h-60 overflow-y-auto p-4 bg-rose-50 rounded-2xl border border-rose-100">
                                        {bulkResults.errors.map((err: string, i: number) => (
                                            <p key={i} className="text-[11px] font-bold text-rose-700 flex gap-2">
                                                <AlertCircle size={14}/> {err}
                                            </p>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function TabBtn({ active, onClick, label }: TabBtnProps) {
    return (
        <button
            onClick={onClick}
            className={`px-6 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest transition-all ${active ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-400 hover:text-slate-600'}`}
        >
            {label}
        </button>
    );
}

function ResultStat({ label, val, color }: ResultStatProps) {
    return (
        <div>
            <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">
                {label}
            </p>
            {/* Tailwind will perfectly inject your color string here */}
            <p className={`text-3xl font-black ${color}`}>
                {val}
            </p>
        </div>
    );
}