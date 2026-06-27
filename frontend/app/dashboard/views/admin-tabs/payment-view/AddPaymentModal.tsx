"use client";

import React, { useState } from 'react';
import { Search, User, CreditCard, X, Check, AlertCircle, Loader2 } from 'lucide-react';
import { toast } from 'react-hot-toast';

interface Member {
    firstName: string;
    lastName: string;
    indexNumber: string;
    referenceNumber: string;
    level: string;
    programme: string;
}

export default function AddPaymentModal({ onClose, onRefresh }: { onClose: () => void, onRefresh: () => void }) {
    const [step, setStep] = useState(1);
    const [identifier, setIdentifier] = useState('');
    const [loading, setLoading] = useState(false);
    const [foundMember, setFoundMember] = useState<Member | null>(null);
    const [form, setForm] = useState({
        amount: '',
        paymentType: 'DUES',
        paymentMethod: 'CASH',
        paymentChannel: 'OFFLINE',
        purpose: '',
        transactionReference: '',
        notes: ''
    });

    // Step 1: Lookup Member
    const handleLookup = async () => {
        if (!identifier) return;
        setLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/members/${identifier}`, { credentials: 'include' });
            if (!res.ok) throw new Error("Member not found");
            const data = await res.json();
            setFoundMember(data);
            setStep(2);
        } catch (err) {
            toast.error("Student identifier not recognized.");
        } finally {
            setLoading(false);
        }
    };

    // Step 2: Submit Payment
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/payments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...form, memberIdentifier: identifier, amount: Number(form.amount) }),
                credentials: 'include'
            });
            if (res.ok) {
                toast.success("Payment recorded and receipt generated!");
                onRefresh();
                onClose();
            } else {
                const error = await res.json();
                toast.error(error.message || "Failed to process payment");
            }
        } catch (err) {
            toast.error("Network error");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="flex justify-between items-center p-6 border-b">
                    <h2 className="text-xl font-black text-slate-800">Record New Payment</h2>
                    <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full"><X size={20}/></button>
                </div>

                <div className="p-6">
                    {step === 1 ? (
                        <div className="space-y-4">
                            <div className="bg-blue-50 p-4 rounded-xl flex gap-3 text-blue-700 text-sm">
                                <AlertCircle className="shrink-0" />
                                <p>Enter the student's Index or Reference Number to verify their profile before recording payment.</p>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Student Identifier</label>
                                <div className="relative">
                                    <Search className="absolute left-3 top-3 text-slate-400" size={18} />
                                    <input
                                        autoFocus
                                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                                        placeholder="e.g. UA12345 or 5221040001"
                                        value={identifier}
                                        onChange={(e) => setIdentifier(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
                                    />
                                </div>
                            </div>
                            <button
                                onClick={handleLookup}
                                disabled={loading}
                                className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-black transition disabled:opacity-50"
                            >
                                {loading ? <Loader2 className="animate-spin" /> : "Verify Identity"}
                            </button>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {/* Profile Card */}
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center gap-4">
                                <div className="h-12 w-12 bg-blue-100 rounded-full flex items-center justify-center text-blue-600">
                                    <User size={24} />
                                </div>
                                <div className="flex-1">
                                    <p className="text-xs font-bold text-slate-400 uppercase">Confirming Payer</p>
                                    <p className="font-bold text-slate-800">{foundMember?.firstName} {foundMember?.lastName}</p>
                                    <p className="text-xs text-slate-500">{foundMember?.programme} • Lvl {foundMember?.level}</p>
                                </div>
                                <button type="button" onClick={() => setStep(1)} className="text-xs font-bold text-blue-600 hover:underline">Change</button>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Amount (GHS)</label>
                                    <input required type="number" step="0.01" className="w-full p-2.5 bg-slate-50 border rounded-lg" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Type</label>
                                    <select className="w-full p-2.5 bg-slate-50 border rounded-lg" value={form.paymentType} onChange={e => setForm({...form, paymentType: e.target.value})}>
                                        <option value="DUES">Dues</option>
                                        <option value="DONATION">Donation</option>
                                        <option value="SPECIAL_LEVY">Special Levy</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Method</label>
                                    <select className="w-full p-2.5 bg-slate-50 border rounded-lg" value={form.paymentMethod} onChange={e => setForm({...form, paymentMethod: e.target.value})}>
                                        <option value="CASH">Cash</option>
                                        <option value="MOMO">Mobile Money</option>
                                        <option value="BANK">Bank Transfer</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Channel</label>
                                    <select className="w-full p-2.5 bg-slate-50 border rounded-lg" value={form.paymentChannel} onChange={e => setForm({...form, paymentChannel: e.target.value})}>
                                        <option value="OFFLINE">Offline / In-Person</option>
                                        <option value="WEB">Web Portal</option>
                                        <option value="MOBILE_APP">Mobile App</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Reference (Optional)</label>
                                <input type="text" className="w-full p-2.5 bg-slate-50 border rounded-lg" value={form.transactionReference} onChange={e => setForm({...form, transactionReference: e.target.value})} placeholder="MoMo Ref ID or Bank Slip No." />
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition flex items-center justify-center gap-2"
                            >
                                {loading ? <Loader2 className="animate-spin" /> : "Confirm & Process Payment"}
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}