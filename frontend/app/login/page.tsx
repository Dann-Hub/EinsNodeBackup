'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useBranding } from '@/context/BrandingContext';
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
    const brand = useBranding();
    const router = useRouter();
    const { login, isAuthenticated, isLoading: isAuthLoading } = useAuth();

    // Already signed in (the 7-day cookie is still valid): skip the form and
    // go straight to the portal. replace() keeps Back from looping here.
    useEffect(() => {
        if (!isAuthLoading && isAuthenticated) router.replace('/dashboard');
    }, [isAuthLoading, isAuthenticated, router]);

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
            <p className="text-[15px] text-[#6b7488] m-0 mb-[30px]">Sign in to continue to the {brand.name} portal.</p>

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
                    {/* Google's rendered button can't match the design (fixed
                        40px height, no 10px radius), so the mock's button is
                        drawn here and the real GIS iframe sits invisibly on
                        top to take the clicks. */}
                    <div className="relative h-[49px]">
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2.5 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] text-[15px] font-medium text-[#3a4256]">
                            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
                                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                            </svg>
                            Sign in with Google
                        </div>
                        <div ref={googleButtonRef} className="absolute inset-0 flex items-center justify-center opacity-[0.011] overflow-hidden" />
                    </div>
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
