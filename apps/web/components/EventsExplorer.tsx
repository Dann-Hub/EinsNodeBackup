'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { stripedPlaceholder, T } from '@/lib/public-theme';
import type { EventDetail } from '@/lib/mock-content';

type Filter = 'all' | 'upcoming' | 'recent';

const TABS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All events' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'recent', label: 'Recent' },
];

// Sticky filter bar + searchable card grid for /events.
export default function EventsExplorer({ events }: { events: EventDetail[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      const byTab = filter === 'all' ? true : filter === 'recent' ? e.completed : !e.completed;
      const byQuery = !q || `${e.title} ${e.excerpt} ${e.category}`.toLowerCase().includes(q);
      return byTab && byQuery;
    });
  }, [events, filter, query]);

  const heading =
    filter === 'upcoming' ? 'Upcoming events' : filter === 'recent' ? 'Recent events' : 'All events';

  return (
    <>
      {/* CONTROLS */}
      <div
        className="sticky top-[73px] z-40 border-b"
        style={{
          borderColor: T.line,
          background: T.bgTranslucent,
          backdropFilter: 'blur(10px)',
        }}
      >
        <div className="g-pad mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-6 px-10 py-[18px]">
          <div className="flex flex-wrap gap-2">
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
          <label
            className="flex w-[300px] max-w-full items-center gap-[10px] rounded-[10px] border bg-[var(--brand-card)] px-4 py-[10px] focus-within:border-[#6E1423]"
            style={{ borderColor: T.lineStrong }}
          >
            <Search size={17} color={T.fainter} />
            <input
              type="text"
              placeholder="Search events"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full border-none bg-transparent text-[15px] outline-none"
              style={{ color: T.inkStrong }}
            />
          </label>
        </div>
      </div>

      {/* GRID */}
      <section style={{ background: T.tint }}>
        <div className="g-pad g-section mx-auto max-w-[1180px] px-10 pb-[84px] pt-16">
          <div className="mb-8 flex flex-wrap items-baseline justify-between gap-5">
            <h2 className="f-serif m-0 text-[30px] font-semibold" style={{ color: T.ink }}>
              {heading}
            </h2>
            <span className="text-sm" style={{ color: T.faint }}>
              {shown.length} {shown.length === 1 ? 'event' : 'events'}
            </span>
          </div>

          <div className="g-grid3 grid grid-cols-3 gap-[26px]">
            {shown.map((event) => (
              <div
                key={event.title}
                className="flex flex-col overflow-hidden rounded-[16px] border bg-[var(--brand-card)] transition-[box-shadow,transform] duration-200 hover:-translate-y-1 hover:shadow-[0_22px_44px_-28px_rgba(40,20,10,0.45)]"
                style={{ borderColor: T.line }}
              >
                <div className="relative h-[190px] overflow-hidden" style={{ background: T.tintDeep }}>
                  {event.imageUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="h-full" style={{ background: stripedPlaceholder }} />
                  )}
                  <span
                    className="absolute left-[14px] top-[14px] flex items-center gap-[7px] rounded-[9px] px-3 py-[7px]"
                    style={{ background: T.bgTranslucent }}
                  >
                    <span className="f-serif text-lg font-bold leading-none" style={{ color: T.maroon }}>
                      {event.day}
                    </span>
                    <span
                      className="text-[11px] font-bold uppercase tracking-[0.08em]"
                      style={{ color: T.faint }}
                    >
                      {event.mon}
                    </span>
                  </span>
                  {event.completed && (
                    <span
                      className="absolute right-[14px] top-[14px] rounded-full px-[10px] py-[5px] text-[10px] font-bold uppercase tracking-[0.08em]"
                      style={{ background: T.tintDeepTranslucent, color: T.goldText }}
                    >
                      Completed
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col px-6 pb-6 pt-[22px]">
                  <div
                    className="mb-[10px] text-[11px] font-bold uppercase tracking-[0.09em]"
                    style={{ color: T.goldText }}
                  >
                    {event.category}
                  </div>
                  <h3
                    className="f-serif m-0 mb-3 text-[21px] font-semibold leading-[1.24]"
                    style={{ color: T.ink }}
                  >
                    {event.title}
                  </h3>
                  <p className="m-0 mb-5 flex-1 text-[14.5px] leading-[1.55]" style={{ color: T.muted }}>
                    {event.excerpt}
                  </p>
                  <div
                    className="flex items-center justify-between gap-[14px] border-t pt-4"
                    style={{ borderColor: T.lineSoft }}
                  >
                    <span className="text-[13px]" style={{ color: T.faint }}>
                      {event.date}
                    </span>
                    <span className="text-[13px]" style={{ color: T.faint }}>
                      {event.location}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {shown.length === 0 && (
            <div className="px-5 py-[70px] text-center" style={{ color: T.faint }}>
              <div className="f-serif mb-2 text-[22px]" style={{ color: T.body }}>
                No events found
              </div>
              <div className="text-[15px]">Try a different search or filter.</div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
