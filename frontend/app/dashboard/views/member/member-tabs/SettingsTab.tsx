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
        <div className="max-w-3xl bg-white rounded-xl shadow-sm border border-slate-200 animate-in slide-in-from-bottom-4 duration-500">
            <div className="p-6 border-b border-slate-100">
                <h3 className="font-bold text-xl text-[#0f172a]">Account Settings</h3>
                <p className="text-slate-500 text-sm">Manage your profile and security credentials.</p>
            </div>
            <div className="p-8 space-y-8">
                <div className="flex items-center gap-8 p-6 bg-slate-50 rounded-xl">
                    <div className="relative">
                        <div className="relative w-24 h-24 rounded-full bg-slate-200 border-4 border-white shadow-md overflow-hidden flex items-center justify-center">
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
                                <User size={40} className="text-slate-400" />
                            )}
                        </div>
                        <button className="absolute bottom-0 right-0 p-2 bg-[#0f172a] text-white rounded-full hover:bg-slate-800 transition-all">
                            <Camera size={16} />
                        </button>
                    </div>
                    <div>
                        <h4 className="font-bold text-slate-800">Profile Photo</h4>
                        <p className="text-xs text-slate-500 mt-1">Upload a clear JPG or PNG image.</p>
                        <button className="mt-3 text-sm font-bold text-[#eab308] hover:text-[#d4a007]">Update Photo</button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <InputGroup label="Institutional Email" icon={<Mail size={18}/>} placeholder={member?.email ?? undefined} />
                    <InputGroup label="Current Password" icon={<Lock size={18}/>} type="password" />
                    <InputGroup label="New Password" icon={<Lock size={18}/>} type="password" />
                    <InputGroup label="Confirm Password" icon={<Lock size={18}/>} type="password" />
                </div>

                <div className="flex justify-end pt-4">
                    <button className="bg-[#0f172a] text-white px-8 py-3 rounded-lg font-bold hover:bg-slate-800 transition-all shadow-lg shadow-slate-200">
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
        <label className="text-[10px] font-bold text-slate-500 uppercase ml-1 tracking-wider">{label}</label>
        <div className="relative">
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">{icon}</div>
            <input type={type} placeholder={placeholder} className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-[#eab308] focus:outline-none transition-all" />
        </div>
    </div>
);

export default UserSettings;