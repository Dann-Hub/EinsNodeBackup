'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Newsreader } from 'next/font/google';
import { logger } from '@/utils/logger';

// Not nested in PublicShell for the same reason as not-found.tsx: an error
// boundary can trigger on any route, so pulling in PublicShell's SiteFooter
// risks stacking on top of whatever footer that route already renders.
const newsreader = Newsreader({ subsets: ['latin'], weight: ['400', '500'] });

const maroon = 'oklch(32% 0.13 20)';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logger.error('Unhandled page error', error);
  }, [error]);

  return (
    <div className={`${newsreader.className} flex min-h-[70vh] flex-col items-center justify-center px-6 py-24 text-center`}>
      <div
        className="mb-6 text-[15px] font-semibold uppercase tracking-[0.14em]"
        style={{ color: maroon }}
      >
        Something went wrong
      </div>
      <h1 className="mb-4 text-[32px] font-medium leading-[1.15] tracking-[-0.01em] text-[oklch(18%_0.01_80)]">
        We hit an unexpected error
      </h1>
      <p className="mb-9 max-w-[30em] text-base leading-[1.6] text-[oklch(40%_0.01_80)]">
        Please try again. If the problem keeps happening, contact an administrator.
      </p>
      <div className="flex gap-3">
        <button
          onClick={reset}
          className="rounded-[9px] px-[26px] py-[14px] text-[15.5px] font-semibold text-white transition-colors"
          style={{ background: maroon }}
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-[9px] border border-[oklch(78%_0.01_80)] bg-[var(--brand-card)] px-[26px] py-[14px] text-[15.5px] font-semibold text-[oklch(28%_0.01_80)]"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
