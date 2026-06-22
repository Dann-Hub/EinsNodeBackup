'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function RegisterPage() {
    const router = useRouter();

    // UI States (1: Input, 2: Modal Confirmation, 3: Final Form)
    const [step, setStep] = useState<1 | 2 | 3>(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    // Form Data
    const [identifier, setIdentifier] = useState('');
    const [studentDetails, setStudentDetails] = useState<{
        firstName: string;
        lastName: string;
        programme: string;
    } | null>(null);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    // --- STEP 1: Verify the Student ---
    const handleVerify = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/${identifier}`);

            if (!response.ok) {
                setError('Student not found. Please check your Index or Reference Number.');
                return;
            }

            const data = await response.json();

            setStudentDetails(data);
            setStep(2);
        } catch (err) {
            if (err instanceof Error) {
                setError(err.message);
            } else {
                setError('An unexpected error occurred during verification.');
            }
        } finally {
            setLoading(false);
        }
    };

    // --- STEP 2: Confirm Identity ---
    const handleConfirmIdentity = () => {
        setStep(3);
    };

    const handleCancelIdentity = () => {
        setStep(1);
        setStudentDetails(null);
    };

    // --- STEP 3: Complete Registration ---
    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    identifier,
                    email,
                    password,
                }),
                credentials: 'include',
            });

            const data = await response.json();

            if (!response.ok) {
                setError(data.message || 'Registration failed');
                return;
            }

            alert('Account created successfully! Please log in.');
            router.push('/login');
        } catch (err) {
            if (err instanceof Error) {
                setError(err.message);
            } else {
                setError('An unexpected error occurred during registration.');
            }
        } finally {
            setLoading(false);
        }
    };

    // --- Navigation Helper ---
    const handleGoBack = () => {
        setStep(1);
        setStudentDetails(null);
    };

    return (
        <div className="relative flex min-h-screen items-center justify-center bg-gray-50 p-4">

            {/* Main Card */}
            <div className="w-full max-w-md space-y-6 rounded-lg bg-white p-8 shadow-md">

                {/* Progress Indicator */}
                <div className="mb-6 flex items-center justify-between text-sm font-medium text-gray-400">
                    <span className={step >= 1 ? 'text-blue-600' : ''}>1. Verify</span>
                    <span className={step >= 2 ? 'text-blue-600' : ''}>&rarr;</span>
                    <span className={step >= 2 ? 'text-blue-600' : ''}>2. Confirm</span>
                    <span className={step === 3 ? 'text-blue-600' : ''}>&rarr;</span>
                    <span className={step === 3 ? 'text-blue-600' : ''}>3. Register</span>
                </div>

                <h2 className="text-center text-2xl font-bold text-gray-900">
                    {step === 3 ? 'Create Account' : 'Student Verification'}
                </h2>

                {error && step !== 2 && (
                    <div className="rounded bg-red-100 p-3 text-sm text-red-700">
                        {error}
                    </div>
                )}

                {/* --- RENDER STEP 1 (Input Identifier) --- */}
                {(step === 1 || step === 2) && (
                    <form onSubmit={handleVerify} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700">
                                Index or Reference Number
                            </label>
                            <input
                                type="text"
                                required
                                disabled={step === 2}
                                value={identifier}
                                onChange={(e) => setIdentifier(e.target.value)}
                                className="mt-1 w-full rounded border border-gray-300 p-2 focus:border-blue-500 focus:ring-blue-500 disabled:bg-gray-100"
                                placeholder="e.g., 040922111"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading || !identifier || step === 2}
                            className="w-full rounded bg-blue-600 p-2 text-white transition-colors hover:bg-blue-700 disabled:bg-blue-400"
                        >
                            {loading ? 'Searching...' : 'Verify Identity'}
                        </button>
                    </form>
                )}

                {/* --- RENDER STEP 3 (Final Registration Form) --- */}
                {step === 3 && studentDetails && (
                    <form onSubmit={handleRegister} className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="rounded bg-gray-50 p-3 text-center text-sm text-gray-600 border border-gray-200">
                            Registering as: <span className="font-semibold text-gray-900">{studentDetails.firstName} {studentDetails.lastName}</span>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700">
                                Email Address
                            </label>
                            <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="mt-1 w-full rounded border border-gray-300 p-2 focus:border-blue-500 focus:ring-blue-500"
                                placeholder="example@einsnode.org"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700">
                                Create Password
                            </label>
                            <input
                                type="password"
                                required
                                minLength={8}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="mt-1 w-full rounded border border-gray-300 p-2 focus:border-blue-500 focus:ring-blue-500"
                                placeholder="Min 8 characters"
                            />
                        </div>

                        {/* --- SIDE-BY-SIDE BUTTONS --- */}
                        <div className="mt-4 flex gap-3">
                            <button
                                type="button"
                                onClick={handleGoBack}
                                disabled={loading}
                                className="w-1/3 rounded border border-gray-300 bg-white p-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
                            >
                                Go Back
                            </button>
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-2/3 rounded bg-blue-600 p-2 text-white transition-colors hover:bg-blue-700 disabled:bg-blue-400"
                            >
                                {loading ? 'Creating...' : 'Register Account'}
                            </button>
                        </div>
                    </form>
                )}

                {/* --- THE LOGIN TOGGLE BUTTON --- */}
                <div className="mt-6 text-center text-sm pt-4 border-t border-gray-100">
                    <span className="text-gray-500">Already have an account? </span>
                    <button
                        type="button"
                        onClick={() => router.push('/login')}
                        className="font-semibold text-blue-600 hover:text-blue-500 transition-colors"
                    >
                        Sign in here
                    </button>
                </div>

            </div>

            {/* --- RENDER STEP 2 (Animated Confirmation Modal) --- */}
            {step === 2 && studentDetails && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-300">
                    <div className="mx-4 w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl animate-in zoom-in-95 duration-300">

                        <div className="mb-4 text-center">
                            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-100">
                                <svg className="h-6 w-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
                                </svg>
                            </div>
                            <h3 className="text-lg font-bold text-gray-900">Is this you?</h3>
                            <p className="text-sm text-gray-500">Please confirm your student details.</p>
                        </div>

                        <div className="mb-6 rounded-lg border border-gray-100 bg-gray-50 p-4">
                            <div className="space-y-2 text-sm">
                                <div className="flex justify-between border-b border-gray-200 pb-2">
                                    <span className="text-gray-500">Name</span>
                                    <span className="font-semibold text-gray-900">{studentDetails.firstName} {studentDetails.lastName}</span>
                                </div>
                                <div className="flex justify-between pt-1">
                                    <span className="text-gray-500">Programme</span>
                                    <span className="font-medium text-gray-900">{studentDetails.programme || 'N/A'}</span>
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-3">
                            <button
                                onClick={handleCancelIdentity}
                                className="w-1/2 rounded-lg border border-gray-300 bg-white py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
                            >
                                No, go back
                            </button>
                            <button
                                onClick={handleConfirmIdentity}
                                className="w-1/2 rounded-lg bg-blue-600 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                            >
                                Yes, it&#39;s me
                            </button>
                        </div>

                    </div>
                </div>
            )}
        </div>
    );
}