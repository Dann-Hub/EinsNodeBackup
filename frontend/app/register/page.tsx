'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { validateIdentifier } from '@/utils/validators';
import { PROGRAMMES, departmentForProgramme } from '@/utils/programmes';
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

export default function RegisterPage() {
    const router = useRouter();
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [isExistingMember, setIsExistingMember] = useState(false);
    const [accountExists, setAccountExists] = useState(false);
    const [dbRecord, setDbRecord] = useState<Partial<RegistrationForm> | null>(null);

    // Single, fully-typed source of truth for all inputs
    const [formData, setFormData] = useState<RegistrationForm>({
        identifier: '', firstName: '', lastName: '', otherNames: '',
        gender: '', dateOfBirth: '', department: '', programme: '',
        level: '', yearAdmitted: '', email: '', phone: '',
        whatsappNumber: '', password: ''
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        if (name === 'programme') {
            setFormData(prev => ({ ...prev, programme: value, department: departmentForProgramme(value) }));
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
                setFormData(prev => ({ ...prev, ...sanitizedData }));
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

                // Reset form data to blank, but KEEP the identifier they just typed
                setFormData({
                    identifier: formData.identifier, // Preserve this!
                    firstName: '', lastName: '', otherNames: '',
                    gender: '', dateOfBirth: '', department: '', programme: '',
                    level: '', yearAdmitted: '', email: '', phone: '',
                    whatsappNumber: '', password: ''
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
        <div className="relative min-h-screen bg-[#f4f6f9] text-[#091530] flex items-center justify-center p-6 overflow-hidden select-none">

            {/* --- LIGHT BACKGROUND PATTERNS & GLOWS --- */}
            <div className="absolute inset-0 overflow-hidden -z-10">
                <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-blue-100/40 blur-[130px] animate-pulse" style={{ animationDuration: '9s' }} />
                <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-[#facc15]/10 blur-[130px] animate-pulse" style={{ animationDuration: '11s' }} />
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f080_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f080_1px,transparent_1px)] bg-size-[32px_32px]" />
            </div>

            <div className="w-full max-w-lg bg-white/95 backdrop-blur-xl rounded-3xl shadow-[0_0_50px_-12px_rgba(2,8,23,0.08)] p-8 border border-slate-200/80 relative overflow-hidden">

                {/* --- PROGRESS DOT STEPPER --- */}
                {!accountExists && (
                    <div className="flex items-center justify-center gap-2 mb-8">
                        {[1, 2, 3].map((s) => (
                            <div
                                key={s}
                                className={`h-1.5 rounded-full transition-all duration-500 ${
                                    step === s
                                        ? 'w-10 bg-[#facc15]'
                                        : step > s
                                            ? 'w-3 bg-emerald-500/80'
                                            : 'w-3 bg-slate-200'
                                }`}
                            />
                        ))}
                    </div>
                )}

                {/* --- STEP 1: VERIFICATION --- */}
                {step === 1 && !accountExists && (
                    <form onSubmit={handleVerify} className="space-y-5 animate-in fade-in duration-300">
                        <div className="text-center mb-6">
                            <h2 className="text-2xl font-black text-[#091530]">Verify Identity</h2>
                            <p className="text-slate-500 text-sm mt-1">Enter your student ID to begin</p>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Student ID (Index or Reference Number)</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                                    <FontAwesomeIcon icon={faIdCard} className="w-4 h-4" />
                                </span>
                                <input
                                    name="identifier"
                                    value={formData.identifier || ''}
                                    onChange={handleChange}
                                    className="w-full pl-10 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none text-sm text-[#091530] focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 uppercase font-semibold tracking-wider text-center"
                                    placeholder="UAxxxxxxx or UEBxxxxxxx"
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-[#facc15] hover:bg-[#eab308] text-[#020817] py-4 rounded-2xl font-bold transition-all duration-300 hover:shadow-[0_0_20px_rgba(250,204,21,0.25)] hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-70 disabled:cursor-not-allowed"
                        >
                            {loading ? 'Verifying...' : 'Verify Identity'}
                        </button>
                        <p className="text-center text-sm text-slate-500 mt-6">
                            Already have an account?{' '}
                            <button
                                type="button"
                                onClick={() => router.push('/login')}
                                className="text-[#facc15] font-bold hover:underline"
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
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#facc15]/10 border border-[#facc15]/20 mb-4">
                                <svg className="h-8 w-8 text-[#facc15]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                            </div>
                            <h2 className="text-2xl font-black text-[#091530]">Account Already Exists</h2>
                            <p className="text-slate-500 text-sm mt-2">
                                An active user account is already linked to this ID.
                            </p>
                        </div>

                        {/* Bio-Data Display Card */}
                        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-3">
                            <div className="flex justify-between border-b border-slate-200/60 pb-2 text-sm">
                                <span className="text-slate-400 font-bold text-xs uppercase tracking-wider">Name</span>
                                <span className="font-bold text-[#091530]">{formData.firstName} {formData.lastName}</span>
                            </div>
                            <div className="flex justify-between border-b border-slate-200/60 pb-2 text-sm">
                                <span className="text-slate-400 font-bold text-xs uppercase tracking-wider">Programme</span>
                                <span className="font-bold text-[#091530]">{formData.programme || 'N/A'}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-slate-400 font-bold text-xs uppercase tracking-wider">Level</span>
                                <span className="font-bold text-[#091530]">{formData.level || 'N/A'}</span>
                            </div>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <button
                                onClick={() => { setAccountExists(false); setFormData({ ...formData, identifier: '' }); }}
                                className="w-1/3 border border-slate-200 text-slate-600 py-3 rounded-2xl font-bold hover:bg-slate-50 transition"
                            >
                                Start Over
                            </button>
                            <button
                                onClick={() => router.push('/login')}
                                className="w-2/3 bg-[#facc15] hover:bg-[#eab308] text-[#020817] py-3 rounded-2xl font-bold transition-all duration-300 hover:shadow-[0_0_20px_rgba(250,204,21,0.25)] hover:-translate-y-0.5 active:translate-y-0"
                            >
                                Go to Login
                            </button>
                        </div>
                    </div>
                )}

                {/* --- STEP 2: PROFILE DATA (With Staggered Entry Transitions & Labels) --- */}
                {step === 2 && (
                    <form onSubmit={(e) => { e.preventDefault(); setStep(3); }} className="space-y-4">
                        <div className="text-center mb-6 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both">
                            <h2 className="text-2xl font-black text-[#091530]">
                                {isExistingMember ? 'Confirm Details' : 'Complete Profile'}
                            </h2>
                            <p className="text-slate-500 text-sm mt-1">Please ensure your information is accurate</p>
                        </div>

                        {/* First & Last Name */}
                        <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '100ms' }}>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">First Name</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                                        <FontAwesomeIcon icon={faUser} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="firstName"
                                        value={formData.firstName || ''}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.firstName}
                                        placeholder="First Name"
                                        className="w-full pl-9 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] placeholder-slate-400 focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Last Name</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                                        <FontAwesomeIcon icon={faUser} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="lastName"
                                        value={formData.lastName || ''}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.lastName}
                                        placeholder="Last Name"
                                        className="w-full pl-9 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] placeholder-slate-400 focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Other Names */}
                        <div className="space-y-1 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '175ms' }}>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Other Names (Optional)</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                                    <FontAwesomeIcon icon={faUser} className="w-4 h-4" />
                                </span>
                                <input
                                    name="otherNames"
                                    value={formData.otherNames || ''}
                                    onChange={handleChange}
                                    disabled={!!dbRecord?.otherNames}
                                    placeholder="Other Names"
                                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] placeholder-slate-400 focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200"
                                />
                            </div>
                        </div>

                        {/* Gender & DOB */}
                        <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '250ms' }}>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Gender</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                                        <FontAwesomeIcon icon={faVenusMars} className="w-4 h-4" />
                                    </span>
                                    <select
                                        name="gender"
                                        value={formData.gender || ''}
                                        required
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.gender}
                                        className="w-full pl-9 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200"
                                    >
                                        <option value="" disabled>Gender</option>
                                        <option value="MALE">Male</option>
                                        <option value="FEMALE">Female</option>
                                    </select>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Date of Birth</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                                        <FontAwesomeIcon icon={faCalendarAlt} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="dateOfBirth"
                                        type="date"
                                        value={formatDateForInput(formData.dateOfBirth)}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.dateOfBirth}
                                        className="w-full pl-9 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Programme */}
                        <div className="space-y-1 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '325ms' }}>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Programme of Study</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                                    <FontAwesomeIcon icon={faBook} className="w-4 h-4" />
                                </span>
                                <select
                                    name="programme"
                                    value={formData.programme || ''}
                                    required
                                    onChange={handleChange}
                                    disabled={!!dbRecord?.programme}
                                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200"
                                >
                                    <option value="" disabled>Select Programme</option>
                                    {PROGRAMMES.map(p => (
                                        <option key={p.programme} value={p.programme}>{p.programme}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Department (auto-filled from Programme) */}
                        <div className="space-y-1 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '400ms' }}>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Department</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                                    <FontAwesomeIcon icon={faBuilding} className="w-4 h-4" />
                                </span>
                                <input
                                    name="department"
                                    value={formData.department || ''}
                                    disabled
                                    placeholder="Auto-filled from Programme"
                                    className="w-full pl-10 pr-4 py-3 bg-slate-100 border border-slate-200 rounded-xl outline-none text-sm text-slate-400 placeholder-slate-400 cursor-not-allowed transition-all duration-200"
                                />
                            </div>
                        </div>

                        {/* Level & Year Admitted */}
                        <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '475ms' }}>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Academic Level</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                                        <FontAwesomeIcon icon={faLayerGroup} className="w-4 h-4" />
                                    </span>
                                    <select
                                        name="level"
                                        value={formData.level || ''}
                                        required
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.level}
                                        className="w-full pl-9 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200"
                                    >
                                        <option value="" disabled>Level</option>
                                        <option value="100">100</option>
                                        <option value="200">200</option>
                                        <option value="300">300</option>
                                        <option value="400">400</option>
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Year Admitted</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                                        <FontAwesomeIcon icon={faSchool} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="yearAdmitted"
                                        type="number"
                                        value={formData.yearAdmitted || ''}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.yearAdmitted}
                                        placeholder="Year Admitted"
                                        className="w-full p-3 pl-9 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] placeholder-slate-400 focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Phone & WhatsApp */}
                        <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '550ms' }}>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Phone Number</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                                        <FontAwesomeIcon icon={faPhone} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="phone"
                                        type="tel"
                                        value={formData.phone || ''}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.phone}
                                        placeholder="Phone Number"
                                        className="w-full p-3 pl-9 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] placeholder-slate-400 focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">WhatsApp (Optional)</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                                        <FontAwesomeIcon icon={faComments} className="w-4 h-4" />
                                    </span>
                                    <input
                                        name="whatsappNumber"
                                        type="tel"
                                        value={formData.whatsappNumber || ''}
                                        onChange={handleChange}
                                        disabled={!!dbRecord?.whatsappNumber}
                                        placeholder="WhatsApp"
                                        className="w-full p-3 pl-9 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm text-[#091530] placeholder-slate-400 focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-3 pt-4 animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both" style={{ animationDelay: '625ms' }}>
                            <button type="button" onClick={() => setStep(1)} className="w-1/3 border border-slate-200 text-slate-600 py-3 rounded-2xl font-bold hover:bg-slate-50 transition">
                                <FontAwesomeIcon icon={faArrowLeft} className="mr-1.5" /> Back
                            </button>
                            <button type="submit" className="w-2/3 bg-[#facc15] hover:bg-[#eab308] text-[#020817] py-3 rounded-2xl font-bold transition-all duration-300 hover:shadow-[0_0_20px_rgba(250,204,21,0.25)] hover:-translate-y-0.5 active:translate-y-0">Continue to Security</button>
                        </div>
                    </form>
                )}

                {/* --- STEP 3: CREDENTIALS --- */}
                {step === 3 && (
                    <form onSubmit={handleComplete} className="space-y-5 animate-in slide-in-from-right-4 duration-300">
                        <div className="text-center mb-6">
                            <h2 className="text-2xl font-bold text-slate-900">Account Security</h2>
                            <p className="text-slate-500 text-sm mt-1">Set up your login credentials</p>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Email Address</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                                    <FontAwesomeIcon icon={faEnvelope} className="w-4 h-4" />
                                </span>
                                <input
                                    name="email"
                                    type="email"
                                    value={formData.email || ''}
                                    onChange={handleChange}
                                    className="w-full p-4 pl-10 bg-slate-50 border border-slate-200 rounded-2xl outline-none text-sm text-[#091530] placeholder-slate-400 focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 transition-all duration-200"
                                    placeholder="Email Address"
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Create Password</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                                    <FontAwesomeIcon icon={faLock} className="w-4 h-4" />
                                </span>
                                <input
                                    name="password"
                                    type="password"
                                    value={formData.password || ''}
                                    onChange={handleChange}
                                    className="w-full p-4 pl-10 bg-slate-50 border border-slate-200 rounded-2xl outline-none text-sm text-[#091530] placeholder-slate-400 focus:border-[#facc15] focus:ring-2 focus:ring-[#facc15]/10 transition-all duration-200"
                                    placeholder="Create Password (Min 8 characters)"
                                    minLength={8}
                                    required
                                />
                            </div>
                        </div>

                        <div className="flex gap-3 pt-4">
                            <button type="button" onClick={() => setStep(2)} className="w-1/3 border border-slate-200 text-slate-600 py-3 rounded-2xl font-bold hover:bg-slate-50 transition">Back</button>
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-2/3 bg-emerald-600 text-white py-3 rounded-2xl font-bold hover:bg-emerald-700 transition shadow-lg shadow-emerald-200 disabled:opacity-70"
                            >
                                {loading ? 'Creating Account...' : 'Finalize Registration'}
                            </button>
                        </div>
                        <p className="text-center text-sm text-slate-500 mt-6">
                            Already have an account?{' '}
                            <button
                                type="button"
                                onClick={() => router.push('/login')}
                                className="text-emerald-600 font-bold hover:underline"
                            >
                                Login
                            </button>
                        </p>
                    </form>
                )}

            </div>
        </div>
    );
}