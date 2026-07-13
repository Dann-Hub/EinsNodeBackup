'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

export default function ForgotPasswordPage() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [message, setMessage] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('loading');

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });

            const data = await response.json();

            if (!response.ok) throw new Error(data.message || 'Request failed');

            setStatus('success');
            setMessage(data.message);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'An error occurred.';
            setStatus('error');
            setMessage(msg);
            toast.error(msg);
        }
    };

    return (
        <div className="relative min-h-screen bg-navy-950 text-ink flex items-center justify-center p-6 select-none">
            <div className="w-full max-w-md bg-card rounded-lg shadow-2xl p-8 border border-line relative overflow-hidden">

                {/* Back to login */}
                <button
                    onClick={() => router.push('/login')}
                    className="absolute top-6 left-6 text-ink-muted hover:text-ink transition-colors flex items-center gap-1.5 text-sm font-bold"
                    aria-label="Back to login"
                >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                    </svg>
                    <span className="hidden sm:inline">Login</span>
                </button>

                <div className="text-center mb-6">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-lg bg-navy-950 text-amber-accent">
                        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                    </div>
                    <h2 className="font-display text-3xl font-bold text-ink tracking-tight">Forgot Password</h2>
                    <p className="mt-2 text-sm text-ink-muted">Enter your email and we&apos;ll send you a reset link</p>
                </div>

                {status === 'success' ? (
                    <div className="space-y-5 text-center animate-in fade-in duration-300">
                        <div className="rounded-md bg-emerald-50 p-4 text-sm text-emerald-700 border border-emerald-200">
                            {message || 'If an account exists, a reset link has been sent.'}
                        </div>
                        <p className="text-sm text-ink-muted">
                            Check your inbox (and spam folder) for an email from GESA-UENR. The link is valid for 1 hour.
                        </p>
                        <button
                            onClick={() => router.push('/login')}
                            className="w-full bg-navy-950 hover:bg-navy-900 text-ink-inverse py-3.5 rounded-md font-bold transition-all duration-300"
                        >
                            Return to Login
                        </button>
                    </div>
                ) : (
                    <>
                        {status === 'error' && (
                            <div className="mb-5 rounded-md bg-red-50 p-4 text-sm text-red-700 border border-red-200 animate-in fade-in duration-300">
                                {message}
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Email Address</label>
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full p-3.5 bg-panel border border-line rounded-md outline-none text-sm text-ink placeholder-ink-faint focus:border-navy-900 transition-all duration-200"
                                    placeholder="student@einsnode.org"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={status === 'loading' || !email}
                                className="w-full bg-navy-950 hover:bg-navy-900 text-ink-inverse py-3.5 rounded-md font-bold transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {status === 'loading' ? 'Sending...' : 'Send Reset Link'}
                            </button>
                        </form>
                    </>
                )}
            </div>
        </div>
    );
}
