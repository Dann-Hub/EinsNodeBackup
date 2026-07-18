"use client";

import React, { useState, useEffect } from 'react';
import Navbar from "@/components/Navbar";

import {
    Wallet, ShieldCheck, CheckCircle2, Landmark,
    Smartphone, Loader2, X, ChevronRight, UserPlus, Fingerprint
} from 'lucide-react';
import { billPayable } from '@/types';
import type { Member, DuesConfig, Payment } from '@/types';
import { logger } from '@/utils/logger';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;

type ModalStep = 'CLOSED' | 'IDENTIFIER' | 'REGISTER' | 'CONFIRM_AMOUNT';

interface PaymentSuccessInfo {
    id: string;
}

const PublicPayments = () => {
    const [dues, setDues] = useState<DuesConfig[]>([]);
    const [loading, setLoading] = useState(true);

    // Modal & Flow State
    const [modalStep, setModalStep] = useState<ModalStep>('CLOSED');
    const [selectedBill, setSelectedBill] = useState<DuesConfig | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [paymentSuccess, setPaymentSuccess] = useState<PaymentSuccessInfo | null>(null);

    // Member State
    const [identifierInput, setIdentifierInput] = useState('');
    const [verifiedMember, setVerifiedMember] = useState<Member | null>(null);
    const [calculatedBalance, setCalculatedBalance] = useState<number>(0);
    const [payAmount, setPayAmount] = useState<string>('');

    // Quick Registration State (Added level and programme)
    const [regForm, setRegForm] = useState<{
        firstName: string;
        lastName: string;
        email: string;
        phone: string;
        programme: string;
        level: string;
        indexNumber?: string;
    }>({
        firstName: '', lastName: '', email: '', phone: '', programme: '', level: ''
    });

    // --- 1. LOAD PAYSTACK SCRIPT ---
    useEffect(() => {
        const script = document.createElement('script');
        script.src = 'https://js.paystack.co/v2/inline.js';
        script.async = true;
        document.body.appendChild(script);
        return () => { document.body.removeChild(script); };
    }, []);

    // --- 2. FETCH PUBLIC BILLS ---
    useEffect(() => {
        const fetchBills = async () => {
            setLoading(true);
            try {
                const res = await fetch(`${API_BASE}/dues-config?isActive=true`);
                if (res.ok) {
                    const data = await res.json() as DuesConfig[];
                    setDues(data);
                }
            } catch (err) {
                logger.error("Failed to load bills:", err);
            } finally {
                setLoading(false);
            }
        };
        fetchBills();
    }, []);

    // --- 3. MODAL HANDLERS ---
    const openPaymentFlow = (bill: DuesConfig) => {
        setSelectedBill(bill);
        setModalStep('IDENTIFIER');
    };

    const closePaymentModal = () => {
        if (isProcessing) return;
        setModalStep('CLOSED');
        setTimeout(() => {
            setSelectedBill(null);
            setIdentifierInput('');
            setVerifiedMember(null);
            setPayAmount('');
        }, 300);
    };

    // --- 4. STEP: VERIFY IDENTIFIER ---
    const verifyIdentifier = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!identifierInput.trim() || !selectedBill) return;

        setIsProcessing(true);
        try {
            const res = await fetch(`${API_BASE}/members/${identifierInput}`);

            if (res.ok) {
                const memberData = await res.json() as Member;
                setVerifiedMember(memberData);

                // History is auth-only: with credentials a logged-in member
                // gets their real balance pre-filled; anonymous payers get a
                // 401 (treated as no history) and the full amount — the
                // backend clamps the charge to the true outstanding balance.
                const historyRes = await fetch(`${API_BASE}/payments/history/${identifierInput}`, { credentials: 'include' });
                // The payer-facing price: grossed up when the bill's fees are
                // borne by the member.
                let balance = billPayable(selectedBill);

                if (historyRes.ok) {
                    const historyData = await historyRes.json() as { payments: Payment[] };
                    const itemNameUpper = selectedBill.itemName.toUpperCase();

                    const paidAmount = historyData.payments
                        .filter((p) => p.paymentType.toUpperCase() === itemNameUpper && String(p.academicYear) === String(selectedBill.year))
                        .reduce((sum, p) => sum + Number(p.amount), 0);

                    balance = Math.max(0, balance - paidAmount);
                }

                setCalculatedBalance(balance);
                setPayAmount(String(balance));

                if (balance <= 0) {
                    alert("You have already fully paid this bill!");
                    closePaymentModal();
                    return;
                }
                setModalStep('CONFIRM_AMOUNT');
            } else if (res.status === 404) {
                setRegForm(prev => ({ ...prev, indexNumber: identifierInput }));
                setModalStep('REGISTER');
            } else {
                alert("An error occurred verifying your ID. Please try again.");
            }
        } catch (error) {
            logger.error(error);
            alert("Network error. Please check your connection.");
        } finally {
            setIsProcessing(false);
        }
    };

    // --- 5. STEP: QUICK REGISTER ---
    const handleRegistration = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedBill) return;
        setIsProcessing(true);

        try {
            const payload = {
                ...regForm,
                indexNumber: identifierInput
            };

            const res = await fetch(`${API_BASE}/members`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                const error = await res.json() as { message?: string };
                throw new Error(error.message || "Failed to register profile");
            }

            const newMember = await res.json() as Member;
            setVerifiedMember(newMember);
            setCalculatedBalance(billPayable(selectedBill));
            setPayAmount(String(billPayable(selectedBill)));
            setModalStep('CONFIRM_AMOUNT');

        } catch (error) {
            alert(error instanceof Error ? error.message : "Failed to register profile");
        } finally {
            setIsProcessing(false);
        }
    };

    // --- 6. STEP: PROCESS PAYMENT ---
    const handlePayment = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!verifiedMember || !selectedBill) return;

        if (Number(payAmount) <= 0 || Number(payAmount) > calculatedBalance) {
            alert(`Please enter a valid amount. Maximum allowed is GHS ${calculatedBalance}`);
            return;
        }

        setIsProcessing(true);

        const payload = {
            memberIdentifier: verifiedMember.indexNumber || verifiedMember.referenceNumber,
            amount: Number(payAmount),
            paymentType: selectedBill.itemName,
            academicYear: selectedBill.year,
            purpose: `Public Portal Payment for ${selectedBill.itemName}`,
            paymentMethod: 'ONLINE',
            paymentChannel: 'PAYSTACK'
        };

        try {
            const initRes = await fetch(`${API_BASE}/payments/initialize`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...payload,
                    // Force year to be a string, as strict DTOs often reject numbers!
                    academicYear: String(selectedBill.year)
                })
            });

            if (!initRes.ok) {
                // This will extract the REAL error from NestJS
                const errData = await initRes.json().catch(() => null) as { message?: string | string[] } | null;
                logger.error("Backend Error Details:", errData);

                // Extract class-validator array messages if they exist
                const errorMessage = Array.isArray(errData?.message)
                    ? errData.message.join(', ')
                    : errData?.message;

                throw new Error(errorMessage || "Failed to initialize secure payment");
            }

            const { access_code, reference } = await initRes.json() as { access_code: string; reference: string };
            const paystack = new window.PaystackPop();

            paystack.resumeTransaction(access_code, {
                onSuccess: () => {
                    // Confirm server-side right away instead of relying solely on
                    // the webhook: the backend re-verifies the reference with
                    // Paystack and records it idempotently, so this and the
                    // webhook can race safely. If this call fails (network,
                    // closed tab), the webhook still records the payment.
                    void fetch(`${API_BASE}/payments/confirm/${reference}`, { method: 'POST' })
                        .then(res => {
                            // fetch resolves on 4xx/5xx — surface those too, or
                            // confirm failures are invisible in the console.
                            if (!res.ok) logger.error(`Payment confirm failed (HTTP ${res.status}) for ref ${reference}; webhook remains the fallback`);
                        })
                        .catch((err) => logger.error('Payment confirm request failed; webhook remains the fallback:', err))
                        .finally(() => {
                            setIsProcessing(false);
                            setModalStep('CLOSED');
                            setPaymentSuccess({ id: reference });
                        });
                },
                onCancel: () => setIsProcessing(false)
            });
        } catch (err) {
            logger.error("Full Error:", err);
            // This will now alert the ACTUAL error from NestJS!
            alert(`Backend Error: ${err instanceof Error ? err.message : 'Payment initialization failed'}`);
            setIsProcessing(false);
        }
    };

    // --- SUCCESS VIEW ---
    if (paymentSuccess) {
        return (
            <div className="max-w-md mx-auto mt-20 py-12 text-center space-y-6 animate-in zoom-in duration-500">
                <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center mx-auto text-green-600 border-4 border-white shadow-xl">
                    <CheckCircle2 size={48} />
                </div>
                <div>
                    <h2 className="text-3xl font-black text-[#0F172A] mb-2">Payment Successful!</h2>
                    <p className="text-slate-500 text-sm">Your payment has been recorded securely.</p>
                </div>

                <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100 mt-6">
                    <h3 className="font-bold text-blue-900 mb-2">Want your official receipt?</h3>
                    <p className="text-sm text-blue-700 mb-4">Create a student portal account using your index number to download your receipt and track your history.</p>
                    <button onClick={() => window.location.href = '/register'} className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700">
                        Create Portal Account
                    </button>
                </div>

                <button onClick={() => window.location.reload()} className="text-slate-400 text-sm font-bold hover:text-[#0F172A] mt-4 block mx-auto">
                    Make Another Payment
                </button>
            </div>
        );
    }

    // --- MAIN VIEW ---
    return (
        <div className="space-y-8 animate-in fade-in relative min-h-screen pb-20">
            <Navbar />

            <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-3xl font-black text-[#0F172A] tracking-tight">Public Payment Portal</h1>
                        <p className="text-slate-500 text-sm">Select an item below to verify your ID and make a payment.</p>
                    </div>
                    <div className="flex items-center gap-2 bg-slate-50 px-4 py-2 rounded-2xl border border-slate-200">
                        <ShieldCheck size={18} className="text-slate-600" />
                        <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">No Login Required</span>
                    </div>
                </div>

                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20">
                        <Loader2 size={40} className="animate-spin text-[#EAB308]" />
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {dues.map((bill) => (
                            <div key={bill.id} className="bg-white p-6 rounded-[2rem] border-2 border-slate-100 hover:border-[#EAB308] hover:shadow-xl transition-all relative overflow-hidden group flex flex-col">
                                <div className="absolute top-0 right-0 p-4 transition-transform duration-500 opacity-5 group-hover:scale-110 text-[#EAB308]">
                                    <Landmark size={100} />
                                </div>

                                <div className="flex justify-between items-start mb-6 relative z-10 columns-2 gap-2">
                                    <div className="p-3 rounded-2xl bg-amber-50 text-amber-600 group-hover:bg-[#EAB308] group-hover:text-white transition-colors">
                                        <Wallet size={24} />
                                    </div>
                                </div>

                                <div className="relative z-10 flex-1">
                                    <h3 className="font-black text-slate-900 text-xl uppercase tracking-tight mb-2 pr-2">
                                        {bill.itemName} ({bill.year})
                                    </h3>
                                    <div className="flex items-baseline gap-1 mt-4">
                                        <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">FEE: GHS</span>
                                        <span className="text-4xl font-black text-slate-900">{billPayable(bill).toFixed(2)}</span>
                                    </div>
                                    {bill.feeBearer === 'MEMBER' && billPayable(bill) !== Number(bill.amount) && (
                                        <p className="text-[11px] font-semibold text-slate-400 mt-1">
                                            GHS {Number(bill.amount).toFixed(2)} + processing fees
                                        </p>
                                    )}
                                </div>

                                <div className="mt-6 pt-6 border-t border-slate-100 relative z-10">
                                    <button
                                        onClick={() => openPaymentFlow(bill)}
                                        className="w-full bg-[#0F172A] text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-800 transition-all active:scale-95 shadow-md"
                                    >
                                        Pay Now <ChevronRight size={18} className="text-slate-400" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* MASTER MODAL CONTAINER */}
            {modalStep !== 'CLOSED' && selectedBill && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="bg-[#0F172A] w-full max-w-md rounded-[2.5rem] p-8 text-white shadow-2xl relative">
                        <button onClick={closePaymentModal} disabled={isProcessing} className="absolute top-6 right-6 p-2 bg-white/5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50">
                            <X size={20} />
                        </button>

                        {/* STEP 1: IDENTIFIER */}
                        {modalStep === 'IDENTIFIER' && (
                            <form onSubmit={verifyIdentifier} className="space-y-6 animate-in slide-in-from-right-4">
                                <div>
                                    <h3 className="font-bold text-xl mb-1">Verify Identity</h3>
                                    <p className="text-slate-400 text-sm">Enter your Index or Reference Number to calculate your balance.</p>
                                </div>

                                <div>
                                    <label className="text-slate-400 font-bold text-xs uppercase tracking-widest block mb-2">Index / Reference Number</label>
                                    <div className="relative">
                                        <Fingerprint className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                                        <input
                                            type="text" required autoFocus
                                            value={identifierInput}
                                            // Force it to uppercase in React's memory right as they type!
                                            onChange={(e) => setIdentifierInput(e.target.value.toUpperCase())}
                                            className="w-full bg-slate-900 border border-white/10 rounded-xl pl-12 pr-4 py-4 text-lg font-bold text-white focus:border-[#EAB308] focus:ring-1 focus:ring-[#EAB308] outline-none transition-all uppercase"
                                            placeholder="e.g. UEB050..."
                                        />
                                    </div>
                                </div>

                                <button type="submit" disabled={isProcessing || !identifierInput} className="w-full bg-[#EAB308] text-[#0F172A] py-4 rounded-xl font-black flex items-center justify-center gap-2 hover:scale-[1.02] transition-transform disabled:opacity-50">
                                    {isProcessing ? <Loader2 className="animate-spin" /> : 'Continue'}
                                </button>
                            </form>
                        )}

                        {/* STEP 2: REGISTER QUICK PROFILE (Updated with Mandatory Fields) */}
                        {modalStep === 'REGISTER' && (
                            <form onSubmit={handleRegistration} className="space-y-4 animate-in slide-in-from-right-4">
                                <div>
                                    <div className="flex items-center gap-2 mb-1 text-[#EAB308]">
                                        <UserPlus size={20} />
                                        <h3 className="font-bold text-xl">New Member Record</h3>
                                    </div>
                                    <p className="text-slate-400 text-xs">ID <strong className="text-white">{identifierInput}</strong> not found. Provide details to record your payment.</p>
                                </div>

                                {/* Names */}
                                <div className="grid grid-cols-2 gap-3">
                                    <input placeholder="First Name" required value={regForm.firstName} onChange={e=>setRegForm({...regForm, firstName: e.target.value})} className="bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-[#EAB308]" />
                                    <input placeholder="Last Name" required value={regForm.lastName} onChange={e=>setRegForm({...regForm, lastName: e.target.value})} className="bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-[#EAB308]" />
                                </div>

                                {/* Phone and Level - Both Mandatory */}
                                <div className="grid grid-cols-2 gap-3">
                                    <input type="tel" placeholder="Phone Number" required value={regForm.phone} onChange={e=>setRegForm({...regForm, phone: e.target.value})} className="bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-[#EAB308]" />
                                    <input placeholder="Level (e.g. 100)" required value={regForm.level} onChange={e=>setRegForm({...regForm, level: e.target.value})} className="bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-[#EAB308]" />
                                </div>

                                {/* Programme - Mandatory */}
                                <input placeholder="Programme of Study" required value={regForm.programme} onChange={e=>setRegForm({...regForm, programme: e.target.value})} className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-[#EAB308]" />

                                {/* Email - Optional */}
                                <input type="email" placeholder="Email Address (Optional)" value={regForm.email} onChange={e=>setRegForm({...regForm, email: e.target.value})} className="w-full bg-slate-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-[#EAB308]" />

                                <button type="submit" disabled={isProcessing} className="w-full bg-[#EAB308] text-[#0F172A] py-3.5 rounded-xl font-black flex justify-center mt-4 hover:scale-[1.02]">
                                    {isProcessing ? <Loader2 className="animate-spin" /> : 'Save & Continue'}
                                </button>
                            </form>
                        )}

                        {/* STEP 3: CONFIRM & PAY */}
                        {modalStep === 'CONFIRM_AMOUNT' && verifiedMember && (
                            <form onSubmit={handlePayment} className="space-y-6 animate-in slide-in-from-right-4">
                                <h3 className="font-bold text-xl pr-8">Complete Payment</h3>

                                <div className="bg-white/5 p-4 rounded-xl border border-white/10 space-y-2">
                                    <div className="flex justify-between text-xs text-slate-400">
                                        <span>Paying As:</span>
                                        <span className="font-bold text-white">{verifiedMember.firstName} {verifiedMember.lastName}</span>
                                    </div>
                                    <div className="flex justify-between text-xs text-slate-400">
                                        <span>Item:</span>
                                        <span className="font-bold text-white text-right">{selectedBill.itemName}</span>
                                    </div>
                                </div>

                                <div>
                                    <label className="text-slate-400 font-bold text-xs uppercase block mb-2">Amount to Pay (GHS)</label>
                                    <div className="relative">
                                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#EAB308] font-black text-xl">GH¢</span>
                                        <input
                                            type="number" min="1" max={calculatedBalance} step="0.01" required
                                            value={payAmount} onChange={(e) => setPayAmount(e.target.value)}
                                            className="w-full bg-slate-900 border border-white/10 rounded-xl pl-14 pr-4 py-4 text-2xl font-black text-white focus:border-[#EAB308] outline-none"
                                        />
                                    </div>
                                    <p className="text-xs text-slate-500 font-medium text-right mt-2 flex justify-between">
                                        <span className="text-blue-400 cursor-pointer" onClick={() => setPayAmount(String(calculatedBalance))}>Pay Full</span>
                                        <span>Max Balance: GHS {calculatedBalance.toFixed(2)}</span>
                                    </p>
                                </div>

                                <button type="submit" disabled={isProcessing || Number(payAmount) <= 0 || Number(payAmount) > calculatedBalance} className="w-full bg-[#EAB308] text-[#0F172A] py-4 rounded-xl font-black flex items-center justify-center gap-2 hover:scale-[1.02] transition-transform shadow-lg shadow-yellow-500/20 disabled:opacity-50">
                                    {isProcessing ? <Loader2 className="animate-spin" size={20} /> : <Smartphone size={20} />}
                                    {isProcessing ? 'INITIALIZING...' : 'SECURE CHECKOUT'}
                                </button>
                            </form>
                        )}

                    </div>
                </div>
            )}
        </div>
    );
};

export default PublicPayments;