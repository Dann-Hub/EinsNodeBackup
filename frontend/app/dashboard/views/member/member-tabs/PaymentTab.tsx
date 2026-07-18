"use client";

import React, { useState, useEffect, useMemo } from 'react';
import {
    Wallet, ShieldCheck,
    CheckCircle2, Smartphone,
    Loader2, Download, X, ChevronRight, AlertOctagon
} from 'lucide-react';
import { billPayable } from '@/types';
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

            // Balance against the payer-facing price (grossed up when the
            // bill's fees are borne by the member).
            const balance = billPayable(bill) - paidAmount;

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
                    // Confirm server-side right away instead of relying solely
                    // on the webhook: the backend re-verifies the reference
                    // with Paystack and records it idempotently (racing the
                    // webhook is safe), and returns the receipt number. If
                    // this call fails, the webhook still records the payment.
                    void (async () => {
                        let receiptNumber = "Processing..."; // Webhook generates the actual number shortly after
                        try {
                            const confirmRes = await fetch(`${API_BASE}/payments/confirm/${reference}`, {
                                method: 'POST',
                                credentials: 'include'
                            });
                            if (confirmRes.ok) {
                                const confirmed = await confirmRes.json() as { receiptNumber?: string };
                                if (confirmed.receiptNumber) receiptNumber = confirmed.receiptNumber;
                            } else {
                                logger.error(`Payment confirm failed (HTTP ${confirmRes.status}) for ref ${reference}; webhook remains the fallback`);
                            }
                        } catch (err) {
                            logger.error('Payment confirm request failed; webhook remains the fallback:', err);
                        }

                        setIsProcessing(false);
                        setIsModalOpen(false);

                        // Show your existing success UI design
                        setPaymentSuccess({ id: reference, receiptNumber });
                    })();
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
                <Loader2 size={40} className="animate-spin text-amber-accent" />
                <p className="text-ink-muted font-medium animate-pulse">Analyzing financial records...</p>
            </div>
        );
    }

    // --- MAIN VIEW ---
    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 relative">

            {/* HEADER SECTION */}
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div>
                    <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Outstanding Bills</h1>
                    <p className="text-ink-muted text-sm mt-1.5">Review and settle your pending financial obligations.</p>
                </div>
                <div className="flex items-center gap-2 border border-badge-blue-bg px-4 py-2 rounded-full">
                    <ShieldCheck size={16} className="text-badge-blue-text" />
                    <span className="text-xs font-bold text-badge-blue-text">Secured by 256-bit encryption</span>
                </div>
            </div>

            {/* BILL SELECTION GRID */}
            <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {displayBills.map((bill) => (
                        <div
                            key={bill.id}
                            className={`p-7 rounded-md border transition-all relative group flex flex-col bg-red-50 ${
                                bill.isDefaulter
                                    ? 'border-red-400'
                                    : 'border-red-100 hover:border-red-300'
                            }`}
                        >
                            {/* Defaulter Badge */}
                            {bill.isDefaulter && (
                                <div className="absolute top-5 right-5 bg-red-600 text-white text-[10px] font-bold px-3 py-1 rounded-full animate-pulse flex items-center gap-1 z-20">
                                    <AlertOctagon size={12} /> DEFAULTER
                                </div>
                            )}

                            <div className="flex items-center gap-3.5 relative z-10">
                                <div className="w-10 h-10 rounded-md bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                                    <Wallet size={20} />
                                </div>
                                <h3 className="font-display font-bold text-ink text-base leading-snug">{bill.itemName} ({bill.year})</h3>
                            </div>

                            <div className="relative z-10 flex-1 mt-5">
                                <div className="space-y-1.5 mb-3">
                                    <div className="flex justify-between text-xs font-bold text-red-800/70 uppercase tracking-wide">
                                        <span>Total Bill:</span>
                                        <span>GHS {billPayable(bill).toFixed(2)}</span>
                                    </div>
                                    {bill.feeBearer === 'MEMBER' && billPayable(bill) !== Number(bill.amount) && (
                                        <div className="flex justify-between text-[10px] font-semibold text-red-800/50 uppercase tracking-wide">
                                            <span>Incl. processing fees</span>
                                            <span>GHS {Number(bill.amount).toFixed(2)} + fees</span>
                                        </div>
                                    )}
                                    {bill.paidAmount > 0 && (
                                        <div className="flex justify-between text-xs font-bold text-badge-green-text uppercase tracking-wide">
                                            <span>Already Paid:</span>
                                            <span>- GHS {Number(bill.paidAmount).toFixed(2)}</span>
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-baseline gap-2 mt-3">
                                    <span className="text-xs font-bold text-red-700 uppercase tracking-widest">Owes:</span>
                                    <span className="font-display text-[32px] font-bold text-red-700">GHS {Number(bill.balance).toFixed(2)}</span>
                                </div>
                            </div>

                            {/* PAY BUTTON */}
                            <div className="mt-5 relative z-10">
                                <button
                                    onClick={() => openPaymentModal(bill)}
                                    className="w-full bg-red-600 text-white py-3.5 rounded-md font-bold flex items-center justify-center gap-2 hover:bg-red-700 transition-all"
                                >
                                    Pay Balance <ChevronRight size={18} className="text-red-200" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                {displayBills.length === 0 && !loading && (
                    <div className="bg-badge-green-bg p-12 rounded-md text-center border border-success/30 animate-in zoom-in duration-500">
                        <div className="w-14 h-14 bg-success rounded-full flex items-center justify-center mx-auto mb-4 text-white">
                            <CheckCircle2 size={28} />
                        </div>
                        <h3 className="font-display text-badge-green-text font-bold text-[22px] mb-2">You&apos;re All Clear!</h3>
                        <p className="text-badge-green-text/80 text-sm font-medium">You have no outstanding financial obligations at this time.</p>
                    </div>
                )}
            </div>

            {/* PAYMENT MODAL */}
            {isModalOpen && selectedBill && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-navy-950 w-full max-w-md rounded-lg p-8 text-ink-inverse shadow-2xl relative animate-in zoom-in-95 duration-300">

                        <button
                            onClick={closePaymentModal}
                            disabled={isProcessing}
                            className="absolute top-6 right-6 p-2 bg-white/5 rounded-full text-ink-inverse-faint hover:text-ink-inverse hover:bg-white/10 transition-colors disabled:opacity-50"
                        >
                            <X size={20} />
                        </button>

                        <h3 className="font-display font-bold text-xl mb-6 pr-8">Complete Payment</h3>

                        <form onSubmit={handlePayment} className="space-y-6">
                            <div className="space-y-4 bg-navy-900 p-5 rounded-md border border-navy-800">
                                <SummaryRow label="Item" value={selectedBill.itemName} />
                                <SummaryRow label="Academic Year" value={selectedBill.year} />
                                <SummaryRow
                                    label="Payer"
                                    value={member ? `${member.firstName} ${member.otherNames || ''} ${member.lastName}`.replace(/\s+/g, ' ') : 'Loading...'}
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-ink-inverse-faint font-bold text-xs uppercase tracking-widest block">
                                    Amount to Pay (GHS)
                                </label>
                                <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-accent font-display font-bold text-xl">GH¢</span>
                                    <input
                                        type="number"
                                        min="1"
                                        max={selectedBill.balance}
                                        step="0.01"
                                        required
                                        value={payAmount}
                                        onChange={(e) => setPayAmount(e.target.value)}
                                        className="w-full bg-navy-900 border border-navy-800 rounded-md pl-14 pr-4 py-4 font-display text-2xl font-bold text-ink-inverse focus:outline-none focus:border-amber-accent transition-all"
                                        placeholder="0.00"
                                    />
                                </div>
                                <p className="text-xs text-ink-inverse-faint font-medium text-right flex justify-between">
                                    <span className="text-amber-accent cursor-pointer hover:underline" onClick={() => setPayAmount(String(selectedBill.balance))}>
                                        Pay Full Balance
                                    </span>
                                    <span>Remaining Debt: GHS {Number(selectedBill.balance).toFixed(2)}</span>
                                </p>
                            </div>

                            <div className="space-y-3">
                                <p className="text-[10px] font-bold text-ink-inverse-faint uppercase tracking-widest">Payment Method</p>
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
                                className="w-full bg-amber-accent text-navy-950 py-4 rounded-md font-bold text-sm flex items-center justify-center gap-3 hover:opacity-90 transition-opacity disabled:opacity-50"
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
        <span className="text-ink-inverse-faint text-xs font-medium shrink-0">{label}</span>
        <span className="text-sm font-bold text-right truncate text-ink-inverse">{value}</span>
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
        className={`flex items-center justify-center gap-2 py-3.5 rounded-md border transition-all w-full ${
            active ? 'border-amber-accent bg-amber-accent/10 text-amber-accent' : 'border-navy-800 text-ink-inverse-faint hover:bg-navy-900'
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
        <div className="w-16 h-16 bg-success rounded-full flex items-center justify-center mx-auto text-white shadow-lg">
            <CheckCircle2 size={32} />
        </div>
        <div>
            <h2 className="font-display text-3xl font-bold text-ink mb-2">Payment Received!</h2>
            <p className="text-ink-muted text-sm">Receipt is being generated and added to your history.</p>
        </div>
        <div className="bg-card p-6 rounded-md border border-line space-y-4">
            <div className="flex justify-between text-sm">
                <span className="text-ink-faint">Transaction ID</span>
                <span className="font-mono font-bold text-ink">{receipt.id.slice(-8).toUpperCase()}</span>
            </div>
            <button
                onClick={() => window.open(`${API_BASE}/payments/${memberIdentifier}/receipt`, '_blank')}
                className="w-full bg-navy-950 text-ink-inverse py-3 rounded-md font-bold flex items-center justify-center gap-2 hover:bg-navy-900 transition-colors"
            >
                <Download size={18} /> View PDF Receipt
            </button>
        </div>
        <button onClick={onReset} className="text-ink-faint text-sm font-bold hover:text-ink transition-colors">
            Return to Dashboard
        </button>
    </div>
);

export default Payments;