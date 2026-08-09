'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import AuthShell, { authField, authLabel, authLink, authPrimaryButton } from '@/components/AuthShell';
import { useBranding } from '@/context/BrandingContext';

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
            <div className="rounded-[10px] bg-red-50 p-4 text-sm text-red-700 border border-red-200">
                This link is invalid or incomplete. Please use the link from your email, or request a new one via{' '}
                <button type="button" onClick={() => router.push('/forgot-password')} className={authLink}>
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
        <form onSubmit={handleSubmit}>
            {error && (
                <div className="mb-5 rounded-[10px] bg-red-50 p-4 text-sm text-red-700 border border-red-200 animate-in fade-in duration-300">
                    {error}
                </div>
            )}

            <div className="flex justify-between items-baseline mb-2">
                <label className="text-xs font-semibold uppercase tracking-[0.6px] text-ink-muted">New Password</label>
                <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className={`${authLink} text-[13px] font-medium`}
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
                className={`${authField} mb-5`}
                placeholder="Min 8 characters"
            />

            <label className={authLabel}>Confirm Password</label>
            <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={`${authField} mb-[26px]`}
                placeholder="Repeat the password"
            />

            <button type="submit" disabled={loading || !newPassword || !confirmPassword} className={authPrimaryButton}>
                {loading ? 'Saving...' : 'Save Password'}
            </button>
        </form>
    );
}

export default function ResetPasswordPage() {
    const brand = useBranding();
    const router = useRouter();
    return (
        <AuthShell active="login">
            <h2 className="font-display font-bold text-3xl tracking-[-0.5px] m-0 mb-1.5">Set your password</h2>
            <p className="text-[15px] text-ink-muted m-0 mb-[30px]">Choose a password for your {brand.name} portal account.</p>

            <Suspense fallback={<div className="text-sm text-ink-muted">Loading…</div>}>
                <ResetPasswordForm />
            </Suspense>

            <p className="text-center text-sm text-ink-muted mt-[26px] mb-0">
                Remembered it?{' '}
                <button type="button" onClick={() => router.push('/login')} className={authLink}>
                    Sign in
                </button>
            </p>
        </AuthShell>
    );
}
