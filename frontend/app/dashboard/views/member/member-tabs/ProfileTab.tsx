"use client";

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import {
    User, Mail, Phone, BookOpen, GraduationCap,
    Fingerprint, MapPin, ShieldCheck, IdCard,
    Hash, Download, AlertCircle, Calendar, Camera
} from 'lucide-react';
import { logger } from '@/utils/logger';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;

// --- TYPESCRIPT INTERFACES ---

interface UserAccount {
    role: string;
}

export interface MemberProfileData {
    firstName: string;
    lastName: string;
    otherNames?: string;
    photoUrl?: string;
    programme?: string;
    indexNumber?: string;
    level?: string | number;
    memberCategory?: string;
    department?: string;
    referenceNumber?: string;
    membershipStatus?: string;
    email?: string;
    phone?: string;
    createdAt: string;
    user?: UserAccount;
}

interface HeaderBadgeProps {
    icon: React.ReactNode;
    label: string;
    value?: string | number;
}

interface InfoRowProps {
    label: string;
    value?: string;
    icon: React.ReactElement;
}

interface SystemRowProps {
    label: string;
    value: string;
    isGreen?: boolean;
}

// --- MAIN COMPONENT ---

const MemberProfile = () => {
    const [member, setMember] = useState<MemberProfileData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Ref and state for photo upload
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isUploading, setIsUploading] = useState(false);

    // Profile Fetch logic (restored)
    useEffect(() => {
        const getProfile = async () => {
            try {
                const response = await fetch(`${API_BASE}/members/me/profile`, {
                    method: 'GET',
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json'
                    }
                });

                if (!response.ok) {
                    const rawText = await response.text();
                    let errorMsg = "Failed to fetch profile details.";
                    try {
                        const parsed = JSON.parse(rawText);
                        errorMsg = parsed.message || errorMsg;
                    } catch {
                        errorMsg = rawText || errorMsg;
                    }
                    throw new Error(`[Status ${response.status}] ${errorMsg}`);
                }

                const data = await response.json() as MemberProfileData;
                setMember(data);
            } catch (err) {
                logger.error("Fetch Catch Block:", err);
                setError(err instanceof Error ? err.message : "Could not load profile details.");
            } finally {
                setLoading(false);
            }
        };

        getProfile();
    }, []);

    // Upload Handler
    const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        const formData = new FormData();
        formData.append('photo', file); // 'photo' MUST match the string in your NestJS FileInterceptor('photo')

        try {
            // Using indexNumber or referenceNumber as the identifier for the backend route
            const identifier = member?.indexNumber || member?.referenceNumber;

            if (!identifier) {
                throw new Error("Could not find student identifier for upload.");
            }

            const response = await fetch(`${API_BASE}/members/${identifier}/photo`, {
                method: 'POST',
                credentials: 'include',
                body: formData,
                // Do NOT manually set 'Content-Type': 'multipart/form-data'.
                // Fetch automatically handles boundary headers for FormData.
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => null);
                throw new Error(errData?.message || "Failed to upload photo. Check permissions.");
            }

            // Reload to display the new image
            window.location.reload();
        } catch (err) {
            logger.error("Upload error:", err);
            alert(err instanceof Error ? err.message : "Could not upload photo. Are you authorized?");
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = ''; // Reset input
        }
    };

    if (loading) return <ProfileSkeleton />;
    if (error) return <ErrorState message={error} />;
    if (!member) return null; // Safety check

    const fullName = [member.firstName, member.otherNames, member.lastName]
        .filter(Boolean)
        .join(' ')
        .toUpperCase();

    // Put this right above your 'return' statement
    const hasValidPhoto =
        member?.photoUrl &&
        member.photoUrl !== 'undefined' &&
        member.photoUrl !== 'null';

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">

            {/* 1. HERO IDENTITY CARD */}
            <div className="bg-[#0F172A] rounded-[2.5rem] p-8 md:p-12 text-white relative overflow-hidden shadow-2xl border border-slate-800">
                <div className="absolute -right-20 -top-20 w-80 h-80 bg-[#EAB308] opacity-10 rounded-full blur-3xl"></div>
                <div className="absolute left-1/3 -bottom-10 w-40 h-40 bg-blue-600 opacity-5 rounded-full blur-2xl"></div>

                <div className="relative z-10 flex flex-col md:flex-row items-center gap-10">

                    {/* Interactive Profile Picture Area */}
                    <div className="relative">
                        <div className="relative w-36 h-36 md:w-48 md:h-48 rounded-[2rem] border-4 border-[#EAB308] overflow-hidden bg-slate-800 shadow-2xl flex items-center justify-center transition-transform hover:scale-105 duration-500 group cursor-pointer">

                            {/* Base Image */}
                            {/* Replace your current base image logic with this */}
                            {hasValidPhoto ? (
                                <Image
                                    src={
                                        member.photoUrl!.startsWith('http')
                                            ? member.photoUrl!
                                            : `${API_BASE}${member.photoUrl}`
                                    }
                                    alt="Profile"
                                    fill
                                    sizes="(min-width: 768px) 12rem, 9rem"
                                    className="object-cover"
                                />
                            ) : (
                                <User size={70} className="text-slate-600" />
                            )}

                            {/* Hover Overlay for Upload */}
                            <div
                                onClick={() => !isUploading && fileInputRef.current?.click()}
                                className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col items-center justify-center text-white z-20"
                            >
                                {isUploading ? (
                                    <div className="w-8 h-8 border-4 border-[#EAB308] border-t-transparent rounded-full animate-spin" />
                                ) : (
                                    <>
                                        <Camera size={32} className="mb-2 text-[#EAB308]" />
                                        <span className="text-[10px] font-black uppercase tracking-widest text-center px-2">Update Photo</span>
                                    </>
                                )}
                            </div>

                            {/* Hidden File Input */}
                            <input
                                type="file"
                                accept="image/*"
                                ref={fileInputRef}
                                className="hidden"
                                onChange={handlePhotoUpload}
                            />
                        </div>

                        {/* Status Indicator */}
                        <div className="absolute -bottom-3 -right-3 bg-[#EAB308] text-[#0F172A] p-2.5 rounded-2xl shadow-xl border-4 border-[#0F172A]">
                            <ShieldCheck size={22} fill="currentColor" fillOpacity={0.2} />
                        </div>
                    </div>

                    <div className="text-center md:text-left flex-1">
                        <div className="inline-block px-3 py-1 bg-white/10 border border-white/20 rounded-full mb-2">
                            <p className="text-[10px] font-black tracking-[0.2em] text-[#EAB308] uppercase">
                                Official Member Record
                            </p>
                        </div>

                        <h1 className="text-4xl md:text-6xl font-black tracking-wide leading-none mb-1">
                            {fullName}
                        </h1>

                        <p className="text-slate-400 text-lg md:text-xl font-medium mb-3 max-w-xl">
                            {member.programme || 'Programme details pending'}
                        </p>

                        <div className="flex flex-wrap justify-center md:justify-start gap-5">
                            <HeaderBadge icon={<Hash size={14}/>} label="INDEX NUMBER" value={member.indexNumber || member.referenceNumber} />
                            <HeaderBadge icon={<GraduationCap size={14}/>} label="LEVEL" value={member.level} />
                            <HeaderBadge icon={<Calendar size={14}/>} label="CATEGORY" value={member.memberCategory} />
                        </div>
                    </div>
                </div>
            </div>

            {/* 2. INFORMATION DATA GRID */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-slate-200">
                        <div className="flex items-center gap-3 mb-10">
                            <div className="p-2 bg-[#EAB308]/10 rounded-lg">
                                <BookOpen size={20} className="text-[#EAB308]" />
                            </div>
                            <h3 className="text-[#0F172A] font-black text-sm uppercase tracking-widest">Academic Credentials</h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-y-10 gap-x-12">
                            <InfoRow label="College / Department" value={member.department} icon={<MapPin />} />
                            <InfoRow label="Current Programme" value={member.programme} icon={<IdCard />} />
                            <InfoRow label="Reference ID" value={member.referenceNumber} icon={<Fingerprint />} />
                            <InfoRow label="Academic Standing" value={member.membershipStatus || 'ACTIVE'} icon={<ShieldCheck />} />
                        </div>
                    </div>

                    <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-slate-200">
                        <div className="flex items-center gap-3 mb-10">
                            <div className="p-2 bg-[#EAB308]/10 rounded-lg">
                                <Mail size={20} className="text-[#EAB308]" />
                            </div>
                            <h3 className="text-[#0F172A] font-black text-sm uppercase tracking-widest">Contact Information</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-y-10 gap-x-12">
                            <InfoRow label="University Email" value={member.email} icon={<Mail />} />
                            <InfoRow label="Personal Phone" value={member.phone || "Not linked"} icon={<Phone />} />
                        </div>
                    </div>
                </div>

                <div className="space-y-6">
                    <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-slate-200 h-full flex flex-col">
                        <h3 className="text-[#0F172A] font-black text-sm uppercase tracking-widest mb-8">Account Summary</h3>

                        <div className="space-y-5 flex-1">
                            <SystemRow
                                label="Registration Date"
                                value={new Date(member.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                            />
                            <SystemRow label="Access Role" value={member.user?.role || 'MEMBER'} />
                            <SystemRow label="Account Status" value="VERIFIED" isGreen />
                        </div>

                        <div className="mt-12 space-y-4">
                            <button className="w-full bg-[#0F172A] text-white py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-3 hover:bg-slate-800 transition-all shadow-xl shadow-slate-200 group active:scale-95">
                                <Download size={18} className="text-[#EAB308] group-hover:animate-bounce" />
                                Get Virtual ID Card
                            </button>

                            <div className="p-5 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                                <p className="text-[14px] text-red-800 font-bold leading-relaxed uppercase tracking-tighter">
                                    <AlertCircle size={20} className="inline mr-2 text-[#EAB308]" />
                                    Need to change your data?
                                </p>
                                <p className="text-[12px] text-slate-600 mt-1">
                                    Contact the President or General Secretary to update your records.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- STYLED SUB-COMPONENTS ---

const HeaderBadge = ({ icon, label, value }: HeaderBadgeProps) => (
    <div className="flex items-center gap-3 bg-white/5 px-4 py-2.5 rounded-2xl backdrop-blur-md border border-white/10">
        <span className="text-[#EAB308]">{icon}</span>
        <div className="flex flex-col">
            <span className="text-[12px] text-slate-400 font-black tracking-widest">{label}</span>
            <span className="text-[14px] font-bold font-mono text-white">{value || 'N/A'}</span>
        </div>
    </div>
);

const InfoRow = ({ label, value, icon }: InfoRowProps) => (
    <div className="flex items-start gap-4 group">
        <div className="p-3.5 bg-slate-50 rounded-2xl text-slate-400 group-hover:bg-[#EAB308]/10 group-hover:text-[#EAB308] transition-all duration-300">
            {React.cloneElement(icon, { size: 20 } as React.SVGProps<SVGSVGElement>)}
        </div>
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.15em] mb-1">{label}</p>
            <p className="text-[#0F172A] font-bold text-base leading-tight">{value || 'PENDING'}</p>
        </div>
    </div>
);

const SystemRow = ({ label, value, isGreen }: SystemRowProps) => (
    <div className="flex justify-between items-center py-3 border-b border-slate-50 last:border-0">
        <span className="text-slate-400 text-[11px] font-bold uppercase tracking-widest">{label}</span>
        <span className={`text-xs font-black ${isGreen ? 'text-green-600' : 'text-[#0F172A]'}`}>
            {value}
        </span>
    </div>
);

const ProfileSkeleton = () => (
    <div className="space-y-6 animate-pulse">
        <div className="h-72 bg-slate-200 rounded-[2.5rem]"></div>
        <div className="grid grid-cols-3 gap-6">
            <div className="col-span-2 space-y-6">
                <div className="h-64 bg-slate-200 rounded-[2rem]"></div>
                <div className="h-48 bg-slate-200 rounded-[2rem]"></div>
            </div>
            <div className="h-full bg-slate-200 rounded-[2rem]"></div>
        </div>
    </div>
);

const ErrorState = ({ message }: { message: string }) => (
    <div className="h-[60vh] flex flex-col items-center justify-center bg-white rounded-[2rem] border border-slate-200 p-8 text-center">
        <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-4">
            <AlertCircle size={32} />
        </div>
        <h2 className="text-xl font-black text-[#0F172A] mb-2 uppercase tracking-tight">Load Error</h2>
        <p className="text-slate-500 text-sm max-w-xs mx-auto mb-6">{message}</p>
        <button
            onClick={() => window.location.reload()}
            className="px-8 py-3 bg-[#0F172A] text-white rounded-xl font-bold text-sm active:scale-95 transition-transform"
        >
            Try Again
        </button>
    </div>
);

export default MemberProfile;