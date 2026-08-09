'use client';

import { useState } from 'react';
import { chipStyles } from '@/components/OpportunityCard';
import { T } from '@/lib/public-theme';
import type { Opportunity, OpportunityCategory } from '@/lib/mock-content';

type Filter = 'all' | OpportunityCategory;

const TABS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'Scholarship', label: 'Scholarships' },
  { key: 'Internship', label: 'Internships' },
  { key: 'Graduate', label: 'Graduate' },
  { key: 'Grant', label: 'Grants' },
];

const HEADINGS: Record<Filter, string> = {
  all: 'All opportunities',
  Scholarship: 'Scholarships',
  Internship: 'Internships',
  Graduate: 'Graduate programmes',
  Grant: 'Grants',
};

// Sticky category filter + card grid for /opportunities.
export default function OpportunitiesExplorer({ items }: { items: Opportunity[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const shown = filter === 'all' ? items : items.filter((o) => o.category === filter);

  return (
    <>
      {/* FILTER BAR */}
      <div
        className="sticky top-[73px] z-40 border-b"
        style={{
          borderColor: T.line,
          background: T.bgTranslucent,
          backdropFilter: 'blur(10px)',
        }}
      >
        <div className="g-pad mx-auto flex max-w-[1180px] flex-wrap items-center gap-2 px-10 py-[18px]">
          {TABS.map((tab) => {
            const on = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className="rounded-full border px-5 py-[10px] text-[14.5px] font-semibold transition-colors"
                style={{
                  background: on ? T.maroon : '#fff',
                  color: on ? '#fff' : T.body,
                  borderColor: on ? T.maroon : T.lineStrong,
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* GRID */}
      <section style={{ background: T.tint }}>
        <div className="g-pad g-section mx-auto max-w-[1180px] px-10 pb-[84px] pt-16">
          <div className="mb-8 flex flex-wrap items-baseline justify-between gap-5">
            <h2 className="f-serif m-0 text-[30px] font-semibold" style={{ color: T.ink }}>
              {HEADINGS[filter]}
            </h2>
            <span className="text-sm" style={{ color: T.faint }}>
              {shown.length} {shown.length === 1 ? 'opening' : 'openings'}
            </span>
          </div>

          <div className="g-grid3 grid grid-cols-3 gap-[26px]">
            {shown.map((item) => (
              <div
                key={item.title}
                className="flex flex-col rounded-[16px] border bg-[var(--brand-card)] p-7 transition-[box-shadow,transform] duration-200 hover:-translate-y-1 hover:shadow-[0_22px_44px_-28px_rgba(40,20,10,0.45)]"
                style={{ borderColor: T.line }}
              >
                <span
                  className="mb-[18px] self-start rounded-full px-3 py-[5px] text-[10.5px] font-bold uppercase tracking-[0.09em]"
                  style={chipStyles[item.category]}
                >
                  {item.category}
                </span>
                <h3
                  className="f-serif m-0 mb-[10px] text-[21px] font-semibold leading-[1.24]"
                  style={{ color: T.ink }}
                >
                  {item.title}
                </h3>
                {item.org && (
                  <div className="mb-[14px] text-[13.5px] font-semibold" style={{ color: T.faint }}>
                    {item.org}
                  </div>
                )}
                <p className="m-0 mb-6 flex-1 text-[14.5px] leading-[1.55]" style={{ color: T.muted }}>
                  {item.blurb}
                </p>
                <div
                  className="flex items-center justify-between gap-[14px] border-t pt-4"
                  style={{ borderColor: T.lineSoft }}
                >
                  <span className="text-[13px] font-bold" style={{ color: T.maroon }}>
                    {item.deadline ? `Deadline: ${item.deadline}` : 'Open application'}
                  </span>
                  <a
                    href={item.link ?? '#'}
                    target={item.link ? '_blank' : undefined}
                    rel={item.link ? 'noopener noreferrer' : undefined}
                    className="inline-flex items-center gap-[6px] text-[13.5px] font-semibold hover:text-[#6E1423]"
                    style={{ color: T.muted }}
                  >
                    Details →
                  </a>
                </div>
              </div>
            ))}
          </div>

          {shown.length === 0 && (
            <div className="px-5 py-[70px] text-center" style={{ color: T.faint }}>
              <div className="f-serif mb-2 text-[22px]" style={{ color: T.body }}>
                No opportunities here yet
              </div>
              <div className="text-[15px]">Check back soon or browse another category.</div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
