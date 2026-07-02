"use client";

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation'; // <-- Import Next.js params hook
import { motion, AnimatePresence } from 'framer-motion';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import {
    faMagnifyingGlass,
    faCircleNotch,
    faVialCircleCheck,
    faTriangleExclamation,
    faFileInvoiceDollar,
    faCalendarDays,
    faUserTie,
    faCircleCheck,
    faFingerprint,
    faShieldHalved
} from '@fortawesome/free-solid-svg-icons';

// --- Theme Constants ---
const COLORS = {
    primary: "#6366f1",
    success: "#10b981",
    danger: "#f43f5e",
    base: "#f8fafc"
};

interface ResultRowProps {
    index?: number;
    icon: IconProp;
    label: string;
    val: React.ReactNode;
}

interface VerificationResult {
    valid: boolean;
    receiptNumber?: string;
    member?: string;
    amount?: number | string;
    paymentDate?: string;
    academicYear?: string;
    paymentType?: string;
    identifier?: string;
}

export default function VerifyReceiptPage() {
    // 1. Grab the dynamic segment from the URL (e.g., /verify-receipt/RCT-123)
    const params = useParams();
    const urlReceiptNo = params?.receiptNo as string | undefined;

    // 2. Initialize the state with the URL parameter if it exists
    const [receiptNo, setReceiptNo] = useState(urlReceiptNo || '');
    const [result, setResult] = useState<VerificationResult | null>(null);
    const [loading, setLoading] = useState(false);
    const [showModal, setShowModal] = useState(false);

    // 3. Extracted the core logic into a reusable async function
    const executeVerification = async (targetReceipt: string) => {
        const cleanReceiptNo = targetReceipt.trim();
        if (!cleanReceiptNo) return;

        setLoading(true);

        // Artificial delay for "Scanning" feel
        // await new Promise(resolve => setTimeout(resolve, 500));

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/verify/${cleanReceiptNo}`);

            if (!res.ok) {
                throw new Error(`HTTP error! status: ${res.status}`);
            }

            const data = await res.json();
            setResult(data);
        } catch (err) {
            console.error("Verification error:", err);
            setResult({valid: false});
        } finally {
            setLoading(false);
            setShowModal(true);
        }
    };

    // 4. Auto-trigger on page load if the URL has a receipt number
    useEffect(() => {
        if (urlReceiptNo) {
            // Buffer the execution to prevent the synchronous setLoading() cascading render
            const runAutoVerify = async () => {
                await Promise.resolve(); // Pushes execution to the next microtask queue
                executeVerification(urlReceiptNo);
            };

            runAutoVerify();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [urlReceiptNo]);

    // Manual button click handler
    const handleVerify = () => {
        executeVerification(receiptNo);
    };

    const handleCloseTab = () => {
        window.close();

        // If the window didn't close after 100ms, redirect them to the home page or a safe screen
        setTimeout(() => {
            window.location.href = '/'; // Or any other route
        }, 100);
    };

    return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 relative overflow-hidden font-sans selection:bg-indigo-500/30">

            {/* PROFESSIONAL TEXTURE: CYBER GRID */}
            <div className="absolute inset-0 z-0 opacity-40"
                 style={{
                     backgroundImage: `linear-gradient(#e2e8f0 1px, transparent 1px), linear-gradient(90deg, #e2e8f0 1px, transparent 1px)`,
                     backgroundSize: '40px 40px'
                 }}>
            </div>

            {/* DEPTH LAYER: RADIAL GRADIENT SPOTLIGHT */}
            <div className="absolute inset-0 z-0 bg-[radial-gradient(circle_at_50%_50%,_rgba(99,102,241,0.08)_0%,_transparent_50%)]"/>

            <div className="w-full max-w-lg relative z-10">
                {/* Header Section */}
                <div className="text-center mb-10">
                    <motion.div
                        initial={{opacity: 0, y: -10}}
                        animate={{opacity: 1, y: 0}}
                        className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 text-[10px] font-bold uppercase tracking-[0.2em] mb-6"
                    >
                        <FontAwesomeIcon icon={faShieldHalved} className="animate-pulse"/>
                        Encrypted Verification Portal
                    </motion.div>

                    <motion.h1
                        initial={{opacity: 0}}
                        animate={{opacity: 1}}
                        className="text-5xl font-black text-slate-900 tracking-tighter mb-3"
                    >
                        TRUST<span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-500 to-cyan-500">CORE</span>
                    </motion.h1>
                    <p className="text-slate-500 text-sm font-medium tracking-wide">Enter the unique transaction hash or receipt number.</p>
                </div>

                {/* Main Card with Glassmorphism */}
                <motion.div
                    initial={{opacity: 0, y: 20}}
                    animate={{opacity: 1, y: 0}}
                    className="relative group"
                >
                    <div className="absolute -inset-0.5 bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-[2.5rem] blur opacity-10 group-hover:opacity-30 transition duration-1000"></div>

                    <div className="relative bg-white/80 backdrop-blur-3xl border border-slate-200/60 rounded-[2.3rem] p-8 md:p-10 shadow-xl shadow-slate-200/50">
                        <div className="space-y-8">
                            <div className="relative">
                                <label className="text-[10px] uppercase font-bold text-slate-400 mb-3 block ml-1 tracking-widest">Global Registry ID</label>
                                <div className="relative group/input">
                                    <FontAwesomeIcon
                                        icon={faFingerprint}
                                        className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within/input:text-indigo-500 transition-colors"
                                    />
                                    <input
                                        className="w-full pl-14 pr-6 py-5 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-900 font-mono text-lg tracking-wider transition-all placeholder:text-slate-300"
                                        placeholder="RCT-000-000"
                                        value={receiptNo}
                                        onChange={(e) => setReceiptNo(e.target.value.toUpperCase())}
                                    />
                                </div>
                            </div>

                            <button
                                onClick={handleVerify}
                                disabled={loading || !receiptNo}
                                className="relative w-full overflow-hidden h-16 group bg-indigo-600 text-white shadow-indigo-200 shadow-lg rounded-2xl font-black uppercase tracking-tighter transition-all hover:scale-[1.01] active:scale-[0.98] disabled:opacity-50 disabled:grayscale"
                            >
                                <span className="relative z-10 flex items-center justify-center gap-3">
                                    {loading ? (
                                        <>
                                            <FontAwesomeIcon icon={faCircleNotch} spin/>
                                            Authenticating
                                        </>
                                    ) : (
                                        <>
                                            Verify Certificate
                                            <FontAwesomeIcon icon={faMagnifyingGlass} size="sm"/>
                                        </>
                                    )}
                                </span>

                                {loading && (
                                    <motion.div
                                        className="absolute inset-0 bg-white/20"
                                        initial={{x: "-100%"}}
                                        animate={{x: "100%"}}
                                        transition={{repeat: Infinity, duration: 1.5, ease: "linear"}}
                                    />
                                )}
                            </button>
                        </div>
                    </div>
                </motion.div>
            </div>

            {/* Result Modal */}
            <AnimatePresence>
                {showModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
                        <motion.div
                            initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}}
                            onClick={() => setShowModal(false)}
                            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        />

                        <motion.div
                            initial={{scale: 0.9, opacity: 0, rotateX: 15}}
                            animate={{scale: 1, opacity: 1, rotateX: 0}}
                            exit={{scale: 0.9, opacity: 0}}
                            className="relative w-full max-w-md bg-white border border-slate-100 rounded-[2.5rem] shadow-2xl overflow-hidden"
                        >
                            {result?.valid ? (
                                <div>
                                    <div className="bg-gradient-to-b from-emerald-50 to-transparent p-8 text-center relative">
                                        <motion.div
                                            initial={{scale: 0}} animate={{scale: 1}}
                                            className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-[0_0_30px_rgba(16,185,129,0.2)]"
                                        >
                                            <FontAwesomeIcon icon={faCircleCheck} className="text-white text-3xl"/>
                                        </motion.div>
                                        <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Authenticity Confirmed</h2>
                                        <p className="text-emerald-600 text-xs font-bold tracking-[0.2em] mt-1">SECURE BLOCKCHAIN RECORD</p>
                                    </div>

                                    <div className="px-8 pb-10 space-y-1">
                                        <p className="text-slate-900 text-center text-[18px] font-bold mb-4">{result.receiptNumber}</p>
                                        <ResultRow index={1} icon={faUserTie} label="Index/Ref. Number" val={result.identifier}/>
                                        <ResultRow index={1} icon={faUserTie} label="Name" val={result.member}/>
                                        <ResultRow
                                            index={2}
                                            icon={faFileInvoiceDollar}
                                            label="Amount Paid"
                                            val={`GH¢ ${Number(result.amount).toLocaleString('en-US', {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2
                                            })}`}
                                        />
                                        <ResultRow index={3} icon={faVialCircleCheck} label="Designation" val={`${result.paymentType} (${result.academicYear})`}/>
                                        <ResultRow icon={faCalendarDays} label="Date of Payment"
                                                   val={result?.paymentDate ? (
                                                       <span className="flex items-center gap-2">
                                                            <span>
                                                                {new Date(result.paymentDate).toLocaleDateString('en-US', {
                                                                    year: 'numeric',
                                                                    month: 'short',
                                                                    day: 'numeric'
                                                                })}
                                                            </span>
                                                            <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                                                            <span className="text-[14px] font-bold text-slate-500">
                                                                {new Date(result.paymentDate).toLocaleTimeString('en-US', {
                                                                    hour: '2-digit',
                                                                    minute: '2-digit'
                                                                })}
                                                            </span>
                                                        </span>
                                                   ) : (
                                                       "N/A"
                                                   )
                                                   }
                                        />

                                        <motion.button
                                            initial={{opacity: 0}} animate={{opacity: 1}} transition={{delay: 0.6}}
                                            onClick={handleCloseTab} // <-- Updated this line
                                            className="w-full mt-5 bg-slate-50 hover:bg-slate-100 text-slate-800 py-4 rounded-2xl font-bold transition-all border border-slate-200"
                                        >
                                            CLOSE
                                        </motion.button>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-10 text-center">
                                    <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-6 border border-rose-100">
                                        <FontAwesomeIcon icon={faTriangleExclamation} size="2x" className="animate-bounce"/>
                                    </div>
                                    <h2 className="text-2xl font-black text-slate-900 uppercase mb-2">Verification Failed</h2>
                                    <p className="text-slate-500 text-sm leading-relaxed mb-8">
                                        Receipt Number <span className="text-rose-600 font-mono underline">{receiptNo}</span> does not exist in our authoritative ledger.
                                    </p>
                                    <button
                                        onClick={() => setShowModal(false)}
                                        className="w-full bg-rose-600 text-white py-4 rounded-2xl font-bold hover:bg-rose-500 transition-all shadow-lg shadow-rose-200"
                                    >
                                        Try Different ID
                                    </button>
                                </div>
                            )}
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}

function ResultRow({index, icon, label, val}: ResultRowProps) {
    return (
        <motion.div
            initial={{opacity: 0, x: -10}}
            animate={{opacity: 1, x: 0}}
            transition={{delay: index ? 0.1 * index : 0}}
            className="flex items-center justify-between py-4 border-b border-slate-100 last:border-0"
        >
            <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-slate-500 border border-slate-100">
                    <FontAwesomeIcon icon={icon} size="sm"/>
                </div>
                <div>
                    <p className="text-[12px] font-black uppercase text-slate-400 tracking-widest leading-none mb-1">{label}</p>
                    <p className="font-bold text-slate-800 tracking-tight">{val || "N/A"}</p>
                </div>
            </div>
        </motion.div>
    );
}