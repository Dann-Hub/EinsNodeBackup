'use client';

import { useEffect } from 'react';
import { logger } from '@/utils/logger';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logger.error('Unhandled dashboard error', error);
  }, [error]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-[12px] border border-line bg-card px-8 py-16 text-center">
      <div className="mb-4 font-display text-[13px] font-semibold uppercase tracking-wider text-danger">
        Something went wrong
      </div>
      <h1 className="mb-3 font-display text-2xl font-bold text-ink">We hit an unexpected error</h1>
      <p className="mb-8 max-w-md text-sm text-ink-muted">
        Please try again. If the problem keeps happening, contact an administrator.
      </p>
      <button
        onClick={reset}
        className="rounded-md bg-navy-950 px-5 py-2.5 text-[13px] font-semibold text-ink-inverse transition-colors hover:bg-navy-900"
      >
        Try again
      </button>
    </div>
  );
}
