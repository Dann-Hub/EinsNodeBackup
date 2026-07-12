import Link from 'next/link';

const gold = 'oklch(72% 0.13 85)';

const exploreLinks = [
  { href: '/events', label: 'Events' },
  { href: '/announcements', label: 'Announcements' },
  { href: '/opportunities', label: 'Opportunities' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/executives', label: 'Executives' },
];

const portalLinks = [
  { href: '/login', label: 'Sign in' },
  { href: '/register', label: 'Become a member' },
  { href: '/pay', label: 'Pay dues' },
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
    <footer style={{ background: 'oklch(32% 0.13 20)' }}>
      <div className="g-pad g-footer-grid grid grid-cols-[2fr_1fr_1fr] gap-12 px-16 py-16">
        <div>
          <div className="mb-3 font-[family-name:var(--font-newsreader)] text-xl font-semibold text-white">
            GESA-UENR
          </div>
          <p className="mb-6 max-w-[360px] text-[13.5px] leading-[1.7] text-[oklch(85%_0.03_20)]">
            Ghana Engineering Students&#39; Association, University of Energy and Natural Resources — Sunyani.
          </p>
          <div className="space-y-[6px] text-[13.5px] text-[oklch(85%_0.03_20)]">
            <div>
              <a href="mailto:info@gesauenr.com" className="hover:text-white">info@gesauenr.com</a>
            </div>
            <div>
              <a href="tel:+233200000000" className="hover:text-white">+233 20 000 0000</a>
            </div>
          </div>
          <div className="mt-6 flex gap-[18px] text-[13px] font-semibold text-[oklch(78%_0.05_20)]">
            {socials.map(({ href, label }) => (
              <a key={label} href={href} className="hover:text-white">
                {label}
              </a>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-4 text-[12.5px] font-semibold uppercase tracking-[0.14em]" style={{ color: gold }}>
            Explore
          </div>
          <div className="flex flex-col gap-[10px] text-[13.5px] text-[oklch(85%_0.03_20)]">
            {exploreLinks.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-white">
                {link.label}
              </Link>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-4 text-[12.5px] font-semibold uppercase tracking-[0.14em]" style={{ color: gold }}>
            Members
          </div>
          <div className="flex flex-col gap-[10px] text-[13.5px] text-[oklch(85%_0.03_20)]">
            {portalLinks.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-white">
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
      <div className="g-pad g-footer flex flex-wrap items-center justify-between gap-4 border-t border-[oklch(42%_0.1_20)] px-16 py-7">
        <span className="text-[13px] text-[oklch(78%_0.05_20)]">© 2026 Ghana Engineering Students&#39; Association</span>
        <div className="flex gap-[22px] text-[13px] text-[oklch(78%_0.05_20)]">
          <Link href="#" className="hover:text-white">Contact</Link>
          <Link href="#" className="hover:text-white">Privacy</Link>
          <Link href="#" className="hover:text-white">Constitution</Link>
        </div>
      </div>
    </footer>
  );
}
