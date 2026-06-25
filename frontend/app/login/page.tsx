'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';

// 1. Define the exact shape of a successful login response
interface LoginSuccessPayload {
    access_token: string;
    user: {
        id: string;
        email: string;
        role: string;
        memberId: string | null;
    };
}

export default function LoginPage() {
    const router = useRouter();
    const { login } = useAuth(); // Pull the login function from our global context

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // THIS IS CRUCIAL: Tells the browser to accept the incoming HTTP-Only cookie
                credentials: 'include',
                body: JSON.stringify({ email, password }),
            });

            const contentType = response.headers.get('content-type');
            const isJson = contentType && contentType.includes('application/json');

            // --- 2. HANDLE ERRORS FIRST ---
            if (!response.ok) {
                let errorMessage = 'Invalid email or password.';

                if (isJson) {
                    const errorData = await response.json() as { message?: string };
                    errorMessage = errorData.message || errorMessage;
                } else {
                    errorMessage = await response.text() || errorMessage;
                }

                throw new Error(errorMessage); // This jumps straight to the catch block
            }

            // --- 3. HANDLE SUCCESS ---
            if (!isJson) {
                throw new Error('Server returned an invalid format instead of JSON.');
            }

            // Safely parse and cast the successful data
            const successData = await response.json() as LoginSuccessPayload;

            // Pass the strictly typed user data to your context
            login(successData);

            toast.success('Successfully authenticated.');
            // The context's login function handles the redirect to /dashboard

        } catch (err) {
            if (err instanceof Error) {
                setError(err.message);
                toast.error(err.message);
            } else {
                const genericError = 'An unexpected network error occurred.';
                setError(genericError);
                toast.error(genericError);
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="relative min-h-screen bg-[#f4f6f9] text-[#091530] flex items-center justify-center p-6 overflow-hidden select-none">

            {/* --- LIGHT BACKGROUND PATTERNS & GLOWS --- */}
            <div className="absolute inset-0 overflow-hidden -z-10">
                <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-blue-100/40 blur-[130px] animate-pulse" style={{ animationDuration: '9s' }} />
                <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-[#facc15]/10 blur-[130px] animate-pulse" style={{ animationDuration: '11s' }} />
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f080_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f080_1px,transparent_1px)] bg-size-[32px_32px]" />
            </div>

            {/* --- CONTAINER: GLASS WHITE CARD --- */}
            <div className="w-full max-w-md bg-white/95 backdrop-blur-xl rounded-3xl shadow-[0_0_50px_-12px_rgba(2,8,23,0.08)] p-8 border border-slate-200/80 relative overflow-hidden">

                <div className="text-center mb-6">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#facc15]/10 border border-[#facc15]/20 text-[#091530]">
                        <svg className="h-6 w-6 text-[#091530]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
                        </svg>
                    </div>
                    <h2 className="text-3xl font-black bg-gradient-to-r from-[#091530] to-slate-700 bg-clip-text text-transparent">Welcome Back</h2>
                    <p className="mt-2 text-sm text-slate-500">Sign in to the EinsNode portal</p>
                </div>

                {error && (
                    <div className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700 border border-red-200 animate-in fade-in duration-300">
                        {error}
                    </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Email Address</label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] placeholder-slate-400 focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 transition-all duration-200"
                            placeholder="student@einsnode.org"
                        />
                    </div>

                    <div className="space-y-1">
                        <div className="flex items-center justify-between">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Password</label>
                            <button type="button" className="text-xs font-bold text-[#091530] hover:text-[#eab308] transition-colors">
                                Forgot password?
                            </button>
                        </div>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] placeholder-slate-400 focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 transition-all duration-200"
                            placeholder="••••••••"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading || !email || !password}
                        className="w-full bg-[#facc15] hover:bg-[#eab308] text-[#020817] py-3.5 rounded-xl font-bold transition-all duration-300 hover:shadow-[0_0_20px_rgba(250,204,21,0.25)] hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                    >
                        {loading ? 'Authenticating...' : 'Sign In'}
                    </button>
                </form>

                <div className="text-center text-sm pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-center gap-1 mt-6">
                    <span className="text-slate-500">Don&#39;t have an account? </span>
                    <button
                        type="button"
                        onClick={() => router.push('/register')}
                        className="font-bold text-[#091530] hover:text-[#eab308] transition-colors"
                    >
                        Register here
                    </button>
                </div>

            </div>
        </div>
    );
}