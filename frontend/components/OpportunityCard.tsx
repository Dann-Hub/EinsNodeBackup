import Link from 'next/link';
import type { Opportunity } from '@/lib/public-content';

const maroon = 'oklch(32% 0.13 20)';

const chipStyles: Record<Opportunity['category'], { background: string; color: string }> = {
  Scholarship: { background: 'oklch(95% 0.04 85)', color: 'oklch(45% 0.09 85)' },
  Internship: { background: 'oklch(95% 0.03 20)', color: maroon },
  Graduate: { background: 'oklch(95% 0.02 150)', color: 'oklch(40% 0.08 150)' },
};

export default function OpportunityCard({ item }: { item: Opportunity }) {
  return (
    <div className="flex flex-col rounded-[12px] border border-[oklch(90%_0.01_80)] bg-white p-[26px] transition-shadow hover:shadow-[0_16px_34px_-22px_rgba(40,20,10,0.45)]">
      <span
        className="mb-4 self-start rounded-full px-[11px] py-[4px] text-[10.5px] font-bold uppercase tracking-[0.09em]"
        style={chipStyles[item.category]}
      >
        {item.category}
      </span>
      <div className="text-lg font-semibold leading-[1.4] text-[oklch(20%_0.01_80)]">{item.title}</div>
      <p className="mt-2 flex-1 text-[14.5px] leading-[1.55] text-[oklch(48%_0.01_80)]">{item.blurb}</p>
      <div className="mt-[22px] flex items-center justify-between gap-3 border-t border-[oklch(93%_0.01_80)] pt-4">
        <span className="text-[13.5px] font-bold" style={{ color: maroon }}>
          {item.deadline ? `Deadline: ${item.deadline}` : 'Open application'}
        </span>
        {item.link ? (
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-[oklch(48%_0.01_80)]"
          >
            Details →
          </a>
        ) : (
          <Link href="/opportunities" className="text-sm font-semibold text-[oklch(48%_0.01_80)]">
            Details →
          </Link>
        )}
      </div>
    </div>
  );
}
