'use client';

import React from 'react';
import Image from 'next/image';
import { Camera, Mail, Lock, User } from 'lucide-react';
import type { Member } from '@/types';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL;

interface UserSettingsProps {
    member?: Member | null;
}

const UserSettings = ({ member }: UserSettingsProps) => {
    return (
        <div className="max-w-3xl bg-card rounded-md border border-line animate-in slide-in-from-bottom-4 duration-500">
            <div className="p-7 border-b border-line-soft">
                <h3 className="font-display font-bold text-2xl text-ink">Account Settings</h3>
                <p className="text-ink-muted text-sm mt-1">Manage your profile and security credentials.</p>
            </div>
            <div className="p-7 space-y-6">
                <div className="flex items-center gap-6 p-6 bg-panel-alt rounded-md">
                    <div className="relative">
                        <div className="relative w-16 h-16 rounded-full bg-line-soft overflow-hidden flex items-center justify-center">
                            {member?.photoUrl ? (
                                <Image
                                    src={
                                        member.photoUrl.startsWith('http')
                                            ? member.photoUrl
                                            : `${API_BASE}${member.photoUrl}`
                                    }
                                    alt="profile"
                                    fill
                                    sizes="6rem"
                                    className="object-cover"
                                />
                            ) : (
                                <User size={28} className="text-ink-faint" />
                            )}
                        </div>
                        <button className="absolute -bottom-1 -right-1 p-1.5 bg-navy-950 text-amber-accent rounded-full hover:bg-navy-900 transition-all">
                            <Camera size={13} />
                        </button>
                    </div>
                    <div>
                        <h4 className="font-display font-bold text-[15px] text-ink">Profile Photo</h4>
                        <p className="text-[13px] text-ink-muted mt-0.5">Upload a clear JPG or PNG image.</p>
                        <button className="mt-1.5 text-[13px] font-bold text-badge-amber-text hover:underline">Update Photo</button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <InputGroup label="Institutional Email" icon={<Mail size={18}/>} placeholder={member?.email ?? undefined} />
                    <InputGroup label="Current Password" icon={<Lock size={18}/>} type="password" />
                    <InputGroup label="New Password" icon={<Lock size={18}/>} type="password" />
                    <InputGroup label="Confirm Password" icon={<Lock size={18}/>} type="password" />
                </div>

                <div className="flex justify-end pt-2">
                    <button className="bg-navy-950 text-ink-inverse px-7 py-3 rounded-md font-bold text-sm hover:bg-navy-900 transition-all">
                        Update Settings
                    </button>
                </div>
            </div>
        </div>
    );
};

interface InputGroupProps {
    label: string;
    icon: React.ReactNode;
    type?: string;
    placeholder?: string;
}

const InputGroup = ({ label, icon, type = "text", placeholder }: InputGroupProps) => (
    <div className="space-y-1.5">
        <label className="text-[11px] font-bold text-ink-faint uppercase tracking-wider">{label}</label>
        <div className="relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint">{icon}</div>
            <input type={type} placeholder={placeholder} className="w-full pl-10 pr-4 py-3 bg-panel border border-line rounded-md text-sm placeholder-ink-faint focus:border-navy-900 focus:outline-none transition-all" />
        </div>
    </div>
);

export default UserSettings;