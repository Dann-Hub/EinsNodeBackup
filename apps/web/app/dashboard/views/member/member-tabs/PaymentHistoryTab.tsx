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
                <Loader2 size={40} className="animate-spin text-amber-accent" />
                <p className="text-ink-muted font-medium animate-pulse">Fetching your records...</p>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* HEADER */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-navy-950 rounded-md p-8">
                <div>
                    <h1 className="font-display text-3xl font-bold text-ink-inverse">Transaction <span className="text-amber-accent">History</span></h1>
                    <p className="text-ink-inverse-muted text-sm mt-1.5">Review your past financial contributions.</p>
                </div>
                <div className="relative w-full md:w-64">
                    <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-inverse-faint" />
                    <input
                        type="text"
                        placeholder="Search history..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-navy-900 border border-navy-800 rounded-full pl-11 pr-4 py-3 text-sm text-ink-inverse placeholder-ink-inverse-faint focus:outline-none focus:border-amber-accent transition-all"
                    />
                </div>
            </div>

            {/* LIST */}
            <div className="space-y-3.5">
                {processedPayments.length > 0 ? (
                    processedPayments.map((payment) => (
                        <div key={payment.id} className="bg-card border border-line rounded-md px-6 py-5 flex items-center justify-between hover:border-navy-900/30 transition-colors">
                            <div className="flex items-center gap-4">
                                <div className="w-10 h-10 rounded-md bg-badge-amber-bg flex items-center justify-center">
                                    <Receipt size={18} className="text-badge-amber-text" />
                                </div>
                                <div>
                                    <h3 className="font-display font-bold text-[15px] text-ink">{payment.paymentType} ({payment.academicYear})</h3>
                                    <p className="text-xs text-ink-muted mt-0.5">
                                         Date of Payment: {new Date(payment.paymentDate).toLocaleDateString('en-US', {
                                        month: 'long',
                                        day: 'numeric',
                                        year: 'numeric'
                                    })}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-5">
                                <div className="text-right">
                                    <p className="font-display font-bold text-ink">GHS {Number(payment.amount).toFixed(2)}</p>
                                    <span className={`inline-block mt-1 px-2.5 py-0.5 rounded text-[10.5px] font-bold uppercase ${payment.paymentStatus === 'FULL' ? 'bg-badge-green-bg text-badge-green-text' : 'bg-badge-amber-bg text-badge-amber-text'}`}>
                                        {payment.paymentStatus}
                                    </span>
                                </div>
                                <button
                                    onClick={() => window.open(`${API_BASE}/payments/${payment.receiptNumber}/receipt`, '_blank')}
                                    title="Download receipt"
                                    className="p-2.5 border border-transparent hover:border-line rounded-md text-ink-faint hover:text-ink transition-all"
                                >
                                    <Download size={18} />
                                </button>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="text-center py-10 bg-card rounded-md border border-dashed border-line">
                        <p className="text-ink-muted font-bold">No payments found in your records.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default PaymentHistory;