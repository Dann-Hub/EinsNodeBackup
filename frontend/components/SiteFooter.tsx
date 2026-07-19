import Image from 'next/image';
import Link from 'next/link';
import { T } from '@/lib/public-theme';

const exploreLinks = [
  { href: '/events', label: 'Events' },
  { href: '/announcements', label: 'Announcements' },
  { href: '/blog', label: 'Blog' },
  { href: '/opportunities', label: 'Opportunities' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/executives', label: 'Executives' },
];

const portalLinks = [
  { href: '/login', label: 'Sign in' },
  { href: '/register', label: 'Become a member' },
  { href: '/pay', label: 'Pay dues' },
  { href: '/verify', label: 'Verify receipt' },
];

// The installed lucide-react has no brand icons, so socials render as text links.
const socials = [
  { href: '#', label: 'Facebook' },
  { href: '#', label: 'X' },
  { href: '#', label: 'Instagram' },
  { href: '#', label: 'LinkedIn' },
];

export default function SiteFooter() {
  return (
    <footer style={{ background: T.maroonDeep, color: T.onMaroon }}>
      <div className="g-pad g-footer-grid mx-auto grid max-w-[1180px] grid-cols-[1.4fr_1fr_1fr] gap-12 px-10 pb-10 pt-16">
        <div>
          <div className="mb-4 flex items-center gap-3">
            <span className="h-10 w-10 flex-none overflow-hidden rounded-full bg-white">
              <Image
                src="/logo.png"
                alt="GESA crest"
                width={40}
                height={40}
                className="h-full w-full object-cover"
              />
            </span>
            <span className="text-[22px] font-extrabold text-white">GESA-UENR</span>
          </div>
          <p className="m-0 mb-5 max-w-[26em] text-[15px] leading-[1.6]">
            Ghana Engineering Students&#39; Association, University of Energy and Natural Resources
            — Sunyani.
          </p>
          <div className="text-[15px] leading-[1.7]">
            <a href="mailto:info@gesauenr.com" className="hover:text-white" style={{ color: 'inherit' }}>
              info@gesauenr.com
            </a>
            <br />
            <a href="tel:+233200000000" className="hover:text-white" style={{ color: 'inherit' }}>
              +233 20 000 0000
            </a>
          </div>
          <div className="mt-5 flex gap-5 text-sm font-semibold">
            {socials.map(({ href, label }) => (
              <a key={label} href={href} className="text-white hover:text-white/80">
                {label}
              </a>
            ))}
          </div>
        </div>
        <div>
          <div
            className="mb-[18px] text-xs font-bold uppercase tracking-[0.12em]"
            style={{ color: T.gold }}
          >
            Explore
          </div>
          <div className="flex flex-col gap-3 text-[15px]">
            {exploreLinks.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-white" style={{ color: 'inherit' }}>
                {link.label}
              </Link>
            ))}
          </div>
        </div>
        <div>
          <div
            className="mb-[18px] text-xs font-bold uppercase tracking-[0.12em]"
            style={{ color: T.gold }}
          >
            Members
          </div>
          <div className="flex flex-col gap-3 text-[15px]">
            {portalLinks.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-white" style={{ color: 'inherit' }}>
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.14)' }}>
        <div
          className="g-pad g-footer mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-5 px-10 py-[22px] text-[13.5px]"
          style={{ color: T.onMaroonFaint }}
        >
          <span>
            © 2026 Ghana Engineering Students&#39; Association · Developed by{' '}
            <a
              href="https://www.zeneins.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="whitespace-nowrap hover:text-white"
              style={{ color: 'rgba(255,255,255,0.72)' }}
            >
              <Image
                src="/zeneins.svg"
                alt=""
                width={14}
                height={14}
                className="mr-1 inline-block align-[-2px] rounded-[3px]"
              />
              Zeneins
            </a>
          </span>
          <div className="flex gap-[26px]">
            <Link href="#" className="hover:text-white" style={{ color: 'rgba(255,255,255,0.72)' }}>
              Contact
            </Link>
            <Link href="#" className="hover:text-white" style={{ color: 'rgba(255,255,255,0.72)' }}>
              Privacy
            </Link>
            <Link href="#" className="hover:text-white" style={{ color: 'rgba(255,255,255,0.72)' }}>
              Constitution
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
