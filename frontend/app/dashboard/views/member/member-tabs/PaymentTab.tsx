"use client";

import React, { useState, useEffect, useMemo } from 'react';
import {
    Wallet, ShieldCheck,
    CheckCircle2, Landmark, Smartphone,
    Loader2, Download, X, ChevronRight, AlertOctagon
} from 'lucide-react';
import type { Member, DuesConfig, Payment } from '@/types';
import { logger } from '@/utils/logger';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;

interface DisplayBill extends DuesConfig {
    paidAmount: number;
    balance: number;
    isVisible: boolean;
    isDefaulter: boolean;
}

interface PaymentReceipt {
    id: string;
    receiptNumber: string;
}

const Payments = () => {
    const [member, setMember] = useState<Member | null>(null);
    const [dues, setDues] = useState<DuesConfig[]>([]);
    const [paymentHistory, setPaymentHistory] = useState<Payment[]>([]);

    const [loading, setLoading] = useState(true);
    const [selectedBill, setSelectedBill] = useState<DisplayBill | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [paymentSuccess, setPaymentSuccess] = useState<PaymentReceipt | null>(null);
    const [paymentMethod, setPaymentMethod] = useState<string>('ONLINE');

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [payAmount, setPayAmount] = useState<string>('');

    // --- 1. LOAD PAYSTACK SCRIPT GLOBALLY ---
    useEffect(() => {
        const script = document.createElement('script');
        script.src = 'https://js.paystack.co/v2/inline.js';
        script.async = true;
        document.body.appendChild(script);
        return () => {
            document.body.removeChild(script);
        };
    }, []);

    // --- 2. FETCH INITIAL DATA ---
    useEffect(() => {
        const fetchInitialData = async () => {
            setLoading(true);
            try {
                const [billsRes, memberRes] = await Promise.all([
                    fetch(`${API_BASE}/dues-config?isActive=true`, { method: 'GET', credentials: 'include' }),
                    fetch(`${API_BASE}/members/me/profile`, { method: 'GET', credentials: 'include' })
                ]);

                if (billsRes.ok) {
                    const billsData = await billsRes.json() as DuesConfig[];
                    setDues(billsData);
                }

                if (memberRes.ok) {
                    const memberData = await memberRes.json() as Member;
                    setMember(memberData);

                    const identifier = memberData.indexNumber || memberData.referenceNumber;
                    if (identifier) {
                        const historyRes = await fetch(`${API_BASE}/payments/history/${identifier}`, {
                            method: 'GET',
                            credentials: 'include'
                        });
                        if (historyRes.ok) {
                            const historyData = await historyRes.json() as Payment[];
                            setPaymentHistory(historyData);
                        }
                    }
                }
            } catch (err) {
                logger.error("Failed to load initial data:", err);
            } finally {
                setLoading(false);
            }
        };

        fetchInitialData();
    }, []);

    // --- 3. SMART BILLING LOGIC ---
    const displayBills = useMemo<DisplayBill[]>(() => {
        if (!member || dues.length === 0) return [];

        const memberPayments = paymentHistory || [];

        return dues.map((bill): DisplayBill => {
            const itemNameUpper = bill.itemName.toUpperCase();

            const paidAmount = memberPayments
                .filter((p) =>
                    p.paymentType.toUpperCase() === itemNameUpper &&
                    String(p.academicYear) === String(bill.year)
                )
                .reduce((sum, p) => sum + Number(p.amount), 0);

            const balance = Number(bill.amount) - paidAmount;

            let isVisible = true;
            const isDefaulter = false;

            if (balance <= 0) isVisible = false;

            return {
                ...bill,
                paidAmount,
                balance,
                isVisible,
                isDefaulter
            };
        }).filter((b) => b.isVisible);

    }, [dues, member, paymentHistory]);

    // --- MODAL HANDLERS ---
    const openPaymentModal = (bill: DisplayBill) => {
        setSelectedBill(bill);
        setPayAmount(String(bill.balance));
        setIsModalOpen(true);
    };

    const closePaymentModal = () => {
        if (isProcessing) return; // Prevent closing while processing
        setIsModalOpen(false);
        setTimeout(() => {
            setSelectedBill(null);
            setPayAmount('');
        }, 300);
    };

    // --- 4. HANDLE SECURE PAYSTACK PAYMENT ---
    const handlePayment = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!member || !selectedBill) {
            alert("Security Error: Could not verify your identity.");
            return;
        }

        if (Number(payAmount) <= 0 || Number(payAmount) > selectedBill.balance) {
            alert(`Please enter a valid amount. Maximum allowed is GHS ${selectedBill.balance}`);
            return;
        }

        setIsProcessing(true);

        const payload = {
            memberIdentifier: member.indexNumber || member.referenceNumber,
            amount: Number(payAmount),
            paymentType: selectedBill.itemName,
            academicYear: selectedBill.year,
            purpose: `Portal Payment for ${selectedBill.itemName}`,
            paymentMethod: paymentMethod,
            paymentChannel: 'PAYSTACK'
        };

        try {
            // STEP A: Initialize transaction securely on your backend
            const initRes = await fetch(`${API_BASE}/payments/initialize`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!initRes.ok) {
                const errData = await initRes.json().catch(() => null) as { message?: string } | null;
                throw new Error(errData?.message || "Failed to initialize secure payment");
            }

            // Extract the access_code generated by Paystack from your backend
            const { access_code, reference } = await initRes.json() as { access_code: string; reference: string };

            // STEP B: Launch the Paystack UI using the backend's access_code
            const paystack = new window.PaystackPop();

            paystack.resumeTransaction(access_code, {
                onSuccess: () => {
                    // Payment succeeded! Backend webhook will catch this and write to DB.
                    setIsProcessing(false);
                    setIsModalOpen(false);

                    // Show your existing success UI design
                    setPaymentSuccess({
                        id: reference,
                        receiptNumber: "Processing...", // Webhook generates the actual number shortly after
                    });
                },
                onCancel: () => {
                    // User closed the Paystack modal
                    setIsProcessing(false);
                    logger.info("Payment window closed by user");
                }
            });

        } catch (err) {
            alert(err instanceof Error ? err.message : "Payment initialization failed. Please try again.");
            setIsProcessing(false);
        }
    };

    // --- SUCCESS VIEW ---
    if (paymentSuccess) {
        return (
            <SuccessState
                receipt={paymentSuccess}
                memberIdentifier={member?.indexNumber || member?.referenceNumber}
                onReset={() => {
                    setPaymentSuccess(null);
                    setSelectedBill(null);
                    setPayAmount('');
                    // Hard reload to fetch updated balances & history from DB
                    window.location.reload();
                }}
            />
        );
    }

    // --- LOADING VIEW ---
    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <Loader2 size={40} className="animate-spin text-[#EAB308]" />
                <p className="text-slate-500 font-medium animate-pulse">Analyzing financial records...</p>
            </div>
        );
    }

    // --- MAIN VIEW ---
    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 relative">

            {/* HEADER SECTION */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-[#0F172A] tracking-tight">Outstanding Bills</h1>
                    <p className="text-slate-500 text-sm">Review and settle your pending financial obligations.</p>
                </div>
                <div className="flex items-center gap-2 bg-blue-50 px-4 py-2 rounded-2xl border border-blue-100">
                    <ShieldCheck size={18} className="text-blue-600" />
                    <span className="text-[10px] font-black text-blue-700 uppercase tracking-widest">Secured by 256-bit Encryption</span>
                </div>
            </div>

            {/* BILL SELECTION GRID */}
            <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {displayBills.map((bill) => (
                        <div
                            key={bill.id}
                            className={`p-6 rounded-[2rem] border-2 transition-all relative overflow-hidden group flex flex-col ${
                                bill.isDefaulter
                                    ? 'bg-red-50 border-red-400 shadow-red-500/20 shadow-lg'
                                    : 'bg-rose-50/50 border-red-200 hover:border-red-400 hover:shadow-xl'
                            }`}
                        >
                            {/* Defaulter Badge */}
                            {bill.isDefaulter && (
                                <div className="absolute top-5 right-5 bg-red-600 text-white text-[10px] font-black px-3 py-1 rounded-full animate-pulse flex items-center gap-1 shadow-md z-20">
                                    <AlertOctagon size={12} /> DEFAULTER
                                </div>
                            )}

                            <div className="absolute top-0 right-0 p-4 transition-transform duration-500 opacity-5 group-hover:scale-110 group-hover:opacity-10 text-red-900">
                                <Landmark size={100} />
                            </div>

                            <div className="flex justify-between items-start mb-6 relative z-10 columns-2 gap-2">
                                <div className="p-3 rounded-2xl bg-red-100 text-red-600 group-hover:bg-red-600 group-hover:text-white transition-colors">
                                    <Wallet size={24} />
                                </div>
                                <div>
                                    <h3 className="font-black text-red-950 text-xl uppercase tracking-tight mb-1 pr-2">{bill.itemName} ({bill.year})</h3>
                                </div>
                            </div>

                            <div className="relative z-10 flex-1">
                                <div className="space-y-1 mb-4">
                                    <div className="flex justify-between text-xm font-bold text-red-800/60 uppercase">
                                        <span>Total Bill:</span>
                                        <span>GHS {Number(bill.amount).toFixed(2)}</span>
                                    </div>
                                    {bill.paidAmount > 0 && (
                                        <div className="flex justify-between text-xm font-bold text-green-700 uppercase">
                                            <span>Already Paid:</span>
                                            <span>- GHS {Number(bill.paidAmount).toFixed(2)}</span>
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-baseline gap-1 mt-2">
                                    <span className="text-xs font-bold text-red-600 uppercase tracking-widest">Owes: GHS</span>
                                    <span className="text-4xl font-black text-red-600">{Number(bill.balance).toFixed(2)}</span>
                                </div>
                            </div>

                            {/* PAY BUTTON */}
                            <div className="mt-6 pt-6 border-t border-red-200/60 relative z-10">
                                <button
                                    onClick={() => openPaymentModal(bill)}
                                    className="w-full bg-red-600 text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-red-700 transition-all active:scale-95 shadow-md group-hover:shadow-lg"
                                >
                                    Pay Balance <ChevronRight size={18} className="text-red-200" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                {displayBills.length === 0 && !loading && (
                    <div className="bg-green-50 p-12 rounded-[2rem] text-center border border-green-200 shadow-sm animate-in zoom-in duration-500">
                        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <CheckCircle2 size={40} className="text-green-600" />
                        </div>
                        <h3 className="text-green-900 font-black text-2xl mb-2">You&apos;re All Clear!</h3>
                        <p className="text-green-700 font-medium">You have no outstanding financial obligations at this time.</p>
                    </div>
                )}
            </div>

            {/* PAYMENT MODAL */}
            {isModalOpen && selectedBill && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-[#0F172A] w-full max-w-md rounded-[2.5rem] p-8 text-white shadow-2xl relative animate-in zoom-in-95 duration-300">

                        <button
                            onClick={closePaymentModal}
                            disabled={isProcessing}
                            className="absolute top-6 right-6 p-2 bg-white/5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
                        >
                            <X size={20} />
                        </button>

                        <h3 className="font-bold text-xl mb-6 pr-8">Complete Payment</h3>

                        <form onSubmit={handlePayment} className="space-y-6">
                            <div className="space-y-4 bg-white/5 p-5 rounded-2xl border border-white/10">
                                <SummaryRow label="Item" value={selectedBill.itemName} />
                                <SummaryRow label="Academic Year" value={selectedBill.year} />
                                <SummaryRow
                                    label="Payer"
                                    value={member ? `${member.firstName} ${member.otherNames || ''} ${member.lastName}`.replace(/\s+/g, ' ') : 'Loading...'}
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-slate-400 font-bold text-xs uppercase tracking-widest block">
                                    Amount to Pay (GHS)
                                </label>
                                <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#EAB308] font-black text-xl">GH¢</span>
                                    <input
                                        type="number"
                                        min="1"
                                        max={selectedBill.balance}
                                        step="0.01"
                                        required
                                        value={payAmount}
                                        onChange={(e) => setPayAmount(e.target.value)}
                                        className="w-full bg-slate-900 border border-white/10 rounded-xl pl-14 pr-4 py-4 text-2xl font-black text-white focus:outline-none focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] transition-all"
                                        placeholder="0.00"
                                    />
                                </div>
                                <p className="text-xs text-slate-500 font-medium text-right flex justify-between">
                                    <span className="text-blue-400 cursor-pointer hover:underline" onClick={() => setPayAmount(String(selectedBill.balance))}>
                                        Pay Full Balance
                                    </span>
                                    <span>Remaining Debt: GHS {Number(selectedBill.balance).toFixed(2)}</span>
                                </p>
                            </div>

                            <div className="space-y-3">
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Payment Method</p>
                                <div className="grid grid-cols-1 gap-2">
                                    <MethodButton
                                        icon={<Smartphone size={16}/>}
                                        label="ONLINE PORTAL (MOBILE MONEY / CARD)"
                                        active={'ONLINE'}
                                        onClick={() => setPaymentMethod('ONLINE')}
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={isProcessing || !member || Number(payAmount) <= 0 || Number(payAmount) > selectedBill.balance}
                                className="w-full bg-[#EAB308] text-[#0F172A] py-4 rounded-2xl font-black text-sm flex items-center justify-center gap-3 hover:scale-[1.02] transition-transform shadow-lg shadow-yellow-500/20 disabled:opacity-50 disabled:hover:scale-100"
                            >
                                {isProcessing ? <Loader2 className="animate-spin" size={20} /> : <ShieldCheck size={20} />}
                                {isProcessing ? 'PROCESSING...' : 'SECURE CHECKOUT'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

// --- SUB-COMPONENTS ---
interface SummaryRowProps {
    label: string;
    value: React.ReactNode;
}

const SummaryRow = ({ label, value }: SummaryRowProps) => (
    <div className="flex justify-between items-center py-1 gap-4">
        <span className="text-slate-400 text-xs font-medium shrink-0">{label}</span>
        <span className="text-sm font-bold text-right truncate text-white">{value}</span>
    </div>
);

interface MethodButtonProps {
    icon: React.ReactNode;
    label: string;
    active: string | boolean;
    onClick: () => void;
}

const MethodButton = ({ icon, label, active, onClick }: MethodButtonProps) => (
    <button
        type="button"
        onClick={onClick}
        className={`flex items-center justify-center gap-2 py-3.5 rounded-xl border transition-all w-full ${
            active ? 'border-[#EAB308] bg-[#EAB308]/10 text-[#EAB308]' : 'border-white/10 text-slate-500 hover:bg-white/5'
        }`}
    >
        {icon}
        <span className="text-[10px] font-bold uppercase tracking-widest">{label}</span>
    </button>
);

interface SuccessStateProps {
    receipt: PaymentReceipt;
    memberIdentifier?: string | null;
    onReset: () => void;
}

const SuccessState = ({ receipt, memberIdentifier, onReset }: SuccessStateProps) => (
    <div className="max-w-md mx-auto py-12 text-center space-y-6 animate-in zoom-in duration-500">
        <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center mx-auto text-green-600 border-4 border-white shadow-xl">
            <CheckCircle2 size={48} />
        </div>
        <div>
            <h2 className="text-3xl font-black text-[#0F172A] mb-2">Payment Received!</h2>
            <p className="text-slate-500 text-sm">Receipt is being generated and added to your history.</p>
        </div>
        <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm space-y-4">
            <div className="flex justify-between text-sm">
                <span className="text-slate-400">Transaction ID</span>
                <span className="font-mono font-bold text-slate-800">{receipt.id.slice(-8).toUpperCase()}</span>
            </div>
            <button
                onClick={() => window.open(`${API_BASE}/payments/${memberIdentifier}/receipt`, '_blank')}
                className="w-full bg-[#0F172A] text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors active:scale-95"
            >
                <Download size={18} /> View PDF Receipt
            </button>
        </div>
        <button onClick={onReset} className="text-slate-400 text-sm font-bold hover:text-[#0F172A] transition-colors">
            Return to Dashboard
        </button>
    </div>
);

export default Payments;