'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';

const maroon = 'oklch(32% 0.13 20)';

const navLinks = [
  { href: '/#about', label: 'About' },
  { href: '/events', label: 'Events' },
  { href: '/announcements', label: 'Announcements' },
  { href: '/opportunities', label: 'Opportunities' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/executives', label: 'Executives' },
];

export default function GesaNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const isActive = (href: string) => !href.includes('#') && pathname?.startsWith(href);

  return (
    <div className="sticky top-0 z-10 border-b border-[oklch(90%_0.01_80)] bg-white">
      <div className="g-pad flex items-center justify-between gap-4 px-16 py-[22px]">
        <Link href="/" className="flex items-center gap-3">
          <Image src="/logo.png" alt="GESA logo" width={36} height={36} className="flex-shrink-0 rounded-[7px] object-cover" />
          <span className="font-[family-name:var(--font-newsreader)] text-lg font-semibold text-[oklch(18%_0.01_80)]">GESA</span>
        </Link>
        <div className="g-nav-links flex gap-[26px] text-sm text-[oklch(40%_0.01_80)]">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={isActive(link.href) ? 'font-semibold' : undefined}
              style={isActive(link.href) ? { color: maroon } : undefined}
            >
              {link.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="flex-shrink-0 whitespace-nowrap rounded-[7px] px-[18px] py-[11px] text-[13px] font-semibold text-white"
            style={{ background: maroon }}
          >
            Members Portal
          </Link>
          <button
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="g-nav-toggle hidden flex-shrink-0 items-center justify-center rounded-[7px] border border-[oklch(85%_0.01_80)] p-2 text-[oklch(20%_0.01_80)]"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {open && (
        <div className="g-nav-mobile g-pad flex flex-col border-t border-[oklch(92%_0.01_80)] px-16 py-2 text-sm text-[oklch(30%_0.01_80)]">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="-mx-2 rounded-[6px] px-2 py-3"
              style={isActive(link.href) ? { color: maroon, fontWeight: 600 } : undefined}
            >
              {link.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
