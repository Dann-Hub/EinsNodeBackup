"use client";

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import {
    User, ShieldCheck, Download, AlertCircle, Camera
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
    label: string;
    value?: string | number;
}

interface InfoRowProps {
    label: string;
    value?: string;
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
            <div className="bg-navy-950 rounded-md p-8 md:p-10 text-ink-inverse relative overflow-hidden">
                <div className="relative z-10 flex flex-col md:flex-row items-center gap-8">

                    {/* Interactive Profile Picture Area */}
                    <div className="relative">
                        <div className="relative w-32 h-32 md:w-[120px] md:h-[120px] rounded-xl border-2 border-amber-accent overflow-hidden bg-navy-900 flex items-center justify-center group cursor-pointer">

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
                                <User size={48} className="text-ink-inverse-faint" />
                            )}

                            {/* Hover Overlay for Upload */}
                            <div
                                onClick={() => !isUploading && fileInputRef.current?.click()}
                                className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col items-center justify-center text-white z-20"
                            >
                                {isUploading ? (
                                    <div className="w-8 h-8 border-4 border-amber-accent border-t-transparent rounded-full animate-spin" />
                                ) : (
                                    <>
                                        <Camera size={28} className="mb-1.5 text-amber-accent" />
                                        <span className="text-[10px] font-bold uppercase tracking-widest text-center px-2">Update Photo</span>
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
                        <div className="absolute -bottom-2.5 -right-2.5 bg-amber-accent text-navy-950 p-2 rounded-lg shadow-xl border-4 border-navy-950">
                            <ShieldCheck size={18} fill="currentColor" fillOpacity={0.2} />
                        </div>
                    </div>

                    <div className="text-center md:text-left flex-1">
                        <div className="inline-block px-3 py-1.5 bg-navy-800 rounded mb-3">
                            <p className="text-[11px] font-bold tracking-[0.06em] text-amber-accent uppercase">
                                Official Member Record
                            </p>
                        </div>

                        <h1 className="font-display text-3xl md:text-[38px] font-bold tracking-tight leading-none mb-1 text-ink-inverse">
                            {fullName}
                        </h1>

                        <p className="text-amber-accent text-[15px] mb-5 max-w-xl">
                            {member.programme || 'Programme details pending'}
                        </p>

                        <div className="flex flex-wrap justify-center md:justify-start gap-3">
                            <HeaderBadge label="Index Number" value={member.indexNumber || member.referenceNumber} />
                            <HeaderBadge label="Level" value={member.level} />
                            <HeaderBadge label="Category" value={member.memberCategory} />
                        </div>
                    </div>
                </div>
            </div>

            {/* 2. INFORMATION DATA GRID */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-card rounded-md p-7 border border-line">
                        <h3 className="font-display text-ink font-bold text-base mb-5">Academic Credentials</h3>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <InfoRow label="College / Department" value={member.department} />
                            <InfoRow label="Current Programme" value={member.programme} />
                            <InfoRow label="Reference ID" value={member.referenceNumber} />
                            <InfoRow label="Academic Standing" value={member.membershipStatus || 'ACTIVE'} />
                        </div>
                    </div>

                    <div className="bg-card rounded-md p-7 border border-line">
                        <h3 className="font-display text-ink font-bold text-base mb-5">Contact Information</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <InfoRow label="University Email" value={member.email} />
                            <InfoRow label="Personal Phone" value={member.phone || "Not linked"} />
                        </div>
                    </div>
                </div>

                <div className="space-y-3.5">
                    <div className="bg-card rounded-md p-7 border border-line">
                        <h3 className="font-display text-ink font-bold text-base mb-3">Account Summary</h3>

                        <div>
                            <SystemRow
                                label="Registration Date"
                                value={new Date(member.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                            />
                            <SystemRow label="Access Role" value={member.user?.role || 'MEMBER'} />
                            <SystemRow label="Account Status" value="VERIFIED" isGreen />
                        </div>
                    </div>

                    <button className="w-full bg-navy-950 text-ink-inverse py-4 rounded-md font-bold text-sm flex items-center justify-center gap-2.5 hover:bg-navy-900 transition-all group">
                        <Download size={16} className="text-amber-accent" />
                        Get Virtual ID Card
                    </button>

                    <div className="bg-red-50 rounded-md border border-red-100 p-5">
                        <p className="text-[13px] text-red-800 font-bold">
                            <AlertCircle size={16} className="inline mr-1.5 -mt-0.5 text-red-700" />
                            Need to change your data?
                        </p>
                        <p className="text-[12.5px] text-red-900/70 mt-1 leading-relaxed">
                            Contact the President or General Secretary to update your records.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- STYLED SUB-COMPONENTS ---

const HeaderBadge = ({ label, value }: HeaderBadgeProps) => (
    <div className="bg-navy-900 rounded px-4 py-2.5 text-left">
        <div className="text-[10.5px] text-ink-inverse-muted font-bold uppercase tracking-wide">{label}</div>
        <div className="font-display text-sm font-bold text-ink-inverse mt-0.5">{value || 'N/A'}</div>
    </div>
);

const InfoRow = ({ label, value }: InfoRowProps) => (
    <div>
        <p className="text-[11px] font-bold text-ink-faint uppercase tracking-wider">{label}</p>
        <p className="text-ink font-semibold text-[14.5px] mt-1 leading-tight">{value || 'Pending'}</p>
    </div>
);

const SystemRow = ({ label, value, isGreen }: SystemRowProps) => (
    <div className="flex justify-between items-center py-2.5 border-b border-line-soft last:border-0 text-[13px]">
        <span className="text-ink-muted">{label}</span>
        <span className={`font-bold ${isGreen ? 'text-badge-green-text' : 'text-ink'}`}>
            {value}
        </span>
    </div>
);

const ProfileSkeleton = () => (
    <div className="space-y-5 animate-pulse">
        <div className="h-56 bg-panel-alt rounded-md"></div>
        <div className="grid grid-cols-3 gap-5">
            <div className="col-span-2 space-y-5">
                <div className="h-56 bg-panel-alt rounded-md"></div>
                <div className="h-40 bg-panel-alt rounded-md"></div>
            </div>
            <div className="h-full bg-panel-alt rounded-md"></div>
        </div>
    </div>
);

const ErrorState = ({ message }: { message: string }) => (
    <div className="h-[60vh] flex flex-col items-center justify-center bg-card rounded-md border border-line p-8 text-center">
        <div className="w-14 h-14 bg-red-50 text-danger rounded-full flex items-center justify-center mb-4">
            <AlertCircle size={28} />
        </div>
        <h2 className="font-display text-xl font-bold text-ink mb-2">Load Error</h2>
        <p className="text-ink-muted text-sm max-w-xs mx-auto mb-6">{message}</p>
        <button
            onClick={() => window.location.reload()}
            className="px-8 py-3 bg-navy-950 text-ink-inverse rounded-md font-bold text-sm hover:bg-navy-900 transition-colors"
        >
            Try Again
        </button>
    </div>
);

export default MemberProfile;