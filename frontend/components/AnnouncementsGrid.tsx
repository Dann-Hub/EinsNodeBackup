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
      <div className="g-grid3 grid grid-cols-3 gap-5">
        {visible.map((item) => (
          <div key={item.text} className="rounded-[10px] border border-[oklch(90%_0.01_80)] bg-white p-6">
            <div className="mb-[10px] text-xs font-semibold text-[oklch(50%_0.01_80)]">{item.date}</div>
            <div className="text-[14.5px] leading-[1.55] text-[oklch(22%_0.01_80)]">{item.text}</div>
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
