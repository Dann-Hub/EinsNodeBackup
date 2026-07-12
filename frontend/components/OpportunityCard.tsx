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
    <div className="flex flex-col rounded-[10px] border border-[oklch(90%_0.01_80)] bg-white p-6">
      <span
        className="mb-4 self-start rounded-full px-[10px] py-[3px] text-[10.5px] font-semibold uppercase tracking-[0.07em]"
        style={chipStyles[item.category]}
      >
        {item.category}
      </span>
      <div className="text-[15.5px] font-medium leading-[1.4] text-[oklch(20%_0.01_80)]">{item.title}</div>
      <p className="mt-2 text-[13.5px] leading-[1.6] text-[oklch(48%_0.01_80)]">{item.blurb}</p>
      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
        <span className="text-[12.5px] font-semibold" style={{ color: maroon }}>
          {item.deadline ? `Deadline: ${item.deadline}` : 'Open application'}
        </span>
        {item.link ? (
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[12.5px] text-[oklch(48%_0.01_80)]"
          >
            Details →
          </a>
        ) : (
          <Link href="/opportunities" className="text-[12.5px] text-[oklch(48%_0.01_80)]">
            Details →
          </Link>
        )}
      </div>
    </div>
  );
}
