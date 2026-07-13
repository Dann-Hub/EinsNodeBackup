import Link from 'next/link';
import { Newsreader } from 'next/font/google';

// Not nested in PublicShell: an unmatched route can't reliably be excluded
// from the generic Footer (usePathname reports the actual mistyped URL, not
// a fixed route), so adding PublicShell's own SiteFooter here would risk a
// second, conflicting footer stacking below this one.
const newsreader = Newsreader({ subsets: ['latin'], weight: ['400', '500'] });

const maroon = 'oklch(32% 0.13 20)';

export default function NotFound() {
  return (
    <div className={`${newsreader.className} flex min-h-[70vh] flex-col items-center justify-center px-6 py-24 text-center`}>
      <div className="mb-6 text-[15px] font-semibold uppercase tracking-[0.14em]" style={{ color: maroon }}>
        404
      </div>
      <h1 className="mb-4 text-[42px] font-medium leading-[1.1] tracking-[-0.015em] text-[oklch(18%_0.01_80)]">
        Page not found
      </h1>
      <p className="mb-9 max-w-[30em] text-lg leading-[1.6] text-[oklch(40%_0.01_80)]">
        The page you&apos;re looking for doesn&apos;t exist or may have moved.
      </p>
      <Link
        href="/"
        className="rounded-[9px] px-[26px] py-[14px] text-[15.5px] font-semibold text-white transition-colors"
        style={{ background: maroon }}
      >
        Back to homepage
      </Link>
    </div>
  );
}
