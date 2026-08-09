'use client';

import { useState } from 'react';
import { T } from '@/lib/public-theme';
import type { Announcement } from '@/lib/mock-content';

export type { Announcement };

const PAGE_SIZE = 3;

export default function AnnouncementsGrid({ items }: { items: Announcement[] }) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const visible = items.slice(0, visibleCount);
  const hasMore = visibleCount < items.length;

  return (
    <>
      <div className="g-grid3 grid grid-cols-3 gap-[22px]">
        {visible.map((item) => (
          <div
            key={item.text}
            className="rounded-[12px] border bg-[var(--brand-card)] p-[26px] transition-shadow hover:shadow-[0_14px_30px_-22px_rgba(40,20,10,0.4)]"
            style={{ borderColor: T.line }}
          >
            <div
              className="mb-[14px] text-[11.5px] font-bold tracking-[0.08em]"
              style={{ color: T.fainter }}
            >
              {item.date}
            </div>
            <div className="text-[17px] font-semibold leading-[1.35]" style={{ color: T.inkCard }}>
              {item.text}
            </div>
          </div>
        ))}
      </div>
      {hasMore && (
        <button
          type="button"
          onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
          className="mt-8 text-[13.5px] font-semibold"
          style={{ color: T.maroon }}
        >
          More announcements →
        </button>
      )}
    </>
  );
}
