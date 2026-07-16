'use client';

import { useState } from 'react';
import AlbumCard from '@/components/AlbumCard';
import { T } from '@/lib/public-theme';
import type { GalleryCategory, GalleryCollection } from '@/lib/mock-content';

type Filter = 'all' | GalleryCategory;

const TABS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'Events', label: 'Events' },
  { key: 'Outreach', label: 'Outreach' },
  { key: 'Socials', label: 'Socials' },
  { key: 'Ceremonies', label: 'Ceremonies' },
];

const HEADINGS: Record<Filter, string> = {
  all: 'All albums',
  Events: 'Event albums',
  Outreach: 'Outreach albums',
  Socials: 'Social albums',
  Ceremonies: 'Ceremony albums',
};

export default function GalleryAlbums({ collections }: { collections: GalleryCollection[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const shown = filter === 'all' ? collections : collections.filter((c) => c.category === filter);

  return (
    <section style={{ background: T.tint }}>
      <div className="g-pad g-section mx-auto max-w-[1180px] px-10 pb-[84px] pt-14">
        <div className="mb-[34px] flex flex-wrap items-center justify-between gap-5">
          <h2 className="f-serif m-0 text-[30px] font-semibold" style={{ color: T.ink }}>
            {HEADINGS[filter]}
          </h2>
          <div className="flex flex-wrap gap-2">
            {TABS.map((tab) => {
              const on = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className="rounded-full border px-[18px] py-[9px] text-sm font-semibold transition-colors"
                  style={{
                    background: on ? T.maroon : '#fff',
                    color: on ? '#fff' : '#4A433B',
                    borderColor: on ? T.maroon : T.lineStrong,
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="g-grid3 grid grid-cols-3 gap-[26px]">
          {shown.map((collection) => (
            <AlbumCard key={collection.slug} collection={collection} />
          ))}
        </div>
        {shown.length === 0 && (
          <p className="text-[15px]" style={{ color: T.faint }}>
            No albums in this category yet.
          </p>
        )}
      </div>
    </section>
  );
}
