'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import AuthShell from '@/components/AuthShell';
import { useAuth } from '@/context/AuthContext';
import { validateIdentifier } from '@/utils/validators';
import { useProgrammes } from '@/utils/programmes';
import { toast } from 'sonner';

// Import FontAwesome components and icons
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faIdCard,
    faUser,
    faVenusMars,
    faCalendarAlt,
    faBuilding,
    faBook,
    faLayerGroup,
    faSchool,
    faPhone,
    faComments,
    faEnvelope,
    faLock,
    faArrowLeft
} from '@fortawesome/free-solid-svg-icons';

interface RegistrationForm {
    identifier: string;
    firstName: string;
    lastName: string;
    otherNames: string;
    gender: string;
    dateOfBirth: string;
    department: string;
    programme: string;
    level: string;
    yearAdmitted: string;
    email: string;
    phone: string;
    whatsappNumber: string;
    password: string;
}

// Safely converts raw date strings/ISO timestamps into standard YYYY-MM-DD for date inputs
const formatDateForInput = (dateStr: string): string => {
    if (!dateStr) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;

    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return '';
    return date.toISOString().split('T')[0];
};

function RegisterForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

    // Already signed in: registering again makes no sense — go to the portal.
    // (The Google-prefill handover arrives unauthenticated, so it's unaffected.)
    useEffect(() => {
        if (!isAuthLoading && isAuthenticated) router.replace('/dashboard');
    }, [isAuthLoading, isAuthenticated, router]);
    const { programmes, departmentForProgramme, isConfigured: hasProgrammes } = useProgrammes();
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [isExistingMember, setIsExistingMember] = useState(false);
    const [accountExists, setAccountExists] = useState(false);
    const [dbRecord, setDbRecord] = useState<Partial<RegistrationForm> | null>(null);

    // Name/email handed over from "Sign in with Google" on /login (verified
    // by the backend). Pre-fills the form but changes nothing about the flow:
    // the identifier step and its security checks still apply.
    const [googlePrefill] = useState<Pick<RegistrationForm, 'email' | 'firstName' | 'lastName'> | null>(() => {
        const prefill = {
            email: searchParams.get('email') ?? '',
            firstName: searchParams.get('firstName') ?? '',
            lastName: searchParams.get('lastName') ?? '',
        };
        return prefill.email || prefill.firstName || prefill.lastName ? prefill : null;
    });

    // Single, fully-typed source of truth for all inputs
    const [formData, setFormData] = useState<RegistrationForm>(() => ({
        identifier: '',
        firstName: googlePrefill?.firstName ?? '',
        lastName: googlePrefill?.lastName ?? '',
        otherNames: '',
        gender: '', dateOfBirth: '', department: '', programme: '',
        level: '', yearAdmitted: '',
        email: googlePrefill?.email ?? '',
        phone: '', whatsappNumber: '', password: ''
    }));

    useEffect(() => {
        if (googlePrefill) {
            toast.info('Almost there — verify your student identifier to finish creating your account.');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        if (name === 'programme') {
            // Department is derived from the picklist. When programmes are
            // free text (none configured), there's nothing to derive from, so
            // whatever the applicant typed into Department is left alone.
            const derived = departmentForProgramme(value);
            setFormData(prev => ({ ...prev, programme: value, department: derived || prev.department }));
            return;
        }
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleVerify = async (e: React.FormEvent) => {
        e.preventDefault();
        const v = validateIdentifier(formData.identifier);
        if (!v.isValid) {
            toast.error(v.error || 'Invalid identifier format.');
            return;
        }

        setLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/${formData.identifier}`);

            if (res.ok) {
                const data = await res.json();

                // 1. Check if the user already has an account first
                if (data.hasUserAccount) {
                    setAccountExists(true);
                    setFormData(prev => ({ ...prev, ...data }));
                    setLoading(false);
                    return;
                }

                // 2. If NO account, pre-fill and proceed to step 2
                const sanitizedData = Object.fromEntries(
                    Object.entries(data)
                        .filter(([key]) => Object.prototype.hasOwnProperty.call(formData, key))
                        .map(([key, value]) => [key, value === null ? '' : value])
                ) as Partial<RegistrationForm>;

                setDbRecord(sanitizedData);
                // DB record wins over the Google prefill, but don't let its
                // empty fields blank out what Google already gave us.
                setFormData(prev => {
                    const merged = { ...prev, ...sanitizedData };
                    if (googlePrefill) {
                        merged.email = merged.email || googlePrefill.email;
                        merged.firstName = merged.firstName || googlePrefill.firstName;
                        merged.lastName = merged.lastName || googlePrefill.lastName;
                    }
                    return merged;
                });
                setIsExistingMember(true);
                setAccountExists(false);
                setStep(2);
            } else {
                // --- THE FIX: NEW MEMBER FLOW ---
                toast.info("No existing profile found. Please enter your details.");

                // Clear any old fetched data
                setDbRecord(null);
                setIsExistingMember(false);
                setAccountExists(false);

                // Reset form data to blank, but KEEP the identifier they just
                // typed (and the Google sign-in prefill, when there is one)
                setFormData({
                    identifier: formData.identifier, // Preserve this!
                    firstName: googlePrefill?.firstName ?? '',
                    lastName: googlePrefill?.lastName ?? '',
                    otherNames: '',
                    gender: '', dateOfBirth: '', department: '', programme: '',
                    level: '', yearAdmitted: '',
                    email: googlePrefill?.email ?? '',
                    phone: '', whatsappNumber: '', password: ''
                });

                // Advance to Step 2 to let them fill it out manually
                setStep(2);
            }
        } catch {
            toast.error('Verification failed. Please check your connection.');
        } finally {
            setLoading(false);
        }
    };

    const handleComplete = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const payload = {
                identifier: formData.identifier,
                email: formData.email,
                password: formData.password,
                phone: formData.phone,
                memberDetails: {
                    firstName: formData.firstName,
                    lastName: formData.lastName,
                    otherNames: formData.otherNames || undefined,
                    gender: formData.gender || undefined,
                    dateOfBirth: formData.dateOfBirth ? new Date(formData.dateOfBirth).toISOString() : undefined,
                    department: formData.department,
                    programme: formData.programme,
                    level: formData.level,
                    yearAdmitted: formData.yearAdmitted ? parseInt(formData.yearAdmitted, 10) : undefined,
                    whatsappNumber: formData.whatsappNumber || undefined,
                }
            };

            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            // Handlers for non-JSON or error responses gracefully
            const contentType = res.headers.get('content-type');
            let data: Record<string, string> = {};
            if (contentType && contentType.includes('application/json')) {
                data = await res.json();
            } else {
                const text = await res.text();
                data = { message: text || 'An unexpected error occurred.' };
            }

            if (res.status === 409) {
                toast.error("This email is already in use. Please use a different one or login.");
                setLoading(false);
                return;
            }

            if (!res.ok) {
                throw new Error(data.message || 'Registration failed');
            }

            toast.success('Account created successfully!');
            router.push('/login');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'An unexpected error occurred.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell active="register" wide>

                {/* --- PROGRESS BAR (design: 3 equal segments) --- */}
                {!accountExists && (
                    <div className="flex gap-1.5 mb-[26px]">
                        {[1, 2, 3].map((s) => (
                            <div
                                key={s}
                                className={`flex-1 h-1 rounded-full transition-colors duration-500 ${
                                    step >= s ? 'bg-[#c9962f]' : 'bg-[#dcdfe6]'
                                }`}
                            />
                        ))}
                    </div>
                )}

                {/* --- STEP 1: VERIFICATION --- */}
                {step === 1 && !accountExists && (
                    <form onSubmit={handleVerify} className="space-y-5 animate-in fade-in duration-300">
                        <div className="mb-6">
                            <h2 className="font-display text-3xl font-bold tracking-[-0.5px] text-[#0e1729]">Verify your identity</h2>
                            <p className="text-[#6b7488] text-[15px] mt-1.5">Enter your student ID to begin registration.</p>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Student ID (Index or Reference Number)</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-ink-faint">
                                    <FontAwesomeIcon icon={faIdCard} className="w-4 h-4" />
                                </span>
                                <input
                                    name="identifier"
                                    value={formData.identifier || ''}
                                    onChange={handleChange}
                                    className="w-full pl-10 pr-4 py-4 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] uppercase font-semibold tracking-wider text-center"
                                    placeholder="UAxxxxxxx or UEBxxxxxxx"
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-[#0e1729] hover:bg-[#1b2c4d] text-white py-3.5 rounded-[10px] font-semibold transition-all duration-300 disabled:opacity-70 disabled:cursor-not-allowed"
                        >
                            {loading ? 'Verifying...' : 'Verify Identity'}
                        </button>
                        <p className="text-center text-sm text-ink-muted mt-6">
                            Already have an account?{' '}
                            <button
                                type="button"
                                onClick={() => router.push('/login')}
                                className="text-ink font-bold underline decoration-amber-accent decoration-2 underline-offset-4"
                            >
                                Login
                            </button>
                        </p>
                    </form>

                )}

                {/* --- STATE: ACCOUNT ALREADY EXISTS --- */}
                {step === 1 && accountExists && (
                    <div className="space-y-6 animate-in zoom-in-95 duration-300">
                        <div className="text-center">
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-lg bg-navy-950 mb-4">
                                <svg className="h-8 w-8 text-amber-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                            </div>
                            <h2 className="font-display text-3xl font-bold tracking-[-0.5px] text-[#0e1729]">Account Already Exists</h2>
                            <p className="text-ink-muted text-sm mt-2">
                                An active user account is already linked to this ID.
                            </p>
                        </div>

                        {/* Bio-Data Display Card */}
                        <div className="bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] p-5 space-y-3">
                            <div className="flex justify-between border-b border-line-soft pb-2 text-sm">
                                <span className="text-ink-faint font-bold text-xs uppercase tracking-wider">Name</span>
                                <span className="font-bold text-ink">{formData.firstName} {formData.lastName}</span>
                            </div>
                            <div className="flex justify-between border-b border-line-soft pb-2 text-sm">
                                <span className="text-ink-faint font-bold text-xs uppercase tracking-wider">Programme</span>
                                <span className="font-bold text-ink">{formData.programme || 'N/A'}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-ink-faint font-bold text-xs uppercase tracking-wider">Level</span>
                                <span className="font-bold text-ink">{formData.level || 'N/A'}</span>
                            </div>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <button
                                onClick={() => { setAccountExists(false); setFormData({ ...formData, identifier: '' }); }}
                                className="w-1/3 border-[1.5px] border-[#dcdfe6] text-[#5a6478] py-3 rounded-[10px] font-semibold hover:bg-white transition"
                            >
                                Start Over
                            </button>
                            <button
                                onClick={() => router.push('/login')}
                                className="w-2/3 bg-[#0e1729] hover:bg-[#1b2c4d] text-white py-3 rounded-[10px] font-semibold transition-all duration-300"
                            >
                                Go to Login
                            </button>
                        </div>
                    </div>
                )}

                {/* --- STEP 2: PROFILE DATA (With Staggered Entry Transitions & Labels) --- */}
                {step === 2 && (
                    <form onSubmit={(e) => { e.preventDefault(); setStep(3); }} className="space-y-4">
                        <div className="mb-6 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both">
                            <h2 className="font-display text-3xl font-bold tracking-[-0.5px] text-[#0e1729]">
                                {isExistingMember ? 'Confirm Details' : 'Complete Profile'}
                            </h2>
                            <p className="text-ink-muted text-sm mt-1">Please ensure your information is accurate</p>
                        </div>

                        {/* First & Last Name */}
                        <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '100ms' }}>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">First Name</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-faint">
                                        <FontAwesomeIcon icon={faUser} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="firstName"
                                        value={formData.firstName || ''}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.firstName}
                                        placeholder="First Name"
                                        className="w-full pl-9 pr-3 py-3 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink placeholder-ink-faint focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Last Name</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-faint">
                                        <FontAwesomeIcon icon={faUser} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="lastName"
                                        value={formData.lastName || ''}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.lastName}
                                        placeholder="Last Name"
                                        className="w-full pl-9 pr-3 py-3 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink placeholder-ink-faint focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Other Names */}
                        <div className="space-y-1 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '175ms' }}>
                            <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Other Names (Optional)</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-ink-faint">
                                    <FontAwesomeIcon icon={faUser} className="w-4 h-4" />
                                </span>
                                <input
                                    name="otherNames"
                                    value={formData.otherNames || ''}
                                    onChange={handleChange}
                                    disabled={!!dbRecord?.otherNames}
                                    placeholder="Other Names"
                                    className="w-full pl-10 pr-4 py-3 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink placeholder-ink-faint focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                />
                            </div>
                        </div>

                        {/* Gender & DOB */}
                        <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '250ms' }}>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Gender</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-faint">
                                        <FontAwesomeIcon icon={faVenusMars} className="w-4 h-4" />
                                    </span>
                                    <select
                                        name="gender"
                                        value={formData.gender || ''}
                                        required
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.gender}
                                        className="w-full pl-9 pr-3 py-3 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                    >
                                        <option value="" disabled>Gender</option>
                                        <option value="MALE">Male</option>
                                        <option value="FEMALE">Female</option>
                                    </select>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Date of Birth</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-faint">
                                        <FontAwesomeIcon icon={faCalendarAlt} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="dateOfBirth"
                                        type="date"
                                        value={formatDateForInput(formData.dateOfBirth)}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.dateOfBirth}
                                        className="w-full pl-9 pr-3 py-3 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Programme */}
                        <div className="space-y-1 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '325ms' }}>
                            <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Programme of Study</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-ink-faint">
                                    <FontAwesomeIcon icon={faBook} className="w-4 h-4" />
                                </span>
                                {/* Associations that don't keep a programme list get a
                                    plain text field — an empty dropdown would be a
                                    dead end on a form the applicant must complete. */}
                                {hasProgrammes ? (
                                    <select
                                        name="programme"
                                        value={formData.programme || ''}
                                        required
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.programme}
                                        className="w-full pl-10 pr-4 py-3 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                    >
                                        <option value="" disabled>Select Programme</option>
                                        {/* A member whose stored programme has since been
                                            retired keeps it as a valid choice. */}
                                        {formData.programme && !programmes.some(p => p.programme === formData.programme) && (
                                            <option value={formData.programme}>{formData.programme}</option>
                                        )}
                                        {programmes.map(p => (
                                            <option key={p.programme} value={p.programme}>{p.programme}</option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        name="programme"
                                        value={formData.programme || ''}
                                        required
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.programme}
                                        placeholder="Your programme of study"
                                        className="w-full pl-10 pr-4 py-3 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                    />
                                )}
                            </div>
                        </div>

                        {/* Department (auto-filled from Programme) */}
                        <div className="space-y-1 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '400ms' }}>
                            <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Department</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-ink-faint">
                                    <FontAwesomeIcon icon={faBuilding} className="w-4 h-4" />
                                </span>
                                {/* Read-only while it can be derived from the picklist;
                                    editable when there is no picklist to derive from. */}
                                <input
                                    name="department"
                                    value={formData.department || ''}
                                    onChange={handleChange}
                                    disabled={hasProgrammes}
                                    placeholder={hasProgrammes ? 'Auto-filled from Programme' : 'Your department'}
                                    className={
                                        hasProgrammes
                                            ? 'w-full pl-10 pr-4 py-3 bg-[#eef0f3] border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink-faint placeholder-ink-faint cursor-not-allowed transition-all duration-200'
                                            : 'w-full pl-10 pr-4 py-3 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] transition-all duration-200'
                                    }
                                />
                            </div>
                        </div>

                        {/* Level & Year Admitted */}
                        <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '475ms' }}>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Academic Level</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-faint">
                                        <FontAwesomeIcon icon={faLayerGroup} className="w-4 h-4" />
                                    </span>
                                    <select
                                        name="level"
                                        value={formData.level || ''}
                                        required
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.level}
                                        className="w-full pl-9 pr-3 py-3 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                    >
                                        <option value="" disabled>Level</option>
                                        <option value="100">100</option>
                                        <option value="200">200</option>
                                        <option value="300">300</option>
                                        <option value="400">400</option>
                                        <option value="500">500</option>
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Year Admitted</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-faint">
                                        <FontAwesomeIcon icon={faSchool} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="yearAdmitted"
                                        type="number"
                                        value={formData.yearAdmitted || ''}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.yearAdmitted}
                                        placeholder="Year Admitted"
                                        className="w-full p-3 pl-9 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink placeholder-ink-faint focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Phone & WhatsApp */}
                        <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '550ms' }}>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Phone Number</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-faint">
                                        <FontAwesomeIcon icon={faPhone} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="phone"
                                        type="tel"
                                        value={formData.phone || ''}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.phone}
                                        placeholder="Phone Number"
                                        className="w-full p-3 pl-9 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink placeholder-ink-faint focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">WhatsApp (Optional)</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-faint">
                                        <FontAwesomeIcon icon={faComments} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="whatsappNumber"
                                        type="tel"
                                        value={formData.whatsappNumber || ''}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.whatsappNumber}
                                        placeholder="WhatsApp"
                                        className="w-full p-3 pl-9 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink placeholder-ink-faint focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] disabled:bg-panel-alt disabled:text-ink-faint disabled:cursor-not-allowed transition-all duration-200"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-3 pt-4 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '625ms' }}>
                            <button type="button" onClick={() => setStep(1)} className="w-1/3 border-[1.5px] border-[#dcdfe6] text-[#5a6478] py-3 rounded-[10px] font-semibold hover:bg-white transition">
                                <FontAwesomeIcon icon={faArrowLeft} className="mr-1.5" /> Back
                            </button>
                            <button type="submit" className="w-2/3 bg-[#0e1729] hover:bg-[#1b2c4d] text-white py-3 rounded-[10px] font-semibold transition-all duration-300">Continue to Security</button>
                        </div>
                    </form>
                )}

                {/* --- STEP 3: CREDENTIALS --- */}
                {step === 3 && (
                    <form onSubmit={handleComplete} className="space-y-5 animate-in slide-in-from-right-4 duration-300">
                        <div className="mb-6">
                            <h2 className="font-display text-3xl font-bold tracking-[-0.5px] text-[#0e1729]">Account Security</h2>
                            <p className="text-ink-muted text-sm mt-1">Set up your login credentials</p>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Email Address</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-ink-faint">
                                    <FontAwesomeIcon icon={faEnvelope} className="w-4 h-4" />
                                </span>
                                <input
                                    name="email"
                                    type="email"
                                    value={formData.email || ''}
                                    onChange={handleChange}
                                    className="w-full p-4 pl-10 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink placeholder-ink-faint focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] transition-all duration-200"
                                    placeholder="Email Address"
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-ink-faint uppercase tracking-wider block">Create Password</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-ink-faint">
                                    <FontAwesomeIcon icon={faLock} className="w-4 h-4" />
                                </span>
                                <input
                                    name="password"
                                    type="password"
                                    value={formData.password || ''}
                                    onChange={handleChange}
                                    className="w-full p-4 pl-10 bg-white border-[1.5px] border-[#dcdfe6] rounded-[10px] outline-none text-sm text-ink placeholder-ink-faint focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)] transition-all duration-200"
                                    placeholder="Create Password (Min 8 characters)"
                                    minLength={8}
                                    required
                                />
                            </div>
                        </div>

                        <div className="flex gap-3 pt-4">
                            <button type="button" onClick={() => setStep(2)} className="w-1/3 border-[1.5px] border-[#dcdfe6] text-[#5a6478] py-3 rounded-[10px] font-semibold hover:bg-white transition">Back</button>
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-2/3 bg-[#0e1729] text-white py-3 rounded-[10px] font-semibold hover:bg-[#1b2c4d] transition disabled:opacity-70"
                            >
                                {loading ? 'Creating Account...' : 'Finalize Registration'}
                            </button>
                        </div>
                        <p className="text-center text-sm text-ink-muted mt-6">
                            Already have an account?{' '}
                            <button
                                type="button"
                                onClick={() => router.push('/login')}
                                className="text-ink font-bold underline decoration-amber-accent decoration-2 underline-offset-4"
                            >
                                Login
                            </button>
                        </p>
                    </form>
                )}

        </AuthShell>
    );
}

// useSearchParams (the Google sign-in prefill) requires a Suspense boundary
// so the static prerender doesn't bail out.
export default function RegisterPage() {
    return (
        <Suspense fallback={null}>
            <RegisterForm />
        </Suspense>
    );
}