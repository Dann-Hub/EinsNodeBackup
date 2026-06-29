"use client";

import React, { useState } from 'react';
import { Search, ShieldCheck, ShieldAlert, Loader2, ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function VerifyReceiptPage() {
    const [receiptNo, setReceiptNo] = useState('');
    const [result, setResult] = useState<any>(null);
    const [loading, setLoading] = useState(false);

    const handleVerify = async () => {
        if (!receiptNo) return;
        setLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/verify/${receiptNo}`);
            const data = await res.json();
            setResult(data);
        } catch (err) {
            setResult({ valid: false });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6 relative overflow-hidden">
            {/* Decorative BG */}
            <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-600/20 blur-[120px] rounded-full -mr-20 -mt-20" />

            <div className="w-full max-w-md relative z-10">
                <div className="text-center mb-8">
                    <h1 className="text-3xl font-black text-white tracking-tight">Trust Center</h1>
                    <p className="text-slate-400 text-sm">Verify official association payment receipts</p>
                </div>

                <div className="bg-white rounded-[2.5rem] p-8 shadow-2xl">
                    <div className="space-y-4">
                        <div className="relative">
                            <Search className="absolute left-4 top-4 text-slate-300" size={20} />
                            <input
                                className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-indigo-500/10 font-bold"
                                placeholder="Enter Receipt Number..."
                                value={receiptNo}
                                onChange={(e) => setReceiptNo(e.target.value.toUpperCase())}
                            />
                        </div>
                        <button
                            onClick={handleVerify}
                            disabled={loading}
                            className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest hover:bg-indigo-700 transition flex items-center justify-center gap-2"
                        >
                            {loading ? <Loader2 className="animate-spin" /> : "Verify Authenticity"}
                        </button>
                    </div>

                    <AnimatePresence>
                        {result && (
                            <motion.div
                                initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                                className={`mt-8 p-6 rounded-3xl border ${result.valid ? 'bg-emerald-50 border-emerald-100' : 'bg-rose-50 border-rose-100'}`}
                            >
                                {result.valid ? (
                                    <div className="space-y-4">
                                        <div className="flex items-center gap-3 text-emerald-700">
                                            <ShieldCheck size={24} />
                                            <span className="font-black uppercase tracking-widest text-xs">Authentic Record</span>
                                        </div>
                                        <div className="space-y-2 border-t border-emerald-100 pt-4">
                                            <InfoRow label="Member" val={result.member} />
                                            <InfoRow label="Amount" val={`GHS ${Number(result.amount).toFixed(2)}`} />
                                            <InfoRow label="Item" val={result.paymentType} />
                                            <InfoRow label="Session" val={result.academicYear} />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-3 text-rose-700">
                                        <ShieldAlert size={24} />
                                        <span className="font-black uppercase tracking-widest text-xs">Invalid Receipt</span>
                                    </div>
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
}

function InfoRow({ label, val }: any) {
    return (
        <div className="flex justify-between items-center">
            <span className="text-[10px] font-black uppercase text-emerald-600/50">{label}</span>
            <span className="text-xs font-black text-emerald-900">{val}</span>
        </div>
    );
}