import React from 'react';
import {
    Users,
    Award,
    ClipboardList,
    Landmark,
    Building2,
    BookOpen,
    Trophy,
    Handshake,
    Network,
    Rocket
} from 'lucide-react';

export interface GlanceItem {
    id?: string | number;
    label: string;
    value: string | number;
    icon?: React.ReactNode;
    bgColor?: string;
}

interface GesaAtGlanceProps {
    items?: GlanceItem[];
}

// 9 Default Cards with distinct, purpose-matched icons
const DEFAULT_GLANCE_ITEMS: GlanceItem[] = [
    {
        label: 'Members',
        value: '4K+',
        icon: <Users className="w-8 h-8 sm:w-10 sm:h-10 text-[#3d2417]" />,
        bgColor: 'bg-[#e6d5c3]/80',
    },
    {
        label: 'Executives',
        value: '14',
        icon: <Award className="w-8 h-8 sm:w-10 sm:h-10 text-[#3d2417]" />,
        bgColor: 'bg-[#d9c3ab]/90',
    },
    {
        label: 'Commissions/Committees',
        value: '10',
        icon: <ClipboardList className="w-8 h-8 sm:w-10 sm:h-10 text-[#3d2417]" />,
        bgColor: 'bg-[#eedfc9]/90',
    },
    {
        label: 'Schools/Colleges',
        value: '2',
        icon: <Landmark className="w-8 h-8 sm:w-10 sm:h-10 text-[#3d2417]" />,
        bgColor: 'bg-[#d9c3ab]/90',
    },
    {
        label: 'Departments',
        value: '4',
        icon: <Building2 className="w-8 h-8 sm:w-10 sm:h-10 text-[#3d2417]" />,
        bgColor: 'bg-[#eedfc9]/90',
    },
    {
        label: 'Programmes',
        value: '8',
        icon: <BookOpen className="w-8 h-8 sm:w-10 sm:h-10 text-[#3d2417]" />,
        bgColor: 'bg-[#e6d5c3]/80',
    },
    {
        label: 'Clubs',
        value: '12',
        icon: <Trophy className="w-8 h-8 sm:w-10 sm:h-10 text-[#3d2417]" />,
        bgColor: 'bg-[#d9c3ab]/90',
    },
    {
        label: 'Societies',
        value: '11',
        icon: <Handshake className="w-8 h-8 sm:w-10 sm:h-10 text-[#3d2417]" />,
        bgColor: 'bg-[#eedfc9]/90',
    },
    {
        label: 'Associations',
        value: '8',
        icon: <Network className="w-8 h-8 sm:w-10 sm:h-10 text-[#3d2417]" />,
        bgColor: 'bg-[#e6d5c3]/80',
    },
];

export default function GesaAtGlance({ items }: GesaAtGlanceProps) {
    const displayItems = items && items.length > 0 ? items : DEFAULT_GLANCE_ITEMS;

    return (
        <div className="w-full max-w-7xl mx-auto font-sans p-6 sm:p-10 bg-[#532819]/5 rounded-3xl sm:rounded-[2.5rem] flex flex-col items-center">

            {/* Centered Title */}
            <h2 className="block font-black text-3xl sm:text-4xl text-center text-[#3d2417] mb-8 tracking-tight">
                GESA AT{' '}
                <span className="relative inline-block">
                    A GLANCE
                    {/* Wavy Golden Accent Underline */}
                    <svg
                        className="absolute -bottom-2 left-0 w-full h-3 text-[#d9a05b]"
                        viewBox="0 0 100 20"
                        preserveAspectRatio="none"
                        fill="none"
                    >
                        <path
                            d="M2 12 Q 25 3, 50 12 T 98 12"
                            stroke="currentColor"
                            strokeWidth="4"
                            strokeLinecap="round"
                        />
                    </svg>
                </span>
            </h2>

            {/* Grid Card Container */}
            <div className="relative w-full max-w-4xl mx-auto rounded-2xl overflow-hidden shadow-sm border border-[#3d2417]/10">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                    {displayItems.map((item, idx) => (
                        <React.Fragment key={item.id || idx}>
                            {/* The Card Item */}
                            <div
                                className={`${
                                    item.bgColor || 'bg-[#e6d5c3]/80'
                                } flex flex-col items-center justify-center text-center p-6 sm:p-8 transition-transform duration-200 hover:scale-[1.01]`}
                            >
                                {/* Icon */}
                                {item.icon && <div className="mb-2 sm:mb-3">{item.icon}</div>}

                                {/* Number / Value */}
                                <span className="text-4xl sm:text-5xl font-black text-[#4a1c12] tracking-tight mb-1">
                                    {item.value}
                                </span>

                                {/* Label */}
                                <span className="text-sm sm:text-base font-bold text-[#3d2417] max-w-[200px] leading-snug">
                                    {item.label}
                                </span>
                            </div>

                            {/* Responsive Dividers injected directly into the CSS Grid */}

                            {/* 1. Mobile Divider: Appears after every 1 item (Hidden on sm and above) */}
                            {idx < displayItems.length - 1 && (
                                <div className="col-span-full flex sm:hidden w-full h-[5px] bg-[#3d2417] pointer-events-none">
                                    <div className="w-1/3 h-full bg-[#d9a05b]" />
                                </div>
                            )}

                            {/* 2. Tablet Divider: Appears after every 2 items (Visible only on sm, hidden on lg) */}
                            {(idx + 1) % 2 === 0 && idx < displayItems.length - 1 && (
                                <div className="col-span-full hidden sm:flex lg:hidden w-full h-[5px] bg-[#3d2417] pointer-events-none">
                                    <div className="w-1/3 h-full bg-[#d9a05b]" />
                                </div>
                            )}

                            {/* 3. Desktop Divider: Appears after every 3 items (Visible only on lg and above) */}
                            {(idx + 1) % 3 === 0 && idx < displayItems.length - 1 && (
                                <div className="col-span-full hidden lg:flex w-full h-[5px] bg-[#3d2417] pointer-events-none">
                                    <div className="w-1/3 h-full bg-[#d9a05b]" />
                                </div>
                            )}
                        </React.Fragment>
                    ))}
                </div>
            </div>

            {/* Action Button */}
            <div className="flex justify-center mt-8">
                <a
                    href="/about"
                    className="inline-flex items-center gap-2 bg-[#532819] hover:bg-[#3d1d12] text-white text-xs sm:text-sm font-bold tracking-wider uppercase px-6 py-2.5 rounded-md shadow-md transition-all duration-150 active:scale-95"
                >
                    <Rocket className="w-4 h-4" />
                    <span>See More</span>
                </a>
            </div>
        </div>
    );
}