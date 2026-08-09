'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { isAdmin } from '@/utils/permissions';
import { User, Settings, LogOut, ChevronDown, Calendar } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';

interface AcademicYear {
    id: string;
    name?: string;
    isActive: boolean;
}

export default function AdminTopbar() {
    const { user, logout } = useAuth();
    const router = useRouter();
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);

    // State for the active academic year
    const [activeYear, setActiveYear] = useState<AcademicYear | null>(null);
    const [loading, setLoading] = useState(true);

    // Fetch active academic year directly inside the component
    useEffect(() => {
        async function fetchActiveYear() {
            try {
                // If you use an Axios api instance, change this to: await api.get('/academic-years/active')
                const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/academic-years/active`);

                if (response.ok) {
                    const data = await response.json();
                    setActiveYear(data);
                }
            } catch (error) {
                console.error('Failed to fetch active academic year:', error);
            } finally {
                setLoading(false);
            }
        }

        fetchActiveYear();
    }, []);

    const name = user?.name || user?.email || 'User';
    const email = user?.email;

    const isMemberRole = user?.role?.toUpperCase() === 'MEMBER';
    const settingsPath = isAdmin(user)
        ? '/dashboard/settings/association-info'
        : isMemberRole
            ? '/dashboard/settings'
            : null;

    const handleLogout = () => {
        setIsDropdownOpen(false);
        logout();
    };

    const handleNavigation = (path: string) => {
        setIsDropdownOpen(false);
        router.push(path);
    };

    return (
        <header className="h-[72px] shrink-0 flex items-center justify-between px-6 md:px-10 bg-panel border-b border-line-soft">

            {/* Left Side: Active Academic Year */}
            <div className="flex items-center">
                {loading ? (
                    <div className="h-8 w-36 bg-line-soft/50 rounded-lg animate-pulse" />
                ) : activeYear ? (
                    <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-panel-alt border border-line-soft rounded-lg">
                        <Calendar size={14} className="text-ink-muted" />
                        <span className="text-sm font-medium text-ink-muted">
                            Academic Year: <strong className="text-ink">{activeYear.name}</strong>
                        </span>
                        <div className="w-2 h-2 ml-1 rounded-full bg-green-500 animate-pulse" title="Active"></div>
                    </div>
                ) : null}
            </div>

            {/* Right Side: User Profile Dropdown */}
            <div className="flex items-center gap-1">
                <ThemeToggle />
            <div className="relative">
                <button
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    className="flex items-center gap-2.5 py-1.5 pl-1.5 pr-2 rounded-full hover:bg-panel-alt transition-colors active:scale-95"
                >
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-line-soft text-ink-muted">
                        <User size={14} />
                    </div>
                    <span className="hidden md:block text-[13.5px] text-ink-muted">
                        {email || name}
                    </span>
                    <ChevronDown
                        size={14}
                        className={`text-ink-faint transition-transform duration-300 ${
                            isDropdownOpen ? 'rotate-180' : ''
                        }`}
                    />
                </button>

                {isDropdownOpen && (
                    <div
                        className="fixed inset-0 z-40"
                        onClick={() => setIsDropdownOpen(false)}
                    />
                )}

                {isDropdownOpen && (
                    <div className="absolute right-0 top-[calc(100%+0.5rem)] w-64 bg-panel border border-line rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                        <div className="p-4 border-b border-line-soft bg-panel-alt/60">
                            <p className="text-sm font-bold text-ink truncate">{name}</p>
                            {email && email !== name && (
                                <p className="text-xs text-ink-muted truncate mt-1">{email}</p>
                            )}
                        </div>

                        {(isMemberRole || settingsPath) && (
                            <div className="p-2 space-y-1">
                                {isMemberRole && (
                                    <button
                                        onClick={() => handleNavigation('/dashboard/profile')}
                                        className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-ink-muted hover:text-ink hover:bg-panel-alt rounded-lg transition-colors"
                                    >
                                        <User size={16} className="text-ink-faint" />
                                        My Profile
                                    </button>
                                )}
                                {settingsPath && (
                                    <button
                                        onClick={() => handleNavigation(settingsPath)}
                                        className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-ink-muted hover:text-ink hover:bg-panel-alt rounded-lg transition-colors"
                                    >
                                        <Settings size={16} className="text-ink-faint" />
                                        Settings
                                    </button>
                                )}
                            </div>
                        )}

                        <div className="p-2 border-t border-line-soft">
                            <button
                                onClick={handleLogout}
                                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 rounded-lg transition-colors group"
                            >
                                <LogOut size={16} className="text-red-500 group-hover:-translate-x-1 transition-transform" />
                                Sign Out
                            </button>
                        </div>
                    </div>
                )}
            </div>
            </div>
        </header>
    );
}