"use client";

// Public payment portal, identifier-first: the payer enters their index or
// reference number, then sees only the active bills applicable to them
// (BillConfiguration.levels vs their level) and completes Paystack checkout.
// Rendered inside PublicShell (see layout.tsx) in the warm editorial style.

import React, { useEffect, useState } from 'react';
import {
    ShieldCheck,
    CheckCircle2,
    Loader2,
    ChevronRight,
    UserPlus,
    ArrowLeft,
    Smartphone,
    RotateCcw,
} from 'lucide-react';
import { T } from '@/lib/public-theme';
import { billPayable } from '@/types';
import type { Member, DuesConfig } from '@/types';
import { logger } from '@/utils/logger';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;
const serif = { fontFamily: 'var(--font-display-active), Georgia, serif' };

type Step = 'IDENTIFIER' | 'REGISTER' | 'BILLS' | 'AMOUNT';

interface PaymentSuccessInfo {
    id: string;
}

function formatAmount(amount: number | string | undefined | null) {
    return `GH¢ ${Number(amount ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

const inputClass =
    'h-12 w-full rounded-[10px] border bg-white px-4 text-[15px] outline-none transition-shadow focus:border-[#6E1423] focus:ring-4 focus:ring-[#6E1423]/10';
const labelClass =
    'mb-2 block text-[11.5px] font-bold uppercase tracking-[0.14em]';

const PublicPayments = () => {
    const [dues, setDues] = useState<DuesConfig[]>([]);
    const [loadingBills, setLoadingBills] = useState(true);

    const [step, setStep] = useState<Step>('IDENTIFIER');
    const [isProcessing, setIsProcessing] = useState(false);
    const [flowError, setFlowError] = useState<string | null>(null);
    const [paymentSuccess, setPaymentSuccess] = useState<PaymentSuccessInfo | null>(null);

    const [identifierInput, setIdentifierInput] = useState('');
    const [verifiedMember, setVerifiedMember] = useState<Member | null>(null);
    // From the public member lookup: which active bills apply to this member
    // and how much they've paid toward each (keyed by bill id). Null when the
    // lookup failed — bills then fall back to the client-side level filter
    // with no paid indication.
    const [applicableIds, setApplicableIds] = useState<string[] | null>(null);
    const [billStatuses, setBillStatuses] = useState<Record<
        string,
        { totalPaid: number; status: 'FULL' | 'PARTIAL' | 'NONE' }
    > | null>(null);

    const [selectedBill, setSelectedBill] = useState<DuesConfig | null>(null);
    const [calculatedBalance, setCalculatedBalance] = useState<number>(0);
    const [payAmount, setPayAmount] = useState<string>('');

    const [regForm, setRegForm] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        programme: '',
        level: '',
    });

    // --- LOAD PAYSTACK SCRIPT ---
    useEffect(() => {
        const script = document.createElement('script');
        script.src = 'https://js.paystack.co/v2/inline.js';
        script.async = true;
        document.body.appendChild(script);
        return () => {
            document.body.removeChild(script);
        };
    }, []);

    // --- FETCH PUBLIC BILLS ---
    useEffect(() => {
        const fetchBills = async () => {
            setLoadingBills(true);
            try {
                const res = await fetch(`${API_BASE}/dues-config?isActive=true`);
                if (res.ok) {
                    const data = (await res.json()) as DuesConfig[];
                    setDues(data);
                }
            } catch (err) {
                logger.error('Failed to load bills:', err);
            } finally {
                setLoadingBills(false);
            }
        };
        void fetchBills();
    }, []);

    // Bills that apply to this member: the backend's answer when we have it,
    // else filtered client-side by level (a member without a level can't be
    // ruled out of any bill).
    const memberLevel =
        verifiedMember?.level != null ? String(verifiedMember.level) : '';
    const applicableBills = applicableIds
        ? dues.filter((bill) => applicableIds.includes(bill.id))
        : dues.filter(
              (bill) =>
                  !bill.levels?.length ||
                  !memberLevel ||
                  bill.levels.includes(memberLevel),
          );

    // Amount already paid toward a bill; null = unknown (lookup unavailable).
    const paidToward = (bill: DuesConfig): number | null =>
        billStatuses ? (billStatuses[bill.id]?.totalPaid ?? 0) : null;

    const isSettled = (bill: DuesConfig): boolean =>
        billStatuses?.[bill.id]?.status === 'FULL';

    const balanceFor = (bill: DuesConfig): number => {
        const paid = paidToward(bill);
        return paid === null
            ? billPayable(bill)
            : Math.max(0, billPayable(bill) - paid);
    };

    // --- STEP 1: FIND THE MEMBER ---
    const verifyIdentifier = async (e: React.FormEvent) => {
        e.preventDefault();
        const clean = identifierInput.trim();
        if (!clean) return;

        setIsProcessing(true);
        setFlowError(null);
        try {
            const res = await fetch(`${API_BASE}/members/${encodeURIComponent(clean)}`);

            if (res.ok) {
                const memberData = (await res.json()) as Member;
                setVerifiedMember(memberData);

                // Public member lookup: which bills apply and what's already
                // been paid toward each. Best-effort — without it, bills fall
                // back to the level filter and the backend still clamps the
                // charge to the true outstanding balance.
                try {
                    const lookupRes = await fetch(
                        `${API_BASE}/payments/verify-member/${encodeURIComponent(clean)}`,
                    );
                    if (lookupRes.ok) {
                        const lookup = (await lookupRes.json()) as {
                            found: boolean;
                            bills?: {
                                id: string;
                                totalPaid: number;
                                status: 'FULL' | 'PARTIAL' | 'NONE';
                            }[];
                        };
                        if (lookup.found && lookup.bills) {
                            setApplicableIds(lookup.bills.map((b) => b.id));
                            setBillStatuses(
                                Object.fromEntries(
                                    lookup.bills.map((b) => [
                                        b.id,
                                        { totalPaid: b.totalPaid, status: b.status },
                                    ]),
                                ),
                            );
                        }
                    }
                } catch (lookupErr) {
                    logger.error('Bill status lookup failed:', lookupErr);
                }

                setStep('BILLS');
            } else if (res.status === 404) {
                setStep('REGISTER');
            } else {
                setFlowError('Something went wrong verifying your ID. Please try again.');
            }
        } catch (error) {
            logger.error(error);
            setFlowError('Network error. Please check your connection and try again.');
        } finally {
            setIsProcessing(false);
        }
    };

    // --- STEP 2 (alt): QUICK REGISTER ---
    const handleRegistration = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsProcessing(true);
        setFlowError(null);

        try {
            const payload = {
                ...regForm,
                indexNumber: identifierInput,
            };

            const res = await fetch(`${API_BASE}/members`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                const error = (await res.json()) as { message?: string | string[] };
                const message = Array.isArray(error.message)
                    ? error.message.join(', ')
                    : error.message;
                throw new Error(message || 'Failed to register profile');
            }

            const newMember = (await res.json()) as Member;
            setVerifiedMember(newMember);
            // Brand-new record: nothing paid toward anything yet.
            setBillStatuses({});
            setStep('BILLS');
        } catch (error) {
            setFlowError(
                error instanceof Error ? error.message : 'Failed to register profile',
            );
        } finally {
            setIsProcessing(false);
        }
    };

    // --- STEP 3: PICK A BILL ---
    const selectBill = (bill: DuesConfig) => {
        const balance = balanceFor(bill);
        if (balance <= 0) {
            setFlowError(`You have already fully paid ${bill.itemName} (${bill.year}).`);
            return;
        }
        setFlowError(null);
        setSelectedBill(bill);
        setCalculatedBalance(balance);
        setPayAmount(String(balance));
        setStep('AMOUNT');
    };

    // --- STEP 4: PROCESS PAYMENT ---
    const handlePayment = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!verifiedMember || !selectedBill) return;

        if (Number(payAmount) <= 0 || Number(payAmount) > calculatedBalance) {
            setFlowError(
                `Please enter a valid amount. Maximum allowed is ${formatAmount(calculatedBalance)}.`,
            );
            return;
        }

        setIsProcessing(true);
        setFlowError(null);

        const payload = {
            memberIdentifier: verifiedMember.indexNumber || verifiedMember.referenceNumber,
            amount: Number(payAmount),
            paymentType: selectedBill.itemName,
            academicYear: String(selectedBill.year),
            purpose: `Public Portal Payment for ${selectedBill.itemName}`,
            paymentMethod: 'ONLINE',
            paymentChannel: 'PAYSTACK',
        };

        try {
            const initRes = await fetch(`${API_BASE}/payments/initialize`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!initRes.ok) {
                const errData = (await initRes.json().catch(() => null)) as {
                    message?: string | string[];
                } | null;
                logger.error('Backend Error Details:', errData);

                const errorMessage = Array.isArray(errData?.message)
                    ? errData.message.join(', ')
                    : errData?.message;

                throw new Error(errorMessage || 'Failed to initialize secure payment');
            }

            const { access_code, reference } = (await initRes.json()) as {
                access_code: string;
                reference: string;
            };
            const paystack = new window.PaystackPop();

            paystack.resumeTransaction(access_code, {
                onSuccess: () => {
                    // Confirm server-side right away instead of relying solely on
                    // the webhook: the backend re-verifies the reference with
                    // Paystack and records it idempotently, so this and the
                    // webhook can race safely. If this call fails (network,
                    // closed tab), the webhook still records the payment.
                    void fetch(`${API_BASE}/payments/confirm/${reference}`, { method: 'POST' })
                        .then((res) => {
                            // fetch resolves on 4xx/5xx — surface those too, or
                            // confirm failures are invisible in the console.
                            if (!res.ok)
                                logger.error(
                                    `Payment confirm failed (HTTP ${res.status}) for ref ${reference}; webhook remains the fallback`,
                                );
                        })
                        .catch((err) =>
                            logger.error(
                                'Payment confirm request failed; webhook remains the fallback:',
                                err,
                            ),
                        )
                        .finally(() => {
                            setIsProcessing(false);
                            setPaymentSuccess({ id: reference });
                        });
                },
                onCancel: () => setIsProcessing(false),
            });
        } catch (err) {
            logger.error('Full Error:', err);
            setFlowError(
                err instanceof Error ? err.message : 'Payment initialization failed',
            );
            setIsProcessing(false);
        }
    };

    const startOver = () => {
        setStep('IDENTIFIER');
        setIdentifierInput('');
        setVerifiedMember(null);
        setApplicableIds(null);
        setBillStatuses(null);
        setSelectedBill(null);
        setPayAmount('');
        setFlowError(null);
    };

    // --- SUCCESS VIEW ---
    if (paymentSuccess) {
        return (
            <section className="g-pad mx-auto w-full max-w-[560px] px-6 py-20 text-center">
                <div
                    className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full"
                    style={{ background: T.graduateBg, color: T.graduateText }}
                >
                    <CheckCircle2 size={40} />
                </div>
                <h1
                    className="m-0 mb-3 text-[34px] font-semibold leading-[1.1]"
                    style={{ ...serif, color: T.ink }}
                >
                    Payment successful
                </h1>
                <p className="m-0 mb-8 text-[15.5px] leading-[1.65]" style={{ color: T.muted }}>
                    Your payment has been recorded securely. A receipt with a QR
                    verification code is attached to your record.
                </p>

                <div
                    className="mb-6 rounded-2xl border p-6 text-left"
                    style={{ background: T.tint, borderColor: T.line }}
                >
                    <h2 className="m-0 mb-2 text-[16px] font-bold" style={{ color: T.inkCard }}>
                        Want your official receipt?
                    </h2>
                    <p className="m-0 mb-4 text-[14px] leading-[1.6]" style={{ color: T.body }}>
                        Create a member portal account with your index number to download
                        your receipt and track your payment history.
                    </p>
                    <a
                        href="/register"
                        className="inline-flex h-11 w-full items-center justify-center rounded-[10px] text-[14.5px] font-semibold text-white"
                        style={{ background: T.maroon }}
                    >
                        Create portal account
                    </a>
                </div>

                <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold hover:underline"
                    style={{ color: T.maroon }}
                >
                    <RotateCcw size={13} />
                    Make another payment
                </button>
            </section>
        );
    }

    // --- MAIN VIEW ---
    return (
        <section className="g-pad mx-auto w-full max-w-[640px] px-6 py-16">
            {/* Header */}
            <div className="mb-9 text-center">
                <div
                    className="mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11.5px] font-bold uppercase tracking-[0.16em]"
                    style={{ background: T.goldBadgeBg, color: T.goldText }}
                >
                    <ShieldCheck size={14} />
                    Secure payments · No login required
                </div>
                <h1
                    className="m-0 mb-3 text-[38px] font-semibold leading-[1.1] tracking-[-0.015em] max-[860px]:text-[30px]"
                    style={{ ...serif, color: T.ink }}
                >
                    Pay your dues &amp; fees
                </h1>
                <p className="m-0 mx-auto max-w-[34em] text-[15.5px] leading-[1.65]" style={{ color: T.muted }}>
                    Enter your index or reference number to see the bills that apply to
                    you, then check out securely with mobile money or card via Paystack.
                </p>
            </div>

            {/* STEP 1: IDENTIFIER */}
            {step === 'IDENTIFIER' && (
                <div
                    className="rounded-2xl border p-7 max-[860px]:p-5"
                    style={{ background: T.card, borderColor: T.line }}
                >
                    <form onSubmit={verifyIdentifier}>
                        <label htmlFor="pay-id" className={labelClass} style={{ color: T.faint }}>
                            Index / reference number
                        </label>
                        <div className="flex gap-3 max-[560px]:flex-col">
                            <input
                                id="pay-id"
                                required
                                autoFocus
                                className={`${inputClass} min-w-0 flex-1 font-mono max-[560px]:flex-none`}
                                style={{ borderColor: T.lineStrong, color: T.ink }}
                                placeholder="e.g. UEB050..."
                                value={identifierInput}
                                onChange={(e) => setIdentifierInput(e.target.value.toUpperCase())}
                                autoComplete="off"
                                spellCheck={false}
                            />
                            <button
                                type="submit"
                                disabled={isProcessing || !identifierInput.trim()}
                                className="inline-flex h-12 flex-none items-center justify-center gap-2 rounded-[10px] px-6 text-[15px] font-semibold text-white transition-colors disabled:opacity-50"
                                style={{ background: T.maroon }}
                                onMouseEnter={(e) => (e.currentTarget.style.background = T.maroonDark)}
                                onMouseLeave={(e) => (e.currentTarget.style.background = T.maroon)}
                            >
                                {isProcessing ? (
                                    <>
                                        <Loader2 size={17} className="animate-spin" />
                                        Checking…
                                    </>
                                ) : (
                                    'Continue'
                                )}
                            </button>
                        </div>
                        <p className="m-0 mt-3 text-[13px]" style={{ color: T.fainter }}>
                            You&#39;ll see only the bills that apply to you — some bills are
                            level-specific.
                        </p>
                    </form>
                </div>
            )}

            {/* STEP 2: QUICK REGISTER (identifier unknown) */}
            {step === 'REGISTER' && (
                <div
                    className="rounded-2xl border p-7 max-[860px]:p-5"
                    style={{ background: T.card, borderColor: T.line }}
                >
                    <div className="mb-5">
                        <div
                            className="mb-2 inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.16em]"
                            style={{ color: T.goldText }}
                        >
                            <UserPlus size={15} />
                            New member record
                        </div>
                        <p className="m-0 text-[14px] leading-[1.6]" style={{ color: T.body }}>
                            <span className="font-mono font-semibold">{identifierInput}</span>{' '}
                            isn&#39;t in our records yet. Provide your details so your payment
                            is recorded under your name.
                        </p>
                    </div>

                    <form onSubmit={handleRegistration} className="flex flex-col gap-4">
                        <div className="grid grid-cols-2 gap-3 max-[560px]:grid-cols-1">
                            <input
                                placeholder="First name"
                                required
                                value={regForm.firstName}
                                onChange={(e) => setRegForm({ ...regForm, firstName: e.target.value })}
                                className={inputClass}
                                style={{ borderColor: T.lineStrong, color: T.ink }}
                            />
                            <input
                                placeholder="Last name"
                                required
                                value={regForm.lastName}
                                onChange={(e) => setRegForm({ ...regForm, lastName: e.target.value })}
                                className={inputClass}
                                style={{ borderColor: T.lineStrong, color: T.ink }}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3 max-[560px]:grid-cols-1">
                            <input
                                type="tel"
                                placeholder="Phone number"
                                required
                                value={regForm.phone}
                                onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                                className={inputClass}
                                style={{ borderColor: T.lineStrong, color: T.ink }}
                            />
                            <input
                                placeholder="Level (e.g. 100)"
                                required
                                value={regForm.level}
                                onChange={(e) => setRegForm({ ...regForm, level: e.target.value })}
                                className={inputClass}
                                style={{ borderColor: T.lineStrong, color: T.ink }}
                            />
                        </div>
                        <input
                            placeholder="Programme of study"
                            required
                            value={regForm.programme}
                            onChange={(e) => setRegForm({ ...regForm, programme: e.target.value })}
                            className={inputClass}
                            style={{ borderColor: T.lineStrong, color: T.ink }}
                        />
                        <input
                            type="email"
                            placeholder="Email address (optional)"
                            value={regForm.email}
                            onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                            className={inputClass}
                            style={{ borderColor: T.lineStrong, color: T.ink }}
                        />

                        <div className="mt-1 flex items-center justify-between gap-3">
                            <button
                                type="button"
                                onClick={startOver}
                                className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold hover:underline"
                                style={{ color: T.faint }}
                            >
                                <ArrowLeft size={14} />
                                Back
                            </button>
                            <button
                                type="submit"
                                disabled={isProcessing}
                                className="inline-flex h-12 items-center justify-center gap-2 rounded-[10px] px-6 text-[15px] font-semibold text-white transition-colors disabled:opacity-50"
                                style={{ background: T.maroon }}
                            >
                                {isProcessing ? (
                                    <Loader2 size={17} className="animate-spin" />
                                ) : (
                                    'Save & continue'
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* STEP 3: APPLICABLE BILLS */}
            {step === 'BILLS' && verifiedMember && (
                <div
                    className="overflow-hidden rounded-2xl border"
                    style={{ background: T.card, borderColor: T.line }}
                >
                    <div className="p-7 pb-5 max-[860px]:p-5" style={{ background: T.tint }}>
                        <div
                            className="mb-2 text-[12px] font-bold uppercase tracking-[0.16em]"
                            style={{ color: T.goldText }}
                        >
                            Paying as
                        </div>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-[20px] font-bold" style={{ color: T.ink }}>
                                {verifiedMember.firstName} {verifiedMember.lastName}
                            </span>
                            <span className="font-mono text-[13.5px]" style={{ color: T.faint }}>
                                {verifiedMember.indexNumber || verifiedMember.referenceNumber}
                                {memberLevel && ` · Level ${memberLevel}`}
                            </span>
                        </div>
                    </div>

                    <div className="p-7 pt-5 max-[860px]:p-5">
                        {loadingBills ? (
                            <div className="flex justify-center py-8">
                                <Loader2 size={28} className="animate-spin" style={{ color: T.maroon }} />
                            </div>
                        ) : applicableBills.length > 0 ? (
                            <>
                                <div
                                    className="mb-3 text-[11.5px] font-bold uppercase tracking-[0.14em]"
                                    style={{ color: T.fainter }}
                                >
                                    Select a bill to pay
                                </div>
                                <div className="flex flex-col gap-2.5">
                                    {applicableBills.map((bill) => {
                                        const paid = paidToward(bill);
                                        const settled = isSettled(bill);
                                        return (
                                            <button
                                                key={bill.id}
                                                type="button"
                                                onClick={() => selectBill(bill)}
                                                disabled={settled}
                                                className="group flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3.5 text-left transition-colors hover:border-[#6E1423] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-[inherit]"
                                                style={{ borderColor: T.lineStrong }}
                                            >
                                                <span>
                                                    <span className="block text-[15px] font-semibold" style={{ color: T.inkCard }}>
                                                        {bill.itemName}
                                                    </span>
                                                    <span className="block text-[13px]" style={{ color: T.fainter }}>
                                                        {bill.year} · {formatAmount(billPayable(bill))}
                                                        {bill.feeBearer === 'MEMBER' &&
                                                            billPayable(bill) !== Number(bill.amount) && (
                                                                <> ({formatAmount(bill.amount)} + processing fees)</>
                                                            )}
                                                    </span>
                                                </span>
                                                {settled ? (
                                                    <span
                                                        className="inline-flex flex-none items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold uppercase tracking-[0.1em]"
                                                        style={{ background: T.graduateBg, color: T.graduateText }}
                                                    >
                                                        <CheckCircle2 size={12} />
                                                        Paid
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex flex-none items-center gap-2">
                                                        {paid !== null &&
                                                            (paid > 0 ? (
                                                                <span
                                                                    className="rounded-full px-2.5 py-1 text-[11.5px] font-bold"
                                                                    style={{ background: T.goldBadgeBg, color: T.goldText }}
                                                                >
                                                                    {formatAmount(balanceFor(bill))} left
                                                                </span>
                                                            ) : (
                                                                <span
                                                                    className="rounded-full px-2.5 py-1 text-[11.5px] font-bold uppercase tracking-[0.1em]"
                                                                    style={{ background: T.grantBg, color: T.grantText }}
                                                                >
                                                                    Not paid
                                                                </span>
                                                            ))}
                                                        <ChevronRight
                                                            size={17}
                                                            className="transition-transform group-hover:translate-x-0.5"
                                                            style={{ color: T.maroon }}
                                                        />
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        ) : (
                            <p className="m-0 text-[14.5px] leading-[1.65]" style={{ color: T.body }}>
                                No active bills apply to you right now.
                            </p>
                        )}
                    </div>

                    <div
                        className="flex items-center justify-between border-t px-7 py-4 max-[860px]:px-5"
                        style={{ borderColor: T.lineSoft }}
                    >
                        <button
                            type="button"
                            onClick={startOver}
                            className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold hover:underline"
                            style={{ color: T.faint }}
                        >
                            <ArrowLeft size={14} />
                            Not you? Start over
                        </button>
                    </div>
                </div>
            )}

            {/* STEP 4: CONFIRM & PAY */}
            {step === 'AMOUNT' && verifiedMember && selectedBill && (
                <div
                    className="rounded-2xl border p-7 max-[860px]:p-5"
                    style={{ background: T.card, borderColor: T.line }}
                >
                    <h2 className="m-0 mb-5 text-[22px] font-semibold" style={{ ...serif, color: T.ink }}>
                        Complete payment
                    </h2>

                    <div
                        className="mb-5 rounded-[12px] border px-4 py-3 text-[13.5px]"
                        style={{ borderColor: T.lineSoft, background: T.tint, color: T.body }}
                    >
                        <div className="flex justify-between gap-3 py-1">
                            <span style={{ color: T.fainter }}>Paying as</span>
                            <span className="font-semibold" style={{ color: T.inkCard }}>
                                {verifiedMember.firstName} {verifiedMember.lastName}
                            </span>
                        </div>
                        <div className="flex justify-between gap-3 py-1">
                            <span style={{ color: T.fainter }}>Bill</span>
                            <span className="text-right font-semibold" style={{ color: T.inkCard }}>
                                {selectedBill.itemName} · {selectedBill.year}
                            </span>
                        </div>
                    </div>

                    <form onSubmit={handlePayment}>
                        <label htmlFor="pay-amount" className={labelClass} style={{ color: T.faint }}>
                            Amount to pay (GH¢)
                        </label>
                        <input
                            id="pay-amount"
                            type="number"
                            min="1"
                            max={calculatedBalance}
                            step="0.01"
                            required
                            value={payAmount}
                            onChange={(e) => setPayAmount(e.target.value)}
                            className={`${inputClass} text-[20px] font-bold`}
                            style={{ borderColor: T.lineStrong, color: T.ink }}
                        />
                        <div className="mt-2 flex justify-between text-[13px]">
                            <button
                                type="button"
                                onClick={() => setPayAmount(String(calculatedBalance))}
                                className="font-semibold hover:underline"
                                style={{ color: T.maroon }}
                            >
                                Pay full amount
                            </button>
                            <span style={{ color: T.fainter }}>
                                Maximum: {formatAmount(calculatedBalance)}
                            </span>
                        </div>

                        <button
                            type="submit"
                            disabled={
                                isProcessing ||
                                Number(payAmount) <= 0 ||
                                Number(payAmount) > calculatedBalance
                            }
                            className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[10px] text-[15px] font-semibold text-white transition-colors disabled:opacity-50"
                            style={{ background: T.maroon }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = T.maroonDark)}
                            onMouseLeave={(e) => (e.currentTarget.style.background = T.maroon)}
                        >
                            {isProcessing ? (
                                <>
                                    <Loader2 size={18} className="animate-spin" />
                                    Initializing…
                                </>
                            ) : (
                                <>
                                    <Smartphone size={18} />
                                    Secure checkout
                                </>
                            )}
                        </button>

                        <div className="mt-4 flex items-center justify-between">
                            <button
                                type="button"
                                onClick={() => {
                                    setStep('BILLS');
                                    setFlowError(null);
                                }}
                                className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold hover:underline"
                                style={{ color: T.faint }}
                            >
                                <ArrowLeft size={14} />
                                Back to bills
                            </button>
                            <span className="text-[12.5px]" style={{ color: T.fainter }}>
                                Mobile money &amp; card via Paystack
                            </span>
                        </div>
                    </form>
                </div>
            )}

            {flowError && (
                <div
                    className="mt-4 rounded-[12px] border px-4 py-3 text-[14px] leading-[1.55]"
                    style={{ background: T.grantBg, borderColor: T.line, color: T.grantText }}
                >
                    {flowError}
                </div>
            )}
        </section>
    );
};

export default PublicPayments;
