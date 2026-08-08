import React from 'react';
import { getBranding } from '@/lib/branding';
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
} from 'lucide-react';
import { T } from '@/lib/public-theme';
import { SectionHeading } from '@/components/SectionShell';

export interface GlanceItem {
    id?: string | number;
    label: string;
    value: string | number;
    icon?: React.ReactNode;
}

interface AtAGlanceProps {
    items?: GlanceItem[];
}

const iconProps = { className: 'w-6 h-6', strokeWidth: 1.6 };

const DEFAULT_GLANCE_ITEMS: GlanceItem[] = [
    { label: 'Members', value: '4K+', icon: <Users {...iconProps} /> },
    { label: 'Executives', value: '14', icon: <Award {...iconProps} /> },
    { label: 'Commissions & Committees', value: '10', icon: <ClipboardList {...iconProps} /> },
    { label: 'Schools & Colleges', value: '2', icon: <Landmark {...iconProps} /> },
    { label: 'Departments', value: '4', icon: <Building2 {...iconProps} /> },
    { label: 'Programmes', value: '8', icon: <BookOpen {...iconProps} /> },
    { label: 'Clubs', value: '12', icon: <Trophy {...iconProps} /> },
    { label: 'Societies', value: '11', icon: <Handshake {...iconProps} /> },
    { label: 'Associations', value: '8', icon: <Network {...iconProps} /> },
];

export default async function AtAGlance({ items }: AtAGlanceProps) {
    const brand = await getBranding();
    const displayItems = items && items.length > 0 ? items : DEFAULT_GLANCE_ITEMS;

    return (
        <>
            {/* The parent <Section> supplies the band, padding and g-section. */}
            <SectionHeading
                title={`${brand.name} at a glance`}
                subtitle="The association in numbers."
            />

            <div
                className="g-grid3 grid overflow-hidden rounded-[16px] border"
                style={{
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    borderColor: T.line,
                    background: T.line,
                    gap: 1,
                }}
            >
                {displayItems.map((item, idx) => (
                    <div
                        key={item.id ?? idx}
                        className="flex flex-col items-start gap-2 p-[26px] transition-shadow hover:shadow-[0_16px_34px_-22px_rgba(40,20,10,0.45)]"
                        style={{ background: idx % 2 === 0 ? T.card : T.tint }}
                    >
                        {item.icon && <div style={{ color: T.maroon }}>{item.icon}</div>}

                        <span
                            className="f-serif text-[38px] font-medium leading-none"
                            style={{ color: T.ink }}
                        >
                            {item.value}
                        </span>

                        <span className="text-[14.5px] leading-snug" style={{ color: T.muted }}>
                            {item.label}
                        </span>
                    </div>
                ))}
            </div>
        </>
    );
}
