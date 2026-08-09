'use client';

import { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import BrandLogo from '@/components/BrandLogo';
import { useBranding } from '@/context/BrandingContext';

// Split-screen shell for the auth flow (login/register/forgot/reset), from
// the "Auth" Claude Design mock: navy brand panel with hero + stats on
// the left, light form panel with a Login/Register pill toggle on the right.
// Mobile (the mock left it undesigned): a compact brand strip — logo, badge
// and one-line tagline — above the form as a rounded sheet, so the brand
// stays present without the desktop hero's bulk.

const NAVY = '#0e1729';
const AMBER = '#c9962f';

export default function AuthShell({
    active,
    wide = false,
    children,
}: {
    /** Which pill tab is highlighted; null shows the tabs unhighlighted. */
    active: 'login' | 'register' | null;
    /** Wider content column (the register wizard's step 2 grid). */
    wide?: boolean;
    children: ReactNode;
}) {
    const router = useRouter();
    const brand = useBranding();

    const tabClass = (isActive: boolean) =>
        `border-none px-[18px] py-[7px] rounded-full text-[13px] font-semibold cursor-pointer transition-colors ${
            isActive ? 'bg-[#0e1729] text-white' : 'bg-transparent text-[var(--ink-muted)] hover:text-ink'
        }`;

    return (
        <div className="min-h-screen grid grid-rows-[auto_1fr] lg:grid-rows-1 lg:grid-cols-[1.05fr_1fr] bg-[#0e1729]">

            {/* ---- Brand panel ----
                 Content sits on the navy gradient, which is dark in both
                 themes, so this text follows the "inverse" ramp rather than
                 the page ramp that flips. */}
            <div
                className="relative overflow-hidden text-ink-inverse flex flex-col gap-6 px-6 pt-6 pb-9 lg:gap-0 lg:justify-between lg:px-[60px] lg:py-14"
                style={{ background: `linear-gradient(160deg, ${NAVY} 0%, #16233d 55%, #1b2c4d 100%)` }}
            >
                {/* amber glows */}
                <div className="pointer-events-none absolute -top-[120px] -right-[120px] w-[340px] h-[340px] rounded-full"
                     style={{ background: 'radial-gradient(circle, rgba(201,150,47,0.22), transparent 68%)' }} />
                <div className="pointer-events-none absolute -bottom-[90px] -left-[60px] w-[260px] h-[260px] rounded-full hidden lg:block"
                     style={{ background: 'radial-gradient(circle, rgba(201,150,47,0.10), transparent 70%)' }} />

                {/* logo row (+ badge on mobile) */}
                <div className="relative z-10 flex items-center justify-between">
                    <button onClick={() => router.push('/')} className="flex items-center gap-3" aria-label="Go to homepage">
                        <BrandLogo src={brand.logoUrl} alt={`${brand.name} logo`} size={38} className="flex-shrink-0 rounded-[9px] object-cover" />
                        <span className="font-display font-semibold text-[19px] tracking-[0.5px]">
                            {brand.name}<span style={{ color: AMBER }}> Portal</span>
                        </span>
                    </button>
                    <span className="lg:hidden text-[10px] font-semibold uppercase tracking-[1.5px] px-3 py-1.5 rounded-full border"
                          style={{ color: AMBER, borderColor: 'rgba(201,150,47,0.35)' }}>
                        Member Portal
                    </span>
                </div>

                {/* hero — mobile gets the one-line tagline only */}
                <p className="relative z-10 text-[15px] leading-snug text-[#aeb8ca] m-0 lg:hidden">
                    Your membership, all in one place.
                </p>
                <div className="relative z-10 max-w-[420px] hidden lg:block">
                    <div className="inline-block text-xs font-semibold uppercase tracking-[1.5px] px-3 py-1.5 rounded-full border mb-[26px]"
                         style={{ color: AMBER, borderColor: 'rgba(201,150,47,0.35)' }}>
                        Member Portal
                    </div>
                    <h1 className="font-display font-bold text-[44px] leading-[1.08] tracking-[-1px] m-0 mb-[18px]">
                        Your membership,<br />all in one place.
                    </h1>
                    <p className="text-base leading-relaxed text-[#aeb8ca] m-0">
                        Pay your dues, download receipts, and keep up with association events through your {brand.name} account.
                    </p>
                </div>

                {/* stats */}
                <div className="relative z-10 hidden lg:flex gap-[34px]">
                    {[
                        ['Instant', 'Payment receipts'],
                        ['24/7', 'Portal access'],
                        ['Secure', 'Dues tracking'],
                    ].map(([value, label]) => (
                        <div key={label}>
                            <div className="font-display font-bold text-[26px]">{value}</div>
                            <div className="text-[13px] text-[#94a0b5]">{label}</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* ---- Form panel ---- */}
            <div className="relative bg-[var(--panel)] text-ink flex flex-col px-6 pt-5 pb-8 lg:px-10 lg:py-8 rounded-t-3xl -mt-4 lg:mt-0 lg:rounded-none">
                <div className="flex justify-between items-center">
                    <button
                        onClick={() => router.push('/')}
                        className="inline-flex items-center gap-[7px] text-sm font-medium text-[var(--ink-muted)] hover:text-ink transition-colors"
                    >
                        <span className="text-[15px]">&#8592;</span> Home
                    </button>
                    <div className="flex bg-[var(--line)] rounded-full p-1">
                        <button onClick={() => router.push('/login')} className={tabClass(active === 'login')}>Login</button>
                        <button onClick={() => router.push('/register')} className={tabClass(active === 'register')}>Register</button>
                    </div>
                </div>

                <div className="flex-1 flex items-center justify-center">
                    <div className={`w-full ${wide ? 'max-w-lg' : 'max-w-[380px]'} py-8`}>
                        {children}
                    </div>
                </div>
            </div>
        </div>
    );
}

/** Shared form conventions from the design mock. */
export const authField =
    'w-full px-[15px] py-[13px] bg-white border-[1.5px] border-[var(--line)] rounded-[10px] text-[15px] text-ink placeholder-[var(--ink-faint)] outline-none transition-all duration-150 focus:border-[#c9962f] focus:shadow-[0_0_0_3px_rgba(201,150,47,0.15)]';

export const authLabel =
    'block text-xs font-semibold uppercase tracking-[0.6px] text-[var(--ink-muted)] mb-2';

export const authPrimaryButton =
    'w-full p-3.5 bg-[#0e1729] hover:bg-[#1b2c4d] text-white border-none rounded-[10px] text-[15px] font-semibold cursor-pointer transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed';

export const authLink =
    'text-[#c9962f] hover:text-[#e0ab3d] font-semibold transition-colors';
