'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { validateIdentifier } from '@/utils/validators';
import { toast } from 'sonner';

interface RegistrationForm {
    identifier: string;
    firstName: string;
    lastName: string;
    otherNames: string;
    gender: 'MALE' | 'FEMALE';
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
        gender: 'MALE', dateOfBirth: '', department: '', programme: '',
        level: '', yearAdmitted: '', email: '', phone: '',
        whatsappNumber: '', password: ''
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleVerify = async (e: React.FormEvent) => {
        e.preventDefault();
        const v = validateIdentifier(formData.identifier);
        if (!v.isValid) { alert(v.error); return; }

        setLoading(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/${formData.identifier}`);
            if (res.ok) {
                const data = await res.json();

                const sanitizedData = Object.fromEntries(
                    Object.entries(data).map(([key, value]) => [key, value === null ? '' : value])
                );

                // 1. Save the snapshot of what the DB actually holds
                setDbRecord(sanitizedData);

                setFormData(prev => ({ ...prev, ...sanitizedData }));
                setIsExistingMember(true);

                if (data.hasUserAccount || data.user) {
                    setAccountExists(true);
                    return;
                }
            } else {
                setDbRecord(null); // Reset snapshot if not found
                setIsExistingMember(false);
                setAccountExists(false);
            }
            setStep(2);
        } catch {
            alert('Verification failed. Please check your connection.');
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
                    otherNames: formData.otherNames,
                    gender: formData.gender,
                    dateOfBirth: formData.dateOfBirth ? new Date(formData.dateOfBirth).toISOString() : undefined,
                    department: formData.department,
                    programme: formData.programme,
                    level: formData.level,
                    yearAdmitted: formData.yearAdmitted ? parseInt(formData.yearAdmitted, 10) : undefined,
                    whatsappNumber: formData.whatsappNumber,
                }
            };

            const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            // 1. Always parse the response body first
            const data = await res.json();

            // 2. Handle the 409 Conflict (Email taken)
            if (res.status === 409) {
                toast.error("This email is already in use. Please use a different one or login.");
                setLoading(false); // Ensure loading is stopped
                return; // Stop execution
            }

            if (!res.ok) {
                throw new Error(data.message || 'Registration failed');
            }

            toast.success('Account created successfully!'); // Optional: Use toast for success too!
            router.push('/login');
        } catch (err) {
            // console.error("Registration Error:", err);
            toast.error(err instanceof Error ? err.message : 'An unexpected error occurred.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
            <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-8 border border-slate-100">

                {/* --- STEP 1: VERIFICATION --- */}
                {step === 1 && !accountExists && (
                    <form onSubmit={handleVerify} className="space-y-4 animate-in fade-in duration-300">
                        <div className="text-center mb-6">
                            <h2 className="text-2xl font-bold text-slate-900">Verify Identity</h2>
                            <p className="text-slate-500 text-sm mt-1">Enter your student ID to begin</p>
                        </div>
                        <input
                            name="identifier"
                            value={formData.identifier || ''}
                            onChange={handleChange}
                            className="w-full p-4 border rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 uppercase"
                            placeholder="UAxxxxxxx or UEBxxxxxxx"
                            required
                        />
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-blue-600 text-white py-4 rounded-2xl font-bold hover:bg-blue-700 transition disabled:opacity-70"
                        >
                            {loading ? 'Verifying...' : 'Verify Identity'}
                        </button>
                    </form>
                )}

                {/* --- NEW UI: ACCOUNT ALREADY EXISTS --- */}
                {step === 1 && accountExists && (
                    <div className="space-y-6 animate-in zoom-in-95 duration-300">
                        <div className="text-center">
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 mb-4">
                                <svg className="h-8 w-8 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                            </div>
                            <h2 className="text-2xl font-bold text-slate-900">Account Already Exists</h2>
                            <p className="text-slate-500 text-sm mt-2">
                                An active user account is already linked to this ID.
                            </p>
                        </div>

                        {/* Bio-Data Display Card */}
                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3">
                            <div className="flex justify-between border-b border-slate-200 pb-2">
                                <span className="text-slate-500 text-sm">Name</span>
                                <span className="font-semibold text-slate-900">{formData.firstName} {formData.lastName}</span>
                            </div>
                            <div className="flex justify-between border-b border-slate-200 pb-2">
                                <span className="text-slate-500 text-sm">Programme</span>
                                <span className="font-medium text-slate-900">{formData.programme || 'N/A'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500 text-sm">Level</span>
                                <span className="font-medium text-slate-900">{formData.level || 'N/A'}</span>
                            </div>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <button
                                onClick={() => { setAccountExists(false); setFormData({ ...formData, identifier: '' }); }}
                                className="w-1/3 border border-slate-200 text-slate-600 py-3 rounded-2xl font-bold hover:bg-slate-100 transition"
                            >
                                Start Over
                            </button>
                            <button
                                onClick={() => router.push('/login')}
                                className="w-2/3 bg-amber-500 text-white py-3 rounded-2xl font-bold hover:bg-amber-600 transition shadow-lg shadow-amber-200"
                            >
                                Go to Login
                            </button>
                        </div>
                    </div>
                )}

                {/* --- STEP 2: PROFILE DATA --- */}
                {step === 2 && (
                    <form onSubmit={(e) => { e.preventDefault(); setStep(3); }} className="space-y-4 animate-in slide-in-from-right-4 duration-300">
                        <div className="text-center mb-6">
                            <h2 className="text-2xl font-bold text-slate-900">
                                {isExistingMember ? 'Confirm Details' : 'Complete Profile'}
                            </h2>
                            <p className="text-slate-500 text-sm mt-1">Please ensure your information is accurate</p>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <input
                                name="firstName"
                                value={formData.firstName || ''}
                                onChange={handleChange}
                                disabled={!!dbRecord?.firstName} // LOCK IF DB HAS IT
                                placeholder="First Name"
                                className="p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                required
                            />
                            <input
                                name="lastName"
                                value={formData.lastName || ''}
                                onChange={handleChange}
                                disabled={!!dbRecord?.lastName}
                                placeholder="Last Name"
                                className="p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                required
                            />
                        </div>

                        <input
                            name="otherNames"
                            value={formData.otherNames || ''}
                            onChange={handleChange}
                            disabled={!!dbRecord?.otherNames}
                            placeholder="Other Names (Optional)"
                            className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <select
                                name="gender"
                                value={formData.gender || ''} // Defaults to empty string
                                required // This forces validation
                                onChange={handleChange}
                                disabled={!!dbRecord?.gender}
                                className="p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                            >
                                <option value="" disabled>Gender</option>
                                <option value="MALE">Male</option>
                                <option value="FEMALE">Female</option>
                            </select>
                            <input
                                name="dateOfBirth"
                                type="date"
                                value={formData.dateOfBirth ? new Date(formData.dateOfBirth).toISOString().split('T')[0] : ''}
                                onChange={handleChange}
                                disabled={!!dbRecord?.dateOfBirth}
                                className="p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                required
                            />
                        </div>

                        <input
                            name="department"
                            value={formData.department || ''}
                            onChange={handleChange}
                            disabled={!!dbRecord?.department}
                            placeholder="Department"
                            className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                            required
                        />
                        <input
                            name="programme"
                            value={formData.programme || ''}
                            onChange={handleChange}
                            disabled={!!dbRecord?.programme}
                            placeholder="Programme"
                            className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                            required
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <select
                                name="level"
                                value={formData.level || ''}
                                required
                                onChange={handleChange}
                                disabled={!!dbRecord?.level}
                                className="p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                            >
                                <option value="" disabled>Level</option>
                                <option value="100">100</option>
                                <option value="200">200</option>
                                <option value="300">300</option>
                                <option value="400">400</option>
                            </select>

                            {/*<input*/}
                            {/*    name="level"*/}
                            {/*    value={formData.level || ''}*/}
                            {/*    onChange={handleChange}*/}
                            {/*    disabled={!!dbRecord?.level}*/}

                            {/*    className="p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"*/}
                            {/*    required*/}
                            {/*/>*/}
                            <input
                                name="yearAdmitted"
                                type="number"
                                value={formData.yearAdmitted || ''}
                                onChange={handleChange}
                                disabled={!!dbRecord?.yearAdmitted}
                                placeholder="Year Admitted"
                                className="p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                required
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <input
                                name="phone"
                                type="tel"
                                value={formData.phone || ''}
                                onChange={handleChange}
                                disabled={!!dbRecord?.phone}
                                placeholder="Phone Number"
                                className="p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                required
                            />
                            <input
                                name="whatsappNumber"
                                type="tel"
                                value={formData.whatsappNumber || ''}
                                onChange={handleChange}
                                disabled={!!dbRecord?.whatsappNumber}
                                placeholder="WhatsApp"
                                className="p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                        </div>

                        <div className="flex gap-3 pt-4">
                            <button type="button" onClick={() => setStep(1)} className="w-1/3 border border-slate-200 text-slate-600 py-3 rounded-2xl font-bold hover:bg-slate-50 transition">Back</button>
                            <button type="submit" className="w-2/3 bg-blue-600 text-white py-3 rounded-2xl font-bold hover:bg-blue-700 transition">Continue to Security</button>
                        </div>
                    </form>
                )}

                {/* --- STEP 3: CREDENTIALS --- */}
                {step === 3 && (
                    <form onSubmit={handleComplete} className="space-y-4 animate-in slide-in-from-right-4 duration-300">
                        <div className="text-center mb-6">
                            <h2 className="text-2xl font-bold text-slate-900">Account Security</h2>
                            <p className="text-slate-500 text-sm mt-1">Set up your login credentials</p>
                        </div>

                        <input
                            name="email"
                            type="email"
                            value={formData.email || ''}
                            onChange={handleChange}
                            className="w-full p-4 border rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                            placeholder="Email Address"
                            required
                        />
                        <input
                            name="password"
                            type="password"
                            value={formData.password || ''}
                            onChange={handleChange}
                            className="w-full p-4 border rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                            placeholder="Create Password (Min 8 characters)"
                            minLength={8}
                            required
                        />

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
                    </form>
                )}

            </div>
        </div>
    );
}