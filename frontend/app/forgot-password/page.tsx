'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import AuthShell, { authField, authLabel, authLink, authPrimaryButton } from '@/components/AuthShell';
import { useBranding } from '@/context/BrandingContext';

export default function ForgotPasswordPage() {
    const brand = useBranding();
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
        <AuthShell active="login">
            {status === 'success' ? (
                <div className="animate-in fade-in duration-300">
                    <h2 className="font-display font-bold text-3xl tracking-[-0.5px] m-0 mb-1.5">Check your email</h2>
                    <p className="text-[15px] text-ink-muted m-0 mb-[30px]">
                        {message || 'If an account exists, a reset link has been sent.'}
                    </p>
                    <div className="rounded-[10px] bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-700 mb-[26px]">
                        Look for an email from {brand.name} (check spam too). The link is valid for 1 hour.
                    </div>
                    <button onClick={() => router.push('/login')} className={authPrimaryButton}>
                        Return to Login
                    </button>
                </div>
            ) : (
                <>
                    <h2 className="font-display font-bold text-3xl tracking-[-0.5px] m-0 mb-1.5">Forgot password</h2>
                    <p className="text-[15px] text-ink-muted m-0 mb-[30px]">
                        Enter your email and we&apos;ll send you a reset link.
                    </p>

                    {status === 'error' && (
                        <div className="mb-5 rounded-[10px] bg-red-50 p-4 text-sm text-red-700 border border-red-200 animate-in fade-in duration-300">
                            {message}
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        <label className={authLabel}>Email address</label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className={`${authField} mb-[26px]`}
                            placeholder="student@einsnode.org"
                        />
                        <button type="submit" disabled={status === 'loading' || !email} className={authPrimaryButton}>
                            {status === 'loading' ? 'Sending...' : 'Send Reset Link'}
                        </button>
                    </form>

                    <p className="text-center text-sm text-ink-muted mt-[26px] mb-0">
                        Remembered it?{' '}
                        <button type="button" onClick={() => router.push('/login')} className={authLink}>
                            Sign in
                        </button>
                    </p>
                </>
            )}
        </AuthShell>
    );
}
