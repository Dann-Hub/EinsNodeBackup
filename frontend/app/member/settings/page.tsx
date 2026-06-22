
'use client';

import { useState } from 'react';

export default function SecuritySettings() {
    const [formData, setFormData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });

    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [message, setMessage] = useState('');

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('loading');
        setMessage('');

        // 1. Basic frontend validation
        if (formData.newPassword !== formData.confirmPassword) {
            setStatus('error');
            setMessage('New passwords do not match.');
            return;
        }

        // 2. Grab the JWT token securely
        const token = localStorage.getItem('access_token');
        if (!token) {
            setStatus('error');
            setMessage('You are not authenticated. Please log in again.');
            return;
        }

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/update-password`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}` // Critical: Protects the route!
                },
                body: JSON.stringify({
                    currentPassword: formData.currentPassword,
                    newPassword: formData.newPassword,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Failed to update password.');
            }

            // Success! Clear the form.
            setStatus('success');
            setMessage('Your password has been successfully updated.');
            setFormData({ currentPassword: '', newPassword: '', confirmPassword: '' });

        } catch (err) {
            setStatus('error');
            if (err instanceof Error) {
                setMessage(err.message);
            } else {
                setMessage('An unexpected error occurred.');
            }
        } finally {
            if (status !== 'success') {
                setStatus('idle');
            }
        }
    };

    return (
        <div className="mx-auto max-w-2xl p-6">
            <div className="rounded-xl bg-white p-8 shadow-sm border border-gray-100">

                <div className="mb-6 border-b border-gray-200 pb-4">
                    <h2 className="text-xl font-bold text-gray-900">Security Settings</h2>
                    <p className="text-sm text-gray-500">Update your account password</p>
                </div>

                {status === 'success' && (
                    <div className="mb-6 rounded-lg bg-green-50 p-4 text-sm text-green-800 border border-green-100">
                        {message}
                    </div>
                )}

                {status === 'error' && (
                    <div className="mb-6 rounded-lg bg-red-50 p-4 text-sm text-red-800 border border-red-100">
                        {message}
                    </div>
                )}

                <form onSubmit={handleUpdatePassword} className="space-y-5">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Current Password</label>
                        <input
                            type="password"
                            name="currentPassword"
                            required
                            value={formData.currentPassword}
                            onChange={handleChange}
                            className="mt-1 w-full rounded-lg border border-gray-300 p-2.5 focus:border-blue-500 focus:ring-blue-500 transition-colors"
                        />
                    </div>

                    <div className="border-t border-gray-100 pt-5">
                        <label className="block text-sm font-medium text-gray-700">New Password</label>
                        <input
                            type="password"
                            name="newPassword"
                            required
                            minLength={8}
                            value={formData.newPassword}
                            onChange={handleChange}
                            className="mt-1 w-full rounded-lg border border-gray-300 p-2.5 focus:border-blue-500 focus:ring-blue-500 transition-colors"
                            placeholder="Minimum 8 characters"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700">Confirm New Password</label>
                        <input
                            type="password"
                            name="confirmPassword"
                            required
                            minLength={8}
                            value={formData.confirmPassword}
                            onChange={handleChange}
                            className="mt-1 w-full rounded-lg border border-gray-300 p-2.5 focus:border-blue-500 focus:ring-blue-500 transition-colors"
                            placeholder="Type new password again"
                        />
                    </div>

                    <div className="pt-4 flex justify-end">
                        <button
                            type="submit"
                            disabled={status === 'loading' || !formData.currentPassword || !formData.newPassword}
                            className="rounded-lg bg-blue-600 px-6 py-2.5 text-white font-medium transition-colors hover:bg-blue-700 disabled:bg-blue-400"
                        >
                            {status === 'loading' ? 'Saving...' : 'Update Password'}
                        </button>
                    </div>
                </form>

            </div>
        </div>
    );
}