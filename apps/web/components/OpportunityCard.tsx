import Link from 'next/link';
import { T } from '@/lib/public-theme';
import type { Opportunity } from '@/lib/mock-content';

export const chipStyles: Record<Opportunity['category'], { background: string; color: string }> = {
  Scholarship: { background: T.goldBadgeBg, color: T.goldText },
  Internship: { background: T.internshipBg, color: T.internshipText },
  Graduate: { background: T.graduateBg, color: T.graduateText },
  Grant: { background: T.grantBg, color: T.grantText },
};

export default function OpportunityCard({ item }: { item: Opportunity }) {
  return (
    <div
      className="flex flex-col rounded-[12px] border bg-[var(--brand-card)] p-[26px] transition-shadow hover:shadow-[0_16px_34px_-22px_rgba(40,20,10,0.45)]"
      style={{ borderColor: T.line }}
    >
      <span
        className="mb-4 self-start rounded-full px-[11px] py-1 text-[10.5px] font-bold uppercase tracking-[0.09em]"
        style={chipStyles[item.category]}
      >
        {item.category}
      </span>
      <div className="text-lg font-semibold leading-[1.4]" style={{ color: T.inkCard }}>
        {item.title}
      </div>
      <p className="mt-2 flex-1 text-[14.5px] leading-[1.55]" style={{ color: T.muted }}>
        {item.blurb}
      </p>
      <div
        className="mt-[22px] flex items-center justify-between gap-3 border-t pt-4"
        style={{ borderColor: T.lineSoft }}
      >
        <span className="text-[13.5px] font-bold" style={{ color: T.maroon }}>
          {item.deadline ? `Deadline: ${item.deadline}` : 'Open application'}
        </span>
        {item.link ? (
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold"
            style={{ color: T.muted }}
          >
            Details →
          </a>
        ) : (
          <Link href="/opportunities" className="text-sm font-semibold" style={{ color: T.muted }}>
            Details →
          </Link>
        )}
      </div>
    </div>
  );
}
