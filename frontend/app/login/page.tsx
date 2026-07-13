'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import AuthShell, { authField, authLabel, authLink, authPrimaryButton } from '@/components/AuthShell';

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
                shape: 'pill',
                width: 380,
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
        <AuthShell active="login">
            <h2 className="font-display font-bold text-3xl tracking-[-0.5px] m-0 mb-1.5">Welcome back</h2>
            <p className="text-[15px] text-[#6b7488] m-0 mb-[30px]">Sign in to continue to the GESA portal.</p>

            {error && (
                <div className="mb-5 rounded-[10px] bg-red-50 p-4 text-sm text-red-700 border border-red-200 animate-in fade-in duration-300">
                    {error}
                </div>
            )}

            <form onSubmit={handleLogin}>
                <label className={authLabel}>Email address</label>
                <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`${authField} mb-5`}
                    placeholder="student@einsnode.org"
                />

                <div className="flex justify-between items-baseline mb-2">
                    <label className="text-xs font-semibold uppercase tracking-[0.6px] text-[#5a6478]">Password</label>
                    <button
                        type="button"
                        onClick={() => router.push('/forgot-password')}
                        className={`${authLink} text-[13px] font-medium`}
                    >
                        Forgot password?
                    </button>
                </div>
                <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${authField} mb-[26px]`}
                    placeholder="Enter your password"
                />

                <button type="submit" disabled={loading || !email || !password} className={authPrimaryButton}>
                    {loading ? 'Authenticating...' : 'Sign In'}
                </button>
            </form>

            {googleClientId && (
                <>
                    <div className="flex items-center gap-3.5 my-6">
                        <div className="flex-1 h-px bg-[#dcdfe6]" />
                        <span className="text-xs text-[#9aa3b2] font-medium">OR</span>
                        <div className="flex-1 h-px bg-[#dcdfe6]" />
                    </div>
                    <div ref={googleButtonRef} className="flex justify-center" />
                </>
            )}

            <p className="text-center text-sm text-[#6b7488] mt-[26px] mb-0">
                Don&apos;t have an account?{' '}
                <button type="button" onClick={() => router.push('/register')} className={authLink}>
                    Register here
                </button>
            </p>
        </AuthShell>
    );
}
