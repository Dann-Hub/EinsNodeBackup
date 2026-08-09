"use client";

// Receipt verification — shared by the public /verify and /verify/[receiptNo]
// routes (wrapped in PublicShell there) and embedded bare in the admin
// dashboard's "Receipt Trust" tab, so it must not render its own page chrome.
//
// Three lookup paths: type a receipt number, scan the receipt's QR code with
// the device camera, or search by index/reference number — which lists the
// bills applicable to that member (level-targeted bills are filtered out) and
// reports the selected bill's settlement status, part payments included.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useBranding } from '@/context/BrandingContext';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ShieldCheck,
    Loader2,
    CheckCircle2,
    XCircle,
    Copy,
    Check,
    Link2,
    RotateCcw,
    TimerReset,
    WifiOff,
    ScanLine,
    UserSearch,
    ReceiptText,
    CircleDashed,
    ChevronRight,
} from 'lucide-react';
import { T } from '@/lib/public-theme';
import { logger } from '@/utils/logger';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;
const RECENT_KEY = 'verify-recent';
const serif = { fontFamily: 'var(--font-display-active), Georgia, serif' };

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

interface MemberBill {
    id: string;
    itemName: string;
    year: string;
    amount: number | null;
}

interface MemberLookup {
    found: boolean;
    member?: string;
    identifier?: string;
    bills?: MemberBill[];
}

interface MemberVerification {
    found: boolean;
    member?: string;
    identifier?: string;
    paymentType?: string;
    academicYear?: string;
    billAmount?: number | null;
    totalPaid?: number;
    status?: 'FULL' | 'PARTIAL' | 'NONE';
    payments?: {
        receiptNumber: string | null;
        amount: number | string;
        paymentDate: string;
        paymentMethod?: string;
    }[];
}

type Outcome =
    | 'idle'
    | 'loading'
    | 'verified'
    | 'not-found'
    | 'member-bills'
    | 'member-result'
    | 'member-not-found'
    | 'rate-limited'
    | 'error';

type Mode = 'receipt' | 'member';

// What the failed attempt was, so the offline-error card can retry it.
type Request =
    | { kind: 'receipt'; receiptNo: string }
    | { kind: 'member-lookup'; identifier: string }
    | { kind: 'member-status'; identifier: string; bill: MemberBill };

interface RecentEntry {
    receiptNo: string;
    valid: boolean;
}

function loadRecent(): RecentEntry[] {
    try {
        const raw = window.localStorage.getItem(RECENT_KEY);
        return raw ? (JSON.parse(raw) as RecentEntry[]) : [];
    } catch {
        return [];
    }
}

function formatAmount(amount: number | string | undefined | null) {
    return `GH¢ ${Number(amount ?? 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

// QR payloads are the receipt's verification URL (…/verify/RCT-…), but accept
// a bare receipt number too.
function receiptNoFromQr(text: string): string {
    const trimmed = text.trim();
    const match = trimmed.match(/\/verify\/([^/?#]+)/i);
    return decodeURIComponent(match ? match[1] : trimmed).toUpperCase();
}

export default function VerifyReceiptPage() {
    const brand = useBranding();
    const params = useParams();
    const rawParam = params?.receiptNo;
    const urlReceiptNo =
        typeof rawParam === 'string' ? decodeURIComponent(rawParam) : undefined;

    const [mode, setMode] = useState<Mode>('receipt');
    const [receiptNo, setReceiptNo] = useState(urlReceiptNo ?? '');
    const [checkedNo, setCheckedNo] = useState('');
    const [outcome, setOutcome] = useState<Outcome>('idle');
    const [result, setResult] = useState<VerificationResult | null>(null);
    const [recent, setRecent] = useState<RecentEntry[]>([]);
    const [copied, setCopied] = useState<'number' | 'link' | null>(null);
    const [lastRequest, setLastRequest] = useState<Request | null>(null);

    // Member-search mode
    const [memberId, setMemberId] = useState('');
    const [checkedMemberId, setCheckedMemberId] = useState('');
    const [memberLookup, setMemberLookup] = useState<MemberLookup | null>(null);
    const [memberResult, setMemberResult] = useState<MemberVerification | null>(null);

    // Camera scanning
    const [scanning, setScanning] = useState(false);
    const [scanError, setScanError] = useState<string | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const scanSessionRef = useRef(0);

    // Deferred so hydration completes against the server-rendered empty list.
    useEffect(() => {
        let cancelled = false;
        queueMicrotask(() => {
            if (!cancelled) setRecent(loadRecent());
        });
        return () => {
            cancelled = true;
        };
    }, []);

    // Only the public route owns the address bar; the dashboard embed must
    // leave the /dashboard URL alone.
    const syncUrl = (path: string) => {
        if (window.location.pathname.startsWith('/verify')) {
            window.history.replaceState(null, '', path);
        }
    };

    const stopScanning = useCallback(() => {
        scanSessionRef.current += 1;
        const stream = videoRef.current?.srcObject as MediaStream | null;
        stream?.getTracks().forEach((t) => t.stop());
        if (videoRef.current) videoRef.current.srcObject = null;
        setScanning(false);
    }, []);

    useEffect(() => stopScanning, [stopScanning]);

    const executeVerification = useCallback(
        async (target: string) => {
            const clean = target.trim().toUpperCase();
            if (!clean) return;

            stopScanning();
            setMode('receipt');
            setReceiptNo(clean);
            setCheckedNo(clean);
            setLastRequest({ kind: 'receipt', receiptNo: clean });
            setOutcome('loading');
            setResult(null);
            setMemberResult(null);

            try {
                const res = await fetch(
                    `${API_BASE}/payments/verify/${encodeURIComponent(clean)}`,
                );
                if (res.status === 429) {
                    setOutcome('rate-limited');
                    return;
                }
                if (!res.ok) {
                    throw new Error(`HTTP error! status: ${res.status}`);
                }

                const data = (await res.json()) as VerificationResult;
                setResult(data);
                setOutcome(data.valid ? 'verified' : 'not-found');
                syncUrl(`/verify/${encodeURIComponent(clean)}`);

                setRecent((prev) => {
                    const next = [
                        { receiptNo: clean, valid: !!data.valid },
                        ...prev.filter((e) => e.receiptNo !== clean),
                    ].slice(0, 5);
                    try {
                        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
                    } catch {
                        /* storage unavailable (private mode) — history just won't persist */
                    }
                    return next;
                });
            } catch (err) {
                logger.error('Verification error:', err);
                setOutcome('error');
            }
        },
        [stopScanning],
    );

    const executeMemberLookup = useCallback(async (identifier: string) => {
        const clean = identifier.trim();
        if (!clean) return;

        setCheckedMemberId(clean);
        setLastRequest({ kind: 'member-lookup', identifier: clean });
        setOutcome('loading');
        setResult(null);
        setMemberLookup(null);
        setMemberResult(null);
        syncUrl('/verify');

        try {
            const res = await fetch(
                `${API_BASE}/payments/verify-member/${encodeURIComponent(clean)}`,
            );
            if (res.status === 429) {
                setOutcome('rate-limited');
                return;
            }
            if (!res.ok) {
                throw new Error(`HTTP error! status: ${res.status}`);
            }

            const data = (await res.json()) as MemberLookup;
            if (!data.found) {
                setOutcome('member-not-found');
                return;
            }
            setMemberLookup(data);
            setOutcome('member-bills');
        } catch (err) {
            logger.error('Member lookup error:', err);
            setOutcome('error');
        }
    }, []);

    const executeMemberStatus = useCallback(
        async (identifier: string, bill: MemberBill) => {
            setLastRequest({ kind: 'member-status', identifier, bill });
            setOutcome('loading');
            setMemberResult(null);

            try {
                const query = new URLSearchParams({
                    paymentType: bill.itemName,
                    academicYear: bill.year,
                });
                const res = await fetch(
                    `${API_BASE}/payments/verify-member/${encodeURIComponent(identifier)}?${query}`,
                );
                if (res.status === 429) {
                    setOutcome('rate-limited');
                    return;
                }
                if (!res.ok) {
                    throw new Error(`HTTP error! status: ${res.status}`);
                }

                const data = (await res.json()) as MemberVerification;
                if (!data.found) {
                    setOutcome('member-not-found');
                    return;
                }
                setMemberResult(data);
                setOutcome('member-result');
            } catch (err) {
                logger.error('Member verification error:', err);
                setOutcome('error');
            }
        },
        [],
    );

    const retryLast = () => {
        if (!lastRequest) return;
        if (lastRequest.kind === 'receipt') {
            executeVerification(lastRequest.receiptNo);
        } else if (lastRequest.kind === 'member-lookup') {
            executeMemberLookup(lastRequest.identifier);
        } else {
            executeMemberStatus(lastRequest.identifier, lastRequest.bill);
        }
    };

    // Arriving via a receipt's QR code (/verify/RCT-...) verifies immediately.
    // Deferred a tick so the state cascade starts after hydration.
    useEffect(() => {
        if (!urlReceiptNo) return;
        const timer = setTimeout(() => executeVerification(urlReceiptNo), 0);
        return () => clearTimeout(timer);
    }, [urlReceiptNo, executeVerification]);

    const startScanning = async () => {
        setScanError(null);
        setOutcome('idle');
        setResult(null);
        setMemberResult(null);

        if (!navigator.mediaDevices?.getUserMedia) {
            setScanError('Camera access is not supported by this browser.');
            return;
        }

        const session = ++scanSessionRef.current;
        setScanning(true);

        try {
            const [stream, { default: jsQR }] = await Promise.all([
                navigator.mediaDevices.getUserMedia({
                    video: { facingMode: 'environment' },
                    audio: false,
                }),
                import('jsqr'),
            ]);

            if (session !== scanSessionRef.current || !videoRef.current) {
                stream.getTracks().forEach((t) => t.stop());
                return;
            }

            const video = videoRef.current;
            video.srcObject = stream;
            await video.play();

            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d', { willReadFrequently: true });

            const tick = () => {
                if (session !== scanSessionRef.current) return;
                if (ctx && video.readyState >= video.HAVE_CURRENT_DATA) {
                    canvas.width = video.videoWidth;
                    canvas.height = video.videoHeight;
                    ctx.drawImage(video, 0, 0);
                    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const code = jsQR(frame.data, frame.width, frame.height);
                    if (code?.data) {
                        executeVerification(receiptNoFromQr(code.data));
                        return;
                    }
                }
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        } catch (err) {
            logger.error('Camera error:', err);
            stopScanning();
            setScanError(
                'Could not open the camera. Allow camera access and try again.',
            );
        }
    };

    const reset = () => {
        setOutcome('idle');
        setResult(null);
        setMemberLookup(null);
        setMemberResult(null);
        setReceiptNo('');
        setMemberId('');
        syncUrl('/verify');
    };

    const copy = async (kind: 'number' | 'link', text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(kind);
            setTimeout(() => setCopied((c) => (c === kind ? null : c)), 1600);
        } catch (err) {
            logger.error('Clipboard error:', err);
        }
    };

    const clearRecent = () => {
        setRecent([]);
        try {
            window.localStorage.removeItem(RECENT_KEY);
        } catch {
            /* ignore */
        }
    };

    const loading = outcome === 'loading';

    const modeTabs: { id: Mode; label: string; icon: React.ReactNode }[] = [
        { id: 'receipt', label: 'Receipt number', icon: <ReceiptText size={15} /> },
        { id: 'member', label: 'Index / reference no.', icon: <UserSearch size={15} /> },
    ];

    return (
        <section className="g-pad mx-auto w-full max-w-[640px] px-6 py-16">
            {/* Header */}
            <div className="mb-9 text-center">
                <div
                    className="mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11.5px] font-bold uppercase tracking-[0.16em]"
                    style={{ background: T.goldBadgeBg, color: T.goldText }}
                >
                    <ShieldCheck size={14} />
                    Receipt verification
                </div>
                <h1
                    className="m-0 mb-3 text-[38px] font-semibold leading-[1.1] tracking-[-0.015em] max-[860px]:text-[30px]"
                    style={{ ...serif, color: T.ink }}
                >
                    Verify a payment receipt
                </h1>
                <p className="m-0 mx-auto max-w-[36em] text-[15.5px] leading-[1.65]" style={{ color: T.muted }}>
                    Confirm a receipt was genuinely issued by {brand.name} — scan the QR code
                    on the receipt, enter its number, or look up a member&#39;s index or
                    reference number to check their payment status on a bill.
                </p>
            </div>

            {/* Lookup card */}
            <div
                className="rounded-2xl border p-7 max-[860px]:p-5"
                style={{ background: T.card, borderColor: T.line }}
            >
                {/* Mode tabs */}
                <div
                    className="mb-6 inline-flex rounded-full border p-1 max-[560px]:flex max-[560px]:w-full"
                    style={{ borderColor: T.lineStrong, background: T.tint }}
                >
                    {modeTabs.map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                                setMode(tab.id);
                                stopScanning();
                                setScanError(null);
                            }}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-semibold transition-colors max-[560px]:flex-1 max-[560px]:justify-center max-[560px]:px-2 max-[560px]:text-[12px]"
                            style={
                                mode === tab.id
                                    ? { background: T.maroon, color: '#fff' }
                                    : { color: T.body }
                            }
                        >
                            {tab.icon}
                            {tab.label}
                        </button>
                    ))}
                </div>

                {mode === 'receipt' ? (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            executeVerification(receiptNo);
                        }}
                    >
                        <label
                            htmlFor="receipt-no"
                            className="mb-2 block text-[11.5px] font-bold uppercase tracking-[0.14em]"
                            style={{ color: T.faint }}
                        >
                            Receipt number
                        </label>
                        <div className="flex gap-3 max-[560px]:flex-col">
                            <input
                                id="receipt-no"
                                className="h-12 min-w-0 flex-1 rounded-[10px] border bg-[var(--brand-card)] px-4 font-mono text-[16px] tracking-[0.06em] outline-none transition-shadow focus:border-[#6E1423] focus:ring-4 focus:ring-[#6E1423]/10 max-[560px]:flex-none"
                                style={{ borderColor: T.lineStrong, color: T.ink }}
                                placeholder="RCT-000-000"
                                value={receiptNo}
                                onChange={(e) => setReceiptNo(e.target.value.toUpperCase())}
                                autoComplete="off"
                                spellCheck={false}
                            />
                            <div className="flex flex-none gap-3">
                                <button
                                    type="submit"
                                    disabled={loading || !receiptNo.trim()}
                                    className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[10px] px-6 text-[15px] font-semibold text-white transition-colors disabled:opacity-50"
                                    style={{ background: T.maroon }}
                                    onMouseEnter={(e) => (e.currentTarget.style.background = T.maroonDark)}
                                    onMouseLeave={(e) => (e.currentTarget.style.background = T.maroon)}
                                >
                                    {loading ? (
                                        <>
                                            <Loader2 size={17} className="animate-spin" />
                                            Checking…
                                        </>
                                    ) : (
                                        'Verify'
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={scanning ? stopScanning : startScanning}
                                    className="inline-flex h-12 items-center justify-center gap-2 rounded-[10px] border bg-[var(--brand-card)] px-4 text-[14px] font-semibold transition-colors hover:border-[#6E1423]"
                                    style={{ borderColor: T.lineStrong, color: T.maroon }}
                                    title="Scan the QR code on the receipt"
                                >
                                    <ScanLine size={17} />
                                    {scanning ? 'Stop' : 'Scan QR'}
                                </button>
                            </div>
                        </div>

                        {scanError && (
                            <p className="m-0 mt-3 text-[13px]" style={{ color: T.grantText }}>
                                {scanError}
                            </p>
                        )}

                        {scanning && (
                            <div
                                className="relative mt-4 overflow-hidden rounded-[14px] border"
                                style={{ borderColor: T.lineStrong, background: '#14090c' }}
                            >
                                <video
                                    ref={videoRef}
                                    className="block max-h-[320px] w-full object-cover"
                                    playsInline
                                    muted
                                />
                                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                    <div
                                        className="h-[180px] w-[180px] rounded-[18px] border-2"
                                        style={{ borderColor: 'rgba(255,255,255,0.75)' }}
                                    />
                                </div>
                                <div
                                    className="absolute bottom-0 left-0 right-0 py-2 text-center text-[12.5px] font-semibold text-white"
                                    style={{ background: 'rgba(20,9,12,0.65)' }}
                                >
                                    Point the camera at the QR code on the receipt
                                </div>
                            </div>
                        )}
                    </form>
                ) : (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            executeMemberLookup(memberId);
                        }}
                    >
                        <label
                            htmlFor="member-id"
                            className="mb-2 block text-[11.5px] font-bold uppercase tracking-[0.14em]"
                            style={{ color: T.faint }}
                        >
                            Index / reference number
                        </label>
                        <div className="flex gap-3 max-[560px]:flex-col">
                            <input
                                id="member-id"
                                className="h-12 min-w-0 flex-1 rounded-[10px] border bg-[var(--brand-card)] px-4 font-mono text-[15px] outline-none transition-shadow focus:border-[#6E1423] focus:ring-4 focus:ring-[#6E1423]/10 max-[560px]:flex-none"
                                style={{ borderColor: T.lineStrong, color: T.ink }}
                                placeholder="e.g. UE20250001"
                                value={memberId}
                                onChange={(e) => setMemberId(e.target.value.toUpperCase())}
                                autoComplete="off"
                                spellCheck={false}
                            />
                            <button
                                type="submit"
                                disabled={loading || !memberId.trim()}
                                className="inline-flex h-12 flex-none items-center justify-center gap-2 rounded-[10px] px-6 text-[15px] font-semibold text-white transition-colors disabled:opacity-50"
                                style={{ background: T.maroon }}
                                onMouseEnter={(e) => (e.currentTarget.style.background = T.maroonDark)}
                                onMouseLeave={(e) => (e.currentTarget.style.background = T.maroon)}
                            >
                                {loading ? (
                                    <>
                                        <Loader2 size={17} className="animate-spin" />
                                        Searching…
                                    </>
                                ) : (
                                    'Find member'
                                )}
                            </button>
                        </div>
                        <p className="m-0 mt-3 text-[13px]" style={{ color: T.fainter }}>
                            You&#39;ll pick which bill to check after the member is found —
                            only bills that apply to them are shown.
                        </p>
                    </form>
                )}

                {mode === 'receipt' && recent.length > 0 && (
                    <div className="mt-5 border-t pt-4" style={{ borderColor: T.lineSoft }}>
                        <div className="mb-2.5 flex items-center justify-between">
                            <span
                                className="text-[11.5px] font-bold uppercase tracking-[0.14em]"
                                style={{ color: T.fainter }}
                            >
                                Recent checks
                            </span>
                            <button
                                type="button"
                                onClick={clearRecent}
                                className="text-[12.5px] font-semibold hover:underline"
                                style={{ color: T.faint }}
                            >
                                Clear
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {recent.map((entry) => (
                                <button
                                    key={entry.receiptNo}
                                    type="button"
                                    onClick={() => executeVerification(entry.receiptNo)}
                                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[12.5px] transition-colors hover:border-[#6E1423]"
                                    style={{ borderColor: T.lineStrong, color: T.body }}
                                >
                                    <span
                                        className="h-1.5 w-1.5 rounded-full"
                                        style={{ background: entry.valid ? T.graduateText : T.grantText }}
                                    />
                                    {entry.receiptNo}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Results */}
            <AnimatePresence mode="wait">
                {outcome === 'verified' && result && (
                    <motion.div
                        key={`verified-${checkedNo}`}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        className="mt-6 overflow-hidden rounded-2xl border"
                        style={{ background: T.card, borderColor: T.line }}
                    >
                        <div className="p-7 pb-5 max-[860px]:p-5" style={{ background: T.graduateBg }}>
                            <div
                                className="mb-2 inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.16em]"
                                style={{ color: T.graduateText }}
                            >
                                <CheckCircle2 size={15} />
                                Receipt verified
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <span className="font-mono text-[20px] font-bold" style={{ color: T.ink }}>
                                    {result.receiptNumber}
                                </span>
                                <div className="flex gap-2">
                                    <ResultAction
                                        onClick={() => copy('number', result.receiptNumber ?? '')}
                                        done={copied === 'number'}
                                        icon={<Copy size={13} />}
                                        label="Copy number"
                                    />
                                    <ResultAction
                                        onClick={() =>
                                            copy(
                                                'link',
                                                `${window.location.origin}/verify/${encodeURIComponent(result.receiptNumber ?? '')}`,
                                            )
                                        }
                                        done={copied === 'link'}
                                        icon={<Link2 size={13} />}
                                        label="Copy link"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="px-7 py-2 max-[860px]:px-5">
                            <DetailRow label="Member" value={result.member} delay={0.05} />
                            <DetailRow label="Index / reference no." value={result.identifier} delay={0.1} mono />
                            <DetailRow
                                label="Payment"
                                value={
                                    result.paymentType
                                        ? `${result.paymentType}${result.academicYear ? ` · ${result.academicYear}` : ''}`
                                        : undefined
                                }
                                delay={0.15}
                            />
                            <DetailRow
                                label="Amount paid"
                                value={<span style={serif}>{formatAmount(result.amount)}</span>}
                                delay={0.2}
                                big
                            />
                            <DetailRow
                                label="Date of payment"
                                value={
                                    result.paymentDate
                                        ? `${new Date(result.paymentDate).toLocaleDateString('en-US', {
                                              year: 'numeric',
                                              month: 'long',
                                              day: 'numeric',
                                          })} · ${new Date(result.paymentDate).toLocaleTimeString('en-US', {
                                              hour: '2-digit',
                                              minute: '2-digit',
                                          })}`
                                        : undefined
                                }
                                delay={0.25}
                            />
                        </div>

                        <ResultFooter onReset={reset} />
                    </motion.div>
                )}

                {outcome === 'member-bills' && memberLookup && (
                    <motion.div
                        key={`bills-${checkedMemberId}`}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        className="mt-6 overflow-hidden rounded-2xl border"
                        style={{ background: T.card, borderColor: T.line }}
                    >
                        <div className="p-7 pb-5 max-[860px]:p-5" style={{ background: T.tint }}>
                            <div
                                className="mb-2 inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.16em]"
                                style={{ color: T.goldText }}
                            >
                                <UserSearch size={15} />
                                Member found
                            </div>
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <span className="text-[20px] font-bold" style={{ color: T.ink }}>
                                    {memberLookup.member}
                                </span>
                                <span className="font-mono text-[13.5px]" style={{ color: T.faint }}>
                                    {memberLookup.identifier}
                                </span>
                            </div>
                        </div>

                        <div className="p-7 pt-5 max-[860px]:p-5">
                            {(memberLookup.bills?.length ?? 0) > 0 ? (
                                <>
                                    <div
                                        className="mb-3 text-[11.5px] font-bold uppercase tracking-[0.14em]"
                                        style={{ color: T.fainter }}
                                    >
                                        Select the bill to check
                                    </div>
                                    <div className="flex flex-col gap-2.5">
                                        {memberLookup.bills!.map((bill) => (
                                            <button
                                                key={bill.id}
                                                type="button"
                                                onClick={() => executeMemberStatus(checkedMemberId, bill)}
                                                className="group flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3.5 text-left transition-colors hover:border-[#6E1423]"
                                                style={{ borderColor: T.lineStrong }}
                                            >
                                                <span>
                                                    <span className="block text-[15px] font-semibold" style={{ color: T.inkCard }}>
                                                        {bill.itemName}
                                                    </span>
                                                    <span className="block text-[13px]" style={{ color: T.fainter }}>
                                                        {bill.year}
                                                        {bill.amount != null && <> · {formatAmount(bill.amount)}</>}
                                                    </span>
                                                </span>
                                                <ChevronRight
                                                    size={17}
                                                    className="flex-none transition-transform group-hover:translate-x-0.5"
                                                    style={{ color: T.maroon }}
                                                />
                                            </button>
                                        ))}
                                    </div>
                                </>
                            ) : (
                                <p className="m-0 text-[14.5px] leading-[1.65]" style={{ color: T.body }}>
                                    No active bills apply to this member right now.
                                </p>
                            )}
                        </div>

                        <ResultFooter onReset={reset} />
                    </motion.div>
                )}

                {outcome === 'member-result' && memberResult && (
                    <motion.div
                        key={`member-${checkedMemberId}-${memberResult.paymentType}`}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        className="mt-6 overflow-hidden rounded-2xl border"
                        style={{ background: T.card, borderColor: T.line }}
                    >
                        <div
                            className="p-7 pb-5 max-[860px]:p-5"
                            style={{
                                background:
                                    memberResult.status === 'FULL'
                                        ? T.graduateBg
                                        : memberResult.status === 'PARTIAL'
                                          ? T.goldBadgeBg
                                          : T.grantBg,
                            }}
                        >
                            <div
                                className="mb-2 inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.16em]"
                                style={{
                                    color:
                                        memberResult.status === 'FULL'
                                            ? T.graduateText
                                            : memberResult.status === 'PARTIAL'
                                              ? T.goldText
                                              : T.grantText,
                                }}
                            >
                                {memberResult.status === 'FULL' ? (
                                    <CheckCircle2 size={15} />
                                ) : memberResult.status === 'PARTIAL' ? (
                                    <CircleDashed size={15} />
                                ) : (
                                    <XCircle size={15} />
                                )}
                                {memberResult.status === 'FULL'
                                    ? 'Paid in full'
                                    : memberResult.status === 'PARTIAL'
                                      ? 'Part payment'
                                      : 'No payment found'}
                            </div>
                            <div className="text-[20px] font-bold" style={{ color: T.ink }}>
                                {memberResult.member}
                            </div>
                        </div>

                        <div className="px-7 py-2 max-[860px]:px-5">
                            <DetailRow label="Index / reference no." value={memberResult.identifier} delay={0.05} mono />
                            <DetailRow
                                label="Bill"
                                value={`${memberResult.paymentType} · ${memberResult.academicYear}`}
                                delay={0.1}
                            />
                            {memberResult.billAmount != null && (
                                <DetailRow
                                    label="Bill amount"
                                    value={formatAmount(memberResult.billAmount)}
                                    delay={0.15}
                                />
                            )}
                            <DetailRow
                                label="Total paid"
                                value={<span style={serif}>{formatAmount(memberResult.totalPaid)}</span>}
                                delay={0.2}
                                big
                            />
                            {memberResult.billAmount != null &&
                                memberResult.status !== 'FULL' && (
                                    <DetailRow
                                        label="Outstanding"
                                        value={formatAmount(
                                            Math.max(0, memberResult.billAmount - (memberResult.totalPaid ?? 0)),
                                        )}
                                        delay={0.25}
                                    />
                                )}
                        </div>

                        {(memberResult.payments?.length ?? 0) > 0 && (
                            <div className="px-7 pb-5 max-[860px]:px-5">
                                <div
                                    className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.14em]"
                                    style={{ color: T.fainter }}
                                >
                                    Receipts{(memberResult.payments?.length ?? 0) > 1 && ' (part payments)'}
                                </div>
                                <div className="flex flex-col gap-2">
                                    {memberResult.payments!.map((p, i) => (
                                        <div
                                            key={p.receiptNumber ?? i}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-4 py-2.5"
                                            style={{ borderColor: T.lineSoft }}
                                        >
                                            {p.receiptNumber ? (
                                                <Link
                                                    href={`/verify/${encodeURIComponent(p.receiptNumber)}`}
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        executeVerification(p.receiptNumber!);
                                                    }}
                                                    className="font-mono text-[13.5px] font-semibold hover:underline"
                                                    style={{ color: T.maroon }}
                                                >
                                                    {p.receiptNumber}
                                                </Link>
                                            ) : (
                                                <span className="font-mono text-[13.5px]" style={{ color: T.faint }}>
                                                    No receipt number
                                                </span>
                                            )}
                                            <span className="text-[13.5px]" style={{ color: T.body }}>
                                                {formatAmount(p.amount)} ·{' '}
                                                {new Date(p.paymentDate).toLocaleDateString('en-US', {
                                                    year: 'numeric',
                                                    month: 'short',
                                                    day: 'numeric',
                                                })}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <ResultFooter
                            onReset={reset}
                            extra={
                                (memberLookup?.bills?.length ?? 0) > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => setOutcome('member-bills')}
                                        className="inline-flex items-center gap-1.5 text-[13px] font-semibold hover:underline"
                                        style={{ color: T.maroon }}
                                    >
                                        <ReceiptText size={13} />
                                        Check another bill
                                    </button>
                                )
                            }
                        />
                    </motion.div>
                )}

                {outcome === 'not-found' && (
                    <ResultNotice
                        key={`nf-${checkedNo}`}
                        chipBg={T.grantBg}
                        chipColor={T.grantText}
                        icon={<XCircle size={15} />}
                        title="Receipt not recognised"
                    >
                        <span className="font-mono font-semibold">{checkedNo}</span> is not in
                        our records. Double-check the number for typos (0 vs O, 1 vs I) and
                        try again — if it still fails, the receipt was not issued by{' '}
                        {brand.name}.
                        {/* Only offered when the association has published a contact
                            address; otherwise there is nowhere to report to. */}
                        {brand.email && (
                            <>
                                {' '}Report suspicious receipts to{' '}
                                <a href={`mailto:${brand.email}`} className="underline">
                                    {brand.email}
                                </a>
                                .
                            </>
                        )}
                    </ResultNotice>
                )}

                {outcome === 'member-not-found' && (
                    <ResultNotice
                        key={`mnf-${checkedMemberId}`}
                        chipBg={T.grantBg}
                        chipColor={T.grantText}
                        icon={<XCircle size={15} />}
                        title="Member not found"
                    >
                        No member with index or reference number{' '}
                        <span className="font-mono font-semibold">{checkedMemberId}</span> is
                        registered. Check the number and try again.
                    </ResultNotice>
                )}

                {outcome === 'rate-limited' && (
                    <ResultNotice
                        key="rl"
                        chipBg={T.goldBadgeBg}
                        chipColor={T.goldText}
                        icon={<TimerReset size={15} />}
                        title="Too many attempts"
                    >
                        Verification is limited to a few checks per minute. Wait a moment,
                        then try again.
                    </ResultNotice>
                )}

                {outcome === 'error' && (
                    <ResultNotice
                        key="err"
                        chipBg={T.tint}
                        chipColor={T.body}
                        icon={<WifiOff size={15} />}
                        title="Couldn't reach the server"
                        action={
                            lastRequest && (
                                <button
                                    type="button"
                                    onClick={retryLast}
                                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold hover:underline"
                                    style={{ color: T.maroon }}
                                >
                                    <RotateCcw size={13} />
                                    Retry
                                </button>
                            )
                        }
                    >
                        We couldn&#39;t contact the verification service. Check your internet
                        connection and retry.
                    </ResultNotice>
                )}
            </AnimatePresence>
        </section>
    );
}

function ResultFooter({
    onReset,
    extra,
}: {
    onReset: () => void;
    extra?: React.ReactNode;
}) {
    const brand = useBranding();
    return (
        <div
            className="flex flex-wrap items-center justify-between gap-3 border-t px-7 py-4 max-[860px]:px-5"
            style={{ borderColor: T.lineSoft }}
        >
            <span className="text-[12.5px] leading-[1.5]" style={{ color: T.fainter }}>
                {/* Without a configured contact address there is nobody to name,
                    so the line degrades to advice rather than a dead mailto. */}
                {brand.email ? (
                    <>
                        If any detail looks wrong, contact{' '}
                        <a href={`mailto:${brand.email}`} className="underline">
                            {brand.email}
                        </a>
                        .
                    </>
                ) : (
                    <>If any detail looks wrong, contact {brand.name}.</>
                )}
            </span>
            <div className="flex items-center gap-4">
                {extra}
                <button
                    type="button"
                    onClick={onReset}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold hover:underline"
                    style={{ color: T.maroon }}
                >
                    <RotateCcw size={13} />
                    Start over
                </button>
            </div>
        </div>
    );
}

function ResultAction({
    onClick,
    done,
    icon,
    label,
}: {
    onClick: () => void;
    done: boolean;
    icon: React.ReactNode;
    label: string;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="inline-flex items-center gap-1.5 rounded-full border bg-[var(--brand-card)] px-3 py-1.5 text-[12.5px] font-semibold transition-colors hover:border-[#6E1423]"
            style={{ borderColor: T.lineStrong, color: T.body }}
        >
            {done ? <Check size={13} style={{ color: T.graduateText }} /> : icon}
            {done ? 'Copied' : label}
        </button>
    );
}

function DetailRow({
    label,
    value,
    delay = 0,
    mono = false,
    big = false,
}: {
    label: string;
    value?: React.ReactNode;
    delay?: number;
    mono?: boolean;
    big?: boolean;
}) {
    return (
        <motion.div
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay }}
            className="flex items-baseline justify-between gap-6 border-b py-3.5 last:border-0"
            style={{ borderColor: T.lineSoft }}
        >
            <span
                className="flex-none text-[11.5px] font-bold uppercase tracking-[0.14em]"
                style={{ color: T.fainter }}
            >
                {label}
            </span>
            <span
                className={`text-right font-semibold ${mono ? 'font-mono text-[14.5px]' : big ? 'text-[21px]' : 'text-[15px]'}`}
                style={{ color: T.inkCard }}
            >
                {value ?? 'N/A'}
            </span>
        </motion.div>
    );
}

function ResultNotice({
    chipBg,
    chipColor,
    icon,
    title,
    action,
    children,
}: {
    chipBg: string;
    chipColor: string;
    icon: React.ReactNode;
    title: string;
    action?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="mt-6 rounded-2xl border p-7 max-[860px]:p-5"
            style={{ background: T.card, borderColor: T.line }}
        >
            <div
                className="mb-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.16em]"
                style={{ background: chipBg, color: chipColor }}
            >
                {icon}
                {title}
            </div>
            <p className="m-0 text-[14.5px] leading-[1.65]" style={{ color: T.body }}>
                {children}
            </p>
            {action && <div className="mt-4">{action}</div>}
        </motion.div>
    );
}
