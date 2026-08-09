import Link from 'next/link';
import { T } from '@/lib/public-theme';

// Standard public-page section: full-width band (optionally tinted) with a
// centered 1180px content column.
export function Section({
  id,
  tinted = false,
  children,
  paddingY = 'py-20',
}: {
  id?: string;
  tinted?: boolean;
  children: React.ReactNode;
  paddingY?: string;
}) {
  return (
    <section
      id={id}
      className="border-b"
      style={{ borderColor: T.line, background: tinted ? T.tint : undefined }}
    >
      <div className={`g-pad g-section mx-auto max-w-[1180px] px-10 ${paddingY}`}>{children}</div>
    </section>
  );
}

export function SectionHeading({
  title,
  viewAll,
  subtitle,
}: {
  title: string;
  viewAll?: { href: string; label: string };
  subtitle?: string;
}) {
  return (
    <>
      <div className={`flex flex-wrap items-baseline justify-between gap-6 ${subtitle ? 'mb-3' : 'mb-9'}`}>
        <h2 className="f-serif g-h2 m-0 text-[34px] font-semibold" style={{ color: T.ink }}>
          {title}
        </h2>
        {viewAll && (
          <Link href={viewAll.href} className="text-[15px] font-semibold" style={{ color: T.maroon }}>
            {viewAll.label} →
          </Link>
        )}
      </div>
      {subtitle && (
        <p className="m-0 mb-9 text-base" style={{ color: T.muted }}>
          {subtitle}
        </p>
      )}
    </>
  );
}
