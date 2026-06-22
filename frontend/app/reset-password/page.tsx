'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

// We wrap the main logic in a component to use useSearchParams safely in Next.js
function ResetPasswordForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const token = searchParams.get('token'); // Grabs ?token=... from the URL

    const [newPassword, setNewPassword] = useState('');
    const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
    const [errorMsg, setErrorMsg] = useState('');

    if (!token) {
        return <div className="text-red-600 text-center p-4">Invalid or missing reset token.</div>;
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('loading');
        setErrorMsg('');

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, newPassword }),
            });

            const data = await response.json();

            if (!response.ok) throw new Error(data.message || 'Failed to reset password');

            alert('Password updated successfully! Please log in.');
            router.push('/login');
        } catch (err) {
            setStatus('error');
            setErrorMsg(err instanceof Error ? err.message : 'An error occurred.');
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {status === 'error' && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMsg}</div>}

            <div>
                <label className="block text-sm font-medium text-gray-700">New Password</label>
                <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-gray-300 p-2.5 focus:border-blue-500 focus:ring-blue-500"
                    placeholder="Min 8 characters"
                />
            </div>

            <button
                type="submit"
                disabled={status === 'loading' || !newPassword}
                className="w-full rounded-lg bg-blue-600 p-2.5 text-white font-medium hover:bg-blue-700 disabled:bg-blue-400"
            >
                {status === 'loading' ? 'Updating...' : 'Save New Password'}
            </button>
        </form>
    );
}

export default function ResetPasswordPage() {
    return (
        <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
            <div className="w-full max-w-md rounded-xl bg-white p-8 shadow-lg">
                <h2 className="text-2xl font-bold text-gray-900 text-center mb-6">Create New Password</h2>
                <Suspense fallback={<div className="text-center">Loading...</div>}>
                    <ResetPasswordForm />
                </Suspense>
            </div>
        </div>
    );
}