'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';

// Serves two flows with the same token mechanism: password resets from
// /forgot-password and staff-invite "set your password" links.
function ResetPasswordForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const token = searchParams.get('token');

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    if (!token) {
        return (
            <div className="rounded-md bg-red-50 p-4 text-sm text-red-700 border border-red-200 text-center">
                This link is invalid or incomplete. Please use the link from your email,
                or request a new one via{' '}
                <button
                    type="button"
                    onClick={() => router.push('/forgot-password')}
                    className="font-bold underline decoration-amber-accent decoration-2 underline-offset-4"
                >
                    Forgot password
                </button>.
            </div>
        );
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }
        setLoading(true);
        setError('');

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, newPassword }),
            });

            const data = await response.json();

            if (!response.ok) {
                const msg = Array.isArray(data.message) ? data.message.join('; ') : data.message;
                throw new Error(msg || 'Failed to set the password.');
            }

            toast.success('Password saved — you can now sign in.');
            router.push('/login');
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'An error occurred.';
            setError(msg);
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
                <div className="rounded-md bg-red-50 p-4 text-sm text-red-700 border border-red-200 animate-in fade-in duration-300">
                    {error}
                </div>
            )}

            <div className="space-y-1">
                <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">New Password</label>
                    <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="text-xs font-bold text-ink hover:text-ink-muted transition-colors"
                    >
                        {showPassword ? 'Hide' : 'Show'}
                    </button>
                </div>
                <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full p-3.5 bg-panel border border-line rounded-md outline-none text-sm text-ink placeholder-ink-faint focus:border-navy-900 transition-all duration-200"
                    placeholder="Min 8 characters"
                />
            </div>

            <div className="space-y-1">
                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Confirm Password</label>
                <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full p-3.5 bg-panel border border-line rounded-md outline-none text-sm text-ink placeholder-ink-faint focus:border-navy-900 transition-all duration-200"
                    placeholder="Repeat the password"
                />
            </div>

            <button
                type="submit"
                disabled={loading || !newPassword || !confirmPassword}
                className="w-full bg-navy-950 hover:bg-navy-900 text-ink-inverse py-3.5 rounded-md font-bold transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
            >
                {loading ? 'Saving...' : 'Save Password'}
            </button>
        </form>
    );
}

export default function ResetPasswordPage() {
    return (
        <div className="relative min-h-screen bg-navy-950 text-ink flex items-center justify-center p-6 select-none">
            <div className="w-full max-w-md bg-card rounded-lg shadow-2xl p-8 border border-line relative overflow-hidden">
                <div className="text-center mb-6">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-lg bg-navy-950 text-amber-accent">
                        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                        </svg>
                    </div>
                    <h2 className="font-display text-3xl font-bold text-ink tracking-tight">Set Your Password</h2>
                    <p className="mt-2 text-sm text-ink-muted">Choose a password for your GESA portal account</p>
                </div>

                <Suspense fallback={<div className="text-center text-sm text-ink-muted">Loading…</div>}>
                    <ResetPasswordForm />
                </Suspense>

                <div className="text-center text-sm pt-4 border-t border-line-soft mt-6">
                    <span className="text-ink-muted">Remembered it? </span>
                    <a
                        href="/login"
                        className="font-bold text-ink hover:text-ink-muted transition-colors underline decoration-amber-accent decoration-2 underline-offset-4"
                    >
                        Sign in
                    </a>
                </div>
            </div>
        </div>
    );
}
