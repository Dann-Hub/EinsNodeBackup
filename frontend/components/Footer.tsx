'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Footer() {
    const pathname = usePathname();
    const currentYear = new Date().getFullYear();

    // The dashboard, login/register (both use AuthShell), and homepage use
    // their own full-height chrome, and the public pages render SiteFooter
    // via PublicShell, so this footer is hidden there.
    const publicPrefixes = ['/events', '/announcements', '/opportunities', '/gallery', '/executives'];
    if (
        pathname?.startsWith('/dashboard') ||
        pathname === '/login' ||
        pathname === '/register' ||
        pathname === '/' ||
        publicPrefixes.some((p) => pathname?.startsWith(p))
    ) {
        return null;
    }

    return (
        <footer className="mt-auto bg-slate-900 border-t border-slate-800 text-slate-300">
            <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">

                {/* Top Grid Section */}
                <div className="grid grid-cols-1 gap-8 md:grid-cols-4 md:gap-8">

                    {/* Brand & Mission (Takes up 2 columns on medium screens) */}
                    <div className="flex flex-col space-y-4 md:col-span-2">
                        <div className="flex items-center gap-2">
                            <span className="text-xl font-bold tracking-tight text-slate-100">EinsNode</span>
                        </div>
                        <p className="text-sm leading-relaxed text-slate-400 pr-4">
                            Empowering education through modern, streamlined administration and comprehensive student management systems.
                        </p>
                    </div>

                    {/* Platform Links */}
                    <div>
                        <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Platform</h3>
                        <ul className="mt-4 space-y-3">
                            <li><Link href="/about" className="text-sm hover:text-blue-400 transition-colors">About Us</Link></li>
                            <li><Link href="/security" className="text-sm hover:text-blue-400 transition-colors">Security</Link></li>
                            <li><Link href="/support" className="text-sm hover:text-blue-400 transition-colors">Help Center</Link></li>
                        </ul>
                    </div>

                    {/* Legal Links */}
                    <div>
                        <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Legal</h3>
                        <ul className="mt-4 space-y-3">
                            <li><Link href="/privacy" className="text-sm hover:text-blue-400 transition-colors">Privacy Policy</Link></li>
                            <li><Link href="/terms" className="text-sm hover:text-blue-400 transition-colors">Terms of Service</Link></li>
                        </ul>
                    </div>

                </div>

                {/* Bottom Bar Section */}
                <div className="mt-12 border-t border-slate-800 pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
                    <p className="text-sm text-slate-500">
                        &copy; {currentYear} EinsNode Systems. All rights reserved.
                    </p>
                    <p className="text-sm text-slate-500">
                        System Status: <span className="text-emerald-400 font-medium">● Operational</span>
                    </p>
                </div>

            </div>
        </footer>
    );
}