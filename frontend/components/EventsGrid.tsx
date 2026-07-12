'use client';

import { useState } from 'react';

const maroon = 'oklch(32% 0.13 20)';
const PAGE_SIZE = 3;

export interface EventItem {
  date: string;
  title: string;
  location: string;
  thumbnailUrl: string | null;
  status?: string;
}

export default function EventsGrid({ items }: { items: EventItem[] }) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const visible = items.slice(0, visibleCount);
  const hasMore = visibleCount < items.length;

  return (
    <>
      <div className="g-grid3 grid grid-cols-3 gap-5">
        {visible.map((event) => (
          <div key={event.title} className="overflow-hidden rounded-[10px] border border-[oklch(90%_0.01_80)]">
            {event.thumbnailUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={event.thumbnailUrl}
                alt=""
                className="h-[90px] w-full object-cover"
              />
            ) : (
              <div
                className="h-[90px]"
                style={{
                  background:
                    'repeating-linear-gradient(45deg,oklch(90% 0.02 20),oklch(90% 0.02 20) 8px,oklch(94% 0.02 20) 8px,oklch(94% 0.02 20) 16px)',
                }}
              />
            )}
            <div className="p-5">
              <div className="mb-2 flex items-center gap-2">
                <span className="text-[12.5px] font-semibold" style={{ color: maroon }}>
                  {event.date}
                </span>
                {event.status && (
                  <span
                    className="rounded-full px-[9px] py-[2px] text-[10.5px] font-semibold uppercase tracking-[0.07em]"
                    style={{ background: 'oklch(95% 0.04 85)', color: 'oklch(45% 0.09 85)' }}
                  >
                    {event.status}
                  </span>
                )}
              </div>
              <div className="text-[14.5px] text-[oklch(20%_0.01_80)]">{event.title}</div>
              <div className="mt-[6px] text-[12.5px] text-[oklch(50%_0.01_80)]">{event.location}</div>
            </div>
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
          More events →
        </button>
      )}
    </>
  );
}
