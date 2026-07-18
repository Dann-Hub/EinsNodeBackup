'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { T } from '@/lib/public-theme';

const navLinks = [
  { href: '/', label: 'Home' },
  { href: '/events', label: 'Events' },
  { href: '/blog', label: 'Blog' },
  { href: '/opportunities', label: 'Opportunities' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/executives', label: 'Executives' },
];

export default function GesaNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Session-aware portal button: a logged-in visitor goes straight to their
  // dashboard instead of being asked to sign in again.
  const { isAuthenticated } = useAuth();
  const portalHref = isAuthenticated ? '/dashboard' : '/login';

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : !href.includes('#') && pathname?.startsWith(href);

  return (
    <header
      className="sticky top-0 z-50 border-b"
      style={{
        borderColor: T.line,
        background: 'rgba(254,253,251,0.9)',
        backdropFilter: 'saturate(1.4) blur(10px)',
      }}
    >
      <div className="g-pad mx-auto flex max-w-[1180px] items-center justify-between gap-6 px-10 py-4">
        <Link href="/" className="flex items-center gap-[11px]">
          <span
            className="h-10 w-10 flex-none overflow-hidden rounded-full border"
            style={{ borderColor: T.line }}
          >
            <Image
              src="/logo.png"
              alt="GESA crest"
              width={40}
              height={40}
              className="h-full w-full object-cover"
            />
          </span>
          <span className="text-[21px] font-extrabold tracking-[0.01em]" style={{ color: T.inkStrong }}>
            GESA
          </span>
        </Link>
        <nav className="g-nav-links flex items-center gap-[26px] text-[15px] font-medium">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={isActive(link.href) ? 'font-semibold' : undefined}
              style={{ color: isActive(link.href) ? T.maroon : '#4A433B' }}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Link
            href={portalHref}
            className="g-nav-portal flex-none whitespace-nowrap rounded-[8px] px-5 py-[11px] text-[14.5px] font-semibold text-white"
            style={{ background: T.maroon }}
          >
            Members Portal
          </Link>
          <button
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="g-nav-toggle hidden flex-none items-center justify-center rounded-[8px] border p-2"
            style={{ borderColor: T.lineStrong, color: T.ink }}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {open && (
        <div
          className="g-pad flex flex-col border-t px-10 py-2 text-[15px]"
          style={{ borderColor: T.line, color: '#4A433B' }}
        >
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="-mx-2 rounded-[6px] px-2 py-3"
              style={isActive(link.href) ? { color: T.maroon, fontWeight: 600 } : undefined}
            >
              {link.label}
            </Link>
          ))}
          <Link
            href={portalHref}
            onClick={() => setOpen(false)}
            className="mb-3 mt-1 rounded-[8px] px-4 py-3 text-center font-semibold text-white"
            style={{ background: T.maroon }}
          >
            Members Portal
          </Link>
        </div>
      )}
    </header>
  );
}
