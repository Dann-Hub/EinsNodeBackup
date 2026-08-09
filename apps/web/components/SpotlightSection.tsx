import Link from 'next/link';
import LeaderPhoto from '@/components/LeaderPhoto';
import { T } from '@/lib/public-theme';
import type { Spotlight } from '@/lib/mock-content';

// Photo + prose spotlight (personality of the week, patron). `tinted` adds the
// warm section background; `reverse` puts the photo on the right.
export default function SpotlightSection({
                                           spotlight,
                                           reverse = false,
                                           tinted = false,
                                           id,
                                         }: {
  spotlight: Spotlight;
  reverse?: boolean;
  tinted?: boolean;
  id?: string;
}) {
  const Badge = (
      <span
          className="mb-[22px] inline-block rounded-full px-[13px] py-[6px] text-[11.5px] font-bold uppercase tracking-[0.12em]"
          style={{ background: T.goldBadgeBg, color: T.goldText }}
      >
      {spotlight.badge}
    </span>
  );

  return (
      <section
          id={id}
          className="border-b"
          style={{ borderColor: T.line, background: tinted ? T.tint : undefined }}
      >
        <div
            className={`g-pad g-section g-split mx-auto flex max-w-[1180px] flex-col gap-6 px-10 py-[84px] md:grid ${
                reverse
                    ? 'md:grid-cols-[1fr_320px] md:items-center md:gap-16'
                    : 'md:grid-cols-[300px_1fr] md:items-start md:gap-14'
            }`}
        >
          {/* 1. MOBILE ONLY: Badge at the top */}
          <div className="md:hidden flex justify-center">
            {Badge}
          </div>

          {/* 2. PHOTO: Second on mobile */}
          <div className={`g-split-photo w-full ${reverse ? 'md:order-last' : ''}`}>
            <LeaderPhoto
                photoUrl={spotlight.photoUrl}
                name={spotlight.name}
                frameClass="aspect-[15/19] rounded-[14px] shadow-[0_20px_40px_-24px_rgba(40,20,10,0.35)]"
                sizes="(max-width: 860px) calc(100vw - 44px), 320px"
                quality={65}
            />
          </div>

          {/* 3. REST OF CONTENT: Name, Title, Paragraphs, Link */}
          <div>
            {/* DESKTOP ONLY: Badge renders inside the main text column */}
            <div className="hidden md:block">{Badge}</div>

            <h2 className="f-serif mb-2 text-[38px] font-semibold leading-[1.1]" style={{ color: T.ink }}>
              {spotlight.name}
              {spotlight.nameSuffix && <span style={{ color: T.goldText }}> {spotlight.nameSuffix}</span>}
            </h2>

            <div className="mb-[22px] text-[15.5px] font-bold" style={{ color: T.maroon }}>
              {spotlight.title}
            </div>

            {spotlight.paragraphs.map((p) => (
                <p key={p} className="mb-4 max-w-[44em] text-[16.5px] leading-[1.7] text-justify" style={{ color: T.body }}>
                  {p}
                </p>
            ))}

            {(spotlight.messageParagraphs?.length ?? 0) > 0 && (
                <Link
                    href="/patrons-message"
                    className="mt-2 inline-block text-[15px] font-bold"
                    style={{ color: T.maroon }}
                >
                  Read the patron&#39;s message →
                </Link>
            )}
          </div>
        </div>
      </section>
  );
}