import Link from 'next/link';

export default function DashboardNotFound() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-[12px] border border-line bg-card px-8 py-16 text-center">
      <div className="mb-4 font-display text-[13px] font-semibold uppercase tracking-wider text-amber-accent">
        404
      </div>
      <h1 className="mb-3 font-display text-2xl font-bold text-ink">Page not found</h1>
      <p className="mb-8 max-w-md text-sm text-ink-muted">
        This page doesn't exist or may have been moved.
      </p>
      <Link
        href="/dashboard"
        className="rounded-md bg-navy-950 px-5 py-2.5 text-[13px] font-semibold text-ink-inverse transition-colors hover:bg-navy-900"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
