'use client';

import { useState } from 'react';
import { stripedPlaceholder, T } from '@/lib/public-theme';
import type { EventItem } from '@/lib/mock-content';

export type { EventItem };

const PAGE_SIZE = 3;

export default function EventsGrid({
  items,
  scrollOnMobile = false,
}: {
  items: EventItem[];
  /** Homepage rows scroll horizontally on mobile instead of stacking. */
  scrollOnMobile?: boolean;
}) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const visible = items.slice(0, visibleCount);
  const hasMore = visibleCount < items.length;

  return (
    <>
      <div className={`g-grid3 grid grid-cols-3 gap-[22px] ${scrollOnMobile ? 'g-scroll-m' : ''}`}>
        {visible.map((event) => (
          <div
            key={event.title}
            className="overflow-hidden rounded-[12px] border bg-[var(--brand-card)] transition-shadow hover:shadow-[0_16px_34px_-22px_rgba(40,20,10,0.45)]"
            style={{ borderColor: T.line }}
          >
            {event.thumbnailUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={event.thumbnailUrl} alt="" className="h-[150px] w-full object-cover" />
            ) : (
              <div className="h-[150px]" style={{ background: stripedPlaceholder }} />
            )}
            <div className="p-[22px]">
              <div className="mb-[9px] flex items-center gap-[10px]">
                <span className="text-xs font-bold tracking-[0.08em]" style={{ color: T.maroon }}>
                  {event.date}
                </span>
                {event.status && (
                  <span
                    className="rounded-full px-[9px] py-[3px] text-[10.5px] font-bold uppercase tracking-[0.08em]"
                    style={{ background: T.goldBadgeBg, color: T.goldText }}
                  >
                    {event.status}
                  </span>
                )}
              </div>
              <div className="text-lg font-semibold" style={{ color: T.inkCard }}>
                {event.title}
              </div>
              <div className="mt-[6px] text-[14.5px]" style={{ color: T.faint }}>
                {event.location}
              </div>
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
          More events →
        </button>
      )}
    </>
  );
}
