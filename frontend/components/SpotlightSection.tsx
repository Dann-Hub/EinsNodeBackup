import LeaderPhoto from '@/components/LeaderPhoto';
import type { Spotlight } from '@/lib/public-content';

// Two-column feature block used for the patron and personality-of-the-week
// sections: portrait on one side, badge + name + bio on the other.
export default function SpotlightSection({
  spotlight,
  reverse = false,
  tinted = false,
}: {
  spotlight: Spotlight;
  reverse?: boolean;
  tinted?: boolean;
}) {
  return (
    <div
      className={`g-pad border-t border-[oklch(92%_0.01_80)] px-16 py-20 ${tinted ? 'bg-[oklch(98%_0.005_80)]' : ''}`}
    >
      <div
        className={`g-split grid ${
          reverse
            ? 'grid-cols-[1fr_320px] items-center gap-16'
            : 'grid-cols-[300px_1fr] items-start gap-14'
        }`}
      >
        <div className={`g-split-photo w-full ${reverse ? 'order-last' : ''}`}>
          <LeaderPhoto
            photoUrl={spotlight.photoUrl}
            name={spotlight.name}
            frameClass="aspect-[15/19] rounded-[14px] shadow-[0_20px_40px_-24px_rgba(40,20,10,0.35)]"
            // Stacked mobile layout renders the photo at viewport minus the
            // section's 64px side paddings — "80vw" overshot it and pulled a
            // full-size step larger variant than needed (PSI: 27 KiB waste).
            sizes="(max-width: 860px) calc(100vw - 128px), 320px"
            quality={65}
          />
        </div>
        <div>
          <span
            className="mb-[22px] inline-block rounded-full px-[13px] py-[6px] text-[11.5px] font-bold uppercase tracking-[0.12em]"
            style={{ background: 'oklch(95% 0.04 85)', color: 'oklch(45% 0.09 85)' }}
          >
            {spotlight.badge}
          </span>
          <h2 className="mb-2 font-[family-name:var(--font-newsreader)] text-[36px] font-medium leading-[1.12] text-[oklch(18%_0.01_80)]">
            {spotlight.name}
          </h2>
          <div className="mb-[22px] text-[15.5px] font-bold" style={{ color: 'oklch(32% 0.13 20)' }}>
            {spotlight.title}
          </div>
          {spotlight.paragraphs.map((p) => (
            <p key={p} className="mb-4 max-w-[44em] text-[16.5px] leading-[1.7] text-[oklch(38%_0.01_80)]">
              {p}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
