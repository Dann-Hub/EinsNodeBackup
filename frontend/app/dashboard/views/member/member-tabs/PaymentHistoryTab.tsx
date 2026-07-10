"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { Receipt, Download, Loader2, Search } from 'lucide-react';
import type { Payment } from '@/types';
import { logger } from '@/utils/logger';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;

const PaymentHistory = () => {
    const [payments, setPayments] = useState<Payment[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                // 1. First, fetch the member's profile to get their unique identifier
                const profileResponse = await fetch(`${API_BASE}/members/me/profile`, {
                    method: 'GET',
                    credentials: 'include'
                });

                if (!profileResponse.ok) throw new Error("Failed to load profile");

                const member = await profileResponse.json();
                // Determine the identifier (prioritize indexNumber, fallback to referenceNumber)
                const identifier = member.indexNumber || member.referenceNumber;

                if (!identifier) {
                    throw new Error("No identifier found for this member");
                }

                // 2. Now, fetch the history using the new identifier route
                const historyResponse = await fetch(`${API_BASE}/payments/history/${identifier}`, {
                    method: 'GET',
                    credentials: 'include'
                });

                if (!historyResponse.ok) {
                    const error = await historyResponse.json().catch(() => ({ message: 'History not found' }));
                    throw new Error(error.message);
                }

                const historyData = await historyResponse.json() as Payment[];
                setPayments(Array.isArray(historyData) ? historyData : []);
            } catch (err) {
                logger.error("Fetch error:", err);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, []);

    // Filter and Sort logic remains the same
    const processedPayments = useMemo(() => {
        return [...payments]
            .sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime())
            .filter(p =>
                searchTerm === "" ||
                p.paymentType?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                p.academicYear?.toLowerCase().includes(searchTerm.toLowerCase())
            );
    }, [payments, searchTerm]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <Loader2 size={40} className="animate-spin text-[#EAB308]" />
                <p className="text-slate-500 font-medium animate-pulse">Fetching your records...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* HEADER */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 bg-[#0F172A] rounded-[2.5rem] p-8 text-white relative shadow-2xl border border-slate-800">
                <div className="relative z-10">
                    <h1 className="text-4xl font-black tracking-wide mb-2">Transaction <span className="text-[#EAB308]">History</span></h1>
                    <p className="text-slate-400 font-medium">Review your past financial contributions.</p>
                </div>
                <div className="relative z-10 w-full md:w-64">
                    <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search history..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-white/10 border border-white/20 rounded-xl pl-11 pr-4 py-3 text-white focus:outline-none focus:border-[#EAB308] transition-all"
                    />
                </div>
            </div>

            {/* LIST */}
            <div className="space-y-4">
                {processedPayments.length > 0 ? (
                    processedPayments.map((payment) => (
                        <div key={payment.id} className="bg-white border border-slate-200 rounded-[1.5rem] p-6 flex items-center justify-between shadow-sm hover:border-slate-300 transition-all">
                            <div className="flex items-center gap-5">
                                <div className="p-3 bg-slate-50 rounded-2xl">
                                    <Receipt size={24} className="text-[#EAB308]" />
                                </div>
                                <div>
                                    <h3 className="font-black text-[#0F172A] uppercase">{payment.paymentType} ({payment.academicYear})</h3>
                                    <p className="text-xs font-bold text-slate-400">
                                         Date of Payment: {new Date(payment.paymentDate).toLocaleDateString('en-US', {
                                        month: 'long',
                                        day: 'numeric',
                                        year: 'numeric'
                                    })}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-6">
                                <div className="text-right">
                                    <p className="font-black text-[#0F172A]">GHS {Number(payment.amount).toFixed(2)}</p>
                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${payment.paymentStatus === 'FULL' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                                        {payment.paymentStatus}
                                    </span>
                                </div>
                                <button
                                    onClick={() => window.open(`${API_BASE}/payments/${payment.receiptNumber}/receipt`, '_blank')}
                                    className="p-3 bg-slate-100 text-slate-600 hover:bg-[#0F172A] hover:text-white rounded-xl transition-all"
                                >
                                    <Download size={18} />
                                </button>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="text-center py-10 bg-slate-50 rounded-[2rem] border-2 border-dashed border-slate-200">
                        <p className="text-slate-500 font-bold">No payments found in your records.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default PaymentHistory;