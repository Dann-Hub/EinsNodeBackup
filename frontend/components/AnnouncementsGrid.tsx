'use client';

import { useState } from 'react';

const maroon = 'oklch(32% 0.13 20)';
const PAGE_SIZE = 3;

export interface Announcement {
  date: string;
  text: string;
}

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
            className="rounded-[12px] border border-[oklch(90%_0.01_80)] bg-white p-[26px] transition-shadow hover:shadow-[0_14px_30px_-22px_rgba(40,20,10,0.4)]"
          >
            <div className="mb-[14px] text-[11.5px] font-bold uppercase tracking-[0.08em] text-[oklch(58%_0.01_80)]">
              {item.date}
            </div>
            <div className="text-[17px] font-semibold leading-[1.35] text-[oklch(22%_0.01_80)]">{item.text}</div>
          </div>
        ))}
      </div>
      {hasMore && (
        <button
          type="button"
          onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
          className="mt-8 text-[13.5px] font-semibold"
          style={{ color: maroon }}
        >
          More announcements →
        </button>
      )}
    </>
  );
}
