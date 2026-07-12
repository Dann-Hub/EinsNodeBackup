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
        className={`g-split grid max-w-[900px] items-start gap-12 ${
          reverse ? 'grid-cols-[1fr_260px]' : 'grid-cols-[260px_1fr]'
        }`}
      >
        <div className={`g-split-photo w-full ${reverse ? 'order-last' : ''}`}>
          <LeaderPhoto
            photoUrl={spotlight.photoUrl}
            name={spotlight.name}
            frameClass="aspect-[3/4] rounded-[12px]"
            sizes="(max-width: 860px) 80vw, 260px"
          />
        </div>
        <div>
          <span
            className="mb-5 inline-block rounded-full px-3 py-[5px] text-[11px] font-semibold uppercase tracking-[0.1em]"
            style={{ background: 'oklch(95% 0.04 85)', color: 'oklch(45% 0.09 85)' }}
          >
            {spotlight.badge}
          </span>
          <h2 className="mb-[6px] font-[family-name:var(--font-newsreader)] text-[28px] font-medium text-[oklch(18%_0.01_80)]">
            {spotlight.name}
          </h2>
          <div className="mb-5 text-[13.5px] font-semibold" style={{ color: 'oklch(32% 0.13 20)' }}>
            {spotlight.title}
          </div>
          {spotlight.paragraphs.map((p) => (
            <p key={p} className="mb-3 max-w-[560px] text-[14.5px] leading-[1.75] text-[oklch(40%_0.01_80)]">
              {p}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
