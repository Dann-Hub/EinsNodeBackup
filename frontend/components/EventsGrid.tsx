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
      <div className="g-grid3 grid grid-cols-3 gap-[22px]">
        {visible.map((event) => (
          <div
            key={event.title}
            className="overflow-hidden rounded-[12px] border border-[oklch(90%_0.01_80)] bg-white transition-shadow hover:shadow-[0_16px_34px_-22px_rgba(40,20,10,0.45)]"
          >
            {event.thumbnailUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={event.thumbnailUrl}
                alt=""
                className="h-[150px] w-full object-cover"
              />
            ) : (
              <div
                className="h-[150px]"
                style={{
                  background:
                    'repeating-linear-gradient(45deg,oklch(90% 0.02 20),oklch(90% 0.02 20) 9px,oklch(94% 0.02 20) 9px,oklch(94% 0.02 20) 18px)',
                }}
              />
            )}
            <div className="p-[22px]">
              <div className="mb-[9px] flex items-center gap-[10px]">
                <span className="text-xs font-bold tracking-[0.08em]" style={{ color: maroon }}>
                  {event.date}
                </span>
                {event.status && (
                  <span
                    className="rounded-full px-[9px] py-[3px] text-[10.5px] font-bold uppercase tracking-[0.08em]"
                    style={{ background: 'oklch(95% 0.04 85)', color: 'oklch(45% 0.09 85)' }}
                  >
                    {event.status}
                  </span>
                )}
              </div>
              <div className="text-lg font-semibold text-[oklch(20%_0.01_80)]">{event.title}</div>
              <div className="mt-[6px] text-[14.5px] text-[oklch(52%_0.01_80)]">{event.location}</div>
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
