'use client';

import { useEffect, useRef, useState } from 'react';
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

// Response of POST /auth/google: an authenticated user (cookie already set),
// or a verified Google profile with no account yet (finish on /register).
type GoogleLoginResponse =
    | { status: 'ok'; user: LoginSuccessPayload['user'] }
    | { status: 'signup_required'; profile: { email: string; firstName: string; lastName: string } };

// Minimal typing for the Google Identity Services script (loaded on demand)
interface GoogleIdentityServices {
    accounts: {
        id: {
            initialize: (config: {
                client_id: string;
                callback: (response: { credential: string }) => void;
            }) => void;
            renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
    };
}

const getGoogleIdentity = () =>
    (window as unknown as { google?: GoogleIdentityServices }).google;

export default function LoginPage() {
    const router = useRouter();
    const { login } = useAuth(); // Pull the login function from our global context

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const googleButtonRef = useRef<HTMLDivElement>(null);
    const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_SIGNIN_CLIENT_ID;

    const handleGoogleCredential = async (response: { credential: string }) => {
        setError('');
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/google`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ credential: response.credential }),
            });

            const data = (await res.json()) as GoogleLoginResponse & { message?: string };

            if (!res.ok) {
                throw new Error(data.message || 'Google sign-in failed.');
            }

            if (data.status === 'signup_required') {
                toast.info('No account found for that Google email — finish registering to continue.');
                const params = new URLSearchParams({
                    email: data.profile.email,
                    firstName: data.profile.firstName,
                    lastName: data.profile.lastName,
                });
                router.push(`/register?${params.toString()}`);
                return;
            }

            login(data);
            toast.success('Successfully authenticated.');
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Google sign-in failed.';
            setError(message);
            toast.error(message);
        }
    };

    // Keep the latest handler visible to the once-initialized Google callback
    const googleCallbackRef = useRef(handleGoogleCredential);
    useEffect(() => {
        googleCallbackRef.current = handleGoogleCredential;
    });

    useEffect(() => {
        if (!googleClientId) return;

        const renderGoogleButton = () => {
            const google = getGoogleIdentity();
            if (!google || !googleButtonRef.current) return;
            google.accounts.id.initialize({
                client_id: googleClientId,
                callback: (response) => void googleCallbackRef.current(response),
            });
            google.accounts.id.renderButton(googleButtonRef.current, {
                theme: 'outline',
                size: 'large',
                text: 'signin_with',
                width: 320,
            });
        };

        if (getGoogleIdentity()) {
            renderGoogleButton();
            return;
        }

        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.onload = renderGoogleButton;
        document.head.appendChild(script);
    }, [googleClientId]);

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
        <div className="relative min-h-screen bg-navy-950 text-ink flex items-center justify-center p-6 select-none">

            {/* --- CONTAINER: LIGHT CARD ON NAVY --- */}
            <div className="w-full max-w-md bg-card rounded-lg shadow-2xl p-8 border border-line relative overflow-hidden">

                {/* Home Button */}
                <button
                    onClick={() => router.push('/')}
                    className="absolute top-6 left-6 text-ink-muted hover:text-ink transition-colors flex items-center gap-1.5 text-sm font-bold"
                    aria-label="Go to Home"
                >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                    </svg>
                    <span className="hidden sm:inline">Home</span>
                </button>

                <div className="text-center mb-6">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-lg bg-navy-950 text-amber-accent">
                        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
                        </svg>
                    </div>
                    <h2 className="font-display text-3xl font-bold text-ink tracking-tight">Welcome Back</h2>
                    <p className="mt-2 text-sm text-ink-muted">Sign in to the GESA portal</p>
                </div>

                {error && (
                    <div className="mb-5 rounded-md bg-red-50 p-4 text-sm text-red-700 border border-red-200 animate-in fade-in duration-300">
                        {error}
                    </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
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

                    <div className="space-y-1">
                        <div className="flex items-center justify-between">
                            <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Password</label>
                            <button
                                type="button"
                                onClick={() => router.push('/forgot-password')}
                                className="text-xs font-bold text-ink hover:text-ink-muted transition-colors"
                            >
                                Forgot password?
                            </button>
                        </div>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full p-3.5 bg-panel border border-line rounded-md outline-none text-sm text-ink placeholder-ink-faint focus:border-navy-900 transition-all duration-200"
                            placeholder="••••••••"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading || !email || !password}
                        className="w-full bg-navy-950 hover:bg-navy-900 text-ink-inverse py-3.5 rounded-md font-bold transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? 'Authenticating...' : 'Sign In'}
                    </button>
                </form>

                {googleClientId && (
                    <div className="mt-5">
                        <div className="flex items-center gap-3 mb-5">
                            <div className="flex-1 border-t border-line-soft" />
                            <span className="text-[10px] font-bold text-ink-faint uppercase tracking-wider">or</span>
                            <div className="flex-1 border-t border-line-soft" />
                        </div>
                        <div ref={googleButtonRef} className="flex justify-center" />
                    </div>
                )}

                <div className="text-center text-sm pt-4 border-t border-line-soft flex flex-col sm:flex-row items-center justify-center gap-1 mt-6">
                    <span className="text-ink-muted">Don&#39;t have an account? </span>
                    <button
                        type="button"
                        onClick={() => router.push('/register')}
                        className="font-bold text-ink hover:text-ink-muted transition-colors underline decoration-amber-accent decoration-2 underline-offset-4"
                    >
                        Register here
                    </button>
                </div>

            </div>
        </div>
    );
}