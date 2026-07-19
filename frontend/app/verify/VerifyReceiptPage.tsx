"use client";

import React, {useState} from 'react';
import Image from 'next/image';
import {motion, AnimatePresence} from 'framer-motion';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {IconProp} from '@fortawesome/fontawesome-svg-core';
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
import { logger } from '@/utils/logger';

interface ResultRowProps {
    index?: number; // Made optional with ? just in case you don't always pass it
    icon: IconProp;      // We can use the specific icon type from FontAwesome if preferred, but 'any' is common for IconProp here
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
    const [receiptNo, setReceiptNo] = useState('');
    const [result, setResult] = useState<VerificationResult | null>(null);
    const [loading, setLoading] = useState(false);
    const [showModal, setShowModal] = useState(false);

    const handleVerify = async () => {
        // 1. Sanitize the input before sending it to the backend
        const cleanReceiptNo = receiptNo.trim();
        if (!cleanReceiptNo) return;

        setLoading(true);

        // Artificial delay for "Scanning" feel
        await new Promise(resolve => setTimeout(resolve, 500));

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments/verify/${cleanReceiptNo}`);

            // 2. Catch actual server/network crashes (404, 500)
            if (!res.ok) {
                throw new Error(`HTTP error! status: ${res.status}`);
            }

            const data = await res.json();

            // 3. FIX: Just pass the data exactly as the backend sent it!
            // If the backend says data.valid is false, it stays false.
            setResult(data);

        } catch (err) {
            // Fallback if the server completely crashed or network failed
            logger.error("Verification error:", err);
            setResult({valid: false});
        } finally {
            setLoading(false);
            setShowModal(true);
        }
    };

    return (
        // Changed bg to slate-50 (off-white)
        <div
            className="min-h-screen bg-slate-50 flex items-center justify-center p-6 relative overflow-hidden font-sans selection:bg-indigo-500/30">

            {/* 1. PROFESSIONAL TEXTURE: CYBER GRID (Light Mode) */}
            <div className="absolute inset-0 z-0 opacity-40"
                 style={{
                     backgroundImage: `linear-gradient(#e2e8f0 1px, transparent 1px), linear-gradient(90deg, #e2e8f0 1px, transparent 1px)`,
                     backgroundSize: '40px 40px'
                 }}>
            </div>

            {/* 2. DEPTH LAYER: RADIAL GRADIENT SPOTLIGHT */}
            <div
                className="absolute inset-0 z-0 bg-[radial-gradient(circle_at_50%_50%,_rgba(99,102,241,0.08)_0%,_transparent_50%)]"/>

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
                        TRUST<span
                        className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-500 to-cyan-500">CORE</span>
                    </motion.h1>
                    <p className="text-slate-500 text-sm font-medium tracking-wide">Enter the unique transaction hash or
                        receipt number.</p>
                </div>

                {/* Main Card with Glassmorphism (Light Mode) */}
                <motion.div
                    initial={{opacity: 0, y: 20}}
                    animate={{opacity: 1, y: 0}}
                    className="relative group"
                >
                    <div
                        className="absolute -inset-0.5 bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-[2.5rem] blur opacity-10 group-hover:opacity-30 transition duration-1000"></div>

                    {/* Adjusted card bg to white and border to slate-200 */}
                    <div
                        className="relative bg-white/80 backdrop-blur-3xl border border-slate-200/60 rounded-[2.3rem] p-8 md:p-10 shadow-xl shadow-slate-200/50">
                        <div className="space-y-8">
                            <div className="relative">
                                <label
                                    className="text-[10px] uppercase font-bold text-slate-400 mb-3 block ml-1 tracking-widest">Global
                                    Registry ID</label>
                                <div className="relative group/input">
                                    <FontAwesomeIcon
                                        icon={faFingerprint}
                                        className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within/input:text-indigo-500 transition-colors"
                                    />
                                    {/* Adjusted input for light theme */}
                                    <input
                                        className="w-full pl-14 pr-6 py-5 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-900 font-mono text-lg tracking-wider transition-all placeholder:text-slate-300"
                                        placeholder="RCT-000-000"
                                        value={receiptNo}
                                        onChange={(e) => setReceiptNo(e.target.value.toUpperCase())}
                                    />
                                </div>
                            </div>

                            {/* Adjusted button to Indigo so it pops against the white card */}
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

                                {/* 3. ANIMATION: LASER SCAN LINE */}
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

                <div className="mt-10 text-center text-xs font-medium text-slate-400">
                    Developed by{' '}
                    <a
                        href="https://www.zeneins.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="whitespace-nowrap font-semibold text-slate-500 transition-colors hover:text-indigo-600"
                    >
                        <Image
                            src="/zeneins.svg"
                            alt=""
                            width={14}
                            height={14}
                            className="mr-1 inline-block align-[-3px] rounded-[3px]"
                        />
                        Zeneins
                    </a>
                </div>
            </div>

            {/* Result Modal */}
            <AnimatePresence>
                {showModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
                        {/* Overlay made slightly lighter */}
                        <motion.div
                            initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}}
                            onClick={() => setShowModal(false)}
                            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        />

                        {/* Modal card changed to white */}
                        <motion.div
                            initial={{scale: 0.9, opacity: 0, rotateX: 15}}
                            animate={{scale: 1, opacity: 1, rotateX: 0}}
                            exit={{scale: 0.9, opacity: 0}}
                            className="relative w-full max-w-md bg-white border border-slate-100 rounded-[2.5rem] shadow-2xl overflow-hidden"
                        >
                            {result?.valid ? (
                                <div>
                                    <div
                                        className="bg-gradient-to-b from-emerald-50 to-transparent p-8 text-center relative">
                                        <motion.div
                                            initial={{scale: 0}} animate={{scale: 1}}
                                            className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-[0_0_30px_rgba(16,185,129,0.2)]"
                                        >
                                            <FontAwesomeIcon icon={faCircleCheck} className="text-white text-3xl"/>
                                        </motion.div>
                                        <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Authenticity
                                            Confirmed</h2>
                                        <p className="text-emerald-600 text-xs font-bold tracking-[0.2em] mt-1">SECURE
                                            BLOCKCHAIN RECORD</p>
                                    </div>

                                    <div className="px-8 pb-10 space-y-1">
                                        {/* 4. MOTION: STAGGERED LIST APPEARANCE */}
                                        <p className="text-slate-900 text-center text-[18px] font-bold mb-4">{result.receiptNumber}</p>
                                        <ResultRow index={1} icon={faUserTie} label="Index/Ref. Number"
                                                   val={result.identifier}/>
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
                                        <ResultRow index={3} icon={faVialCircleCheck} label="Designation"
                                                   val={`${result.paymentType} (${result.academicYear})`}/>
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
                                            onClick={() => setShowModal(false)}
                                            className="w-full mt-5 bg-slate-50 hover:bg-slate-100 text-slate-800 py-4 rounded-2xl font-bold transition-all border border-slate-200"
                                        >
                                            CLOSE
                                        </motion.button>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-10 text-center">
                                    <div
                                        className="w-20 h-20 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-6 border border-rose-100">
                                        <FontAwesomeIcon icon={faTriangleExclamation} size="2x"
                                                         className="animate-bounce"/>
                                    </div>
                                    <h2 className="text-2xl font-black text-slate-900 uppercase mb-2">Verification
                                        Failed</h2>
                                    <p className="text-slate-500 text-sm leading-relaxed mb-8">
                                        Receipt Number <span
                                        className="text-rose-600 font-mono underline">{receiptNo}</span> does not exist
                                        in our authoritative ledger.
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
            transition={{delay: index ? 0.1 * index : 0}} // Added safety check for index
            className="flex items-center justify-between py-4 border-b border-slate-100 last:border-0"
        >
            <div className="flex items-center gap-4">
                <div
                    className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-slate-500 border border-slate-100">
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