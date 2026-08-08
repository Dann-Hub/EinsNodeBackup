import PublicShell from '@/components/PublicShell';
import EventsExplorer from '@/components/EventsExplorer';
import { allEvents as mockEvents, eventStats as mockStats } from '@/lib/mock-content';
import { getAllEvents, getPublicEventStats } from '@/lib/public-api';
import { T } from '@/lib/public-theme';
import { getBranding } from '@/lib/branding';
import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();
  return {
    title: 'Events',
    description: `Upcoming and recent events from ${brand.fullName || brand.name}.`,
    alternates: { canonical: '/events' },
  };
}

const heroImage =
  'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?q=80&w=2200&auto=format&fit=crop';

export default async function EventsPage() {
  // Live events + hero counts when the backend has them, mock fallback otherwise.
  const [apiEvents, apiStats, brand] = await Promise.all([
    getAllEvents(),
    getPublicEventStats(),
    getBranding(),
  ]);
  const allEvents = apiEvents.length > 0 ? apiEvents : mockEvents;
  const eventStats = apiStats ?? mockStats;

  return (
    <PublicShell>
      {/* HERO */}
      <section className="relative overflow-hidden border-b" style={{ borderColor: T.line }}>
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={heroImage} alt="" className="h-full w-full object-cover" />
        </div>
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(120deg,rgba(30,14,16,0.86),rgba(30,14,16,0.55))' }}
        />
        <div className="g-pad g-section relative mx-auto max-w-[1180px] px-10 py-[110px]">
          <div className="max-w-[30em]">
            <div
              className="mb-5 text-[12.5px] font-bold uppercase tracking-[0.16em]"
              style={{ color: T.goldLight }}
            >
              {brand.name} Events
            </div>
            <h1 className="f-serif m-0 mb-[18px] text-[58px] font-semibold leading-[1.05] tracking-[-0.015em] text-white max-[860px]:text-[38px]">
              Talks, outreach, competitions &amp; socials
            </h1>
            <p
              className="m-0 mb-8 text-lg leading-[1.6]"
              style={{ color: 'rgba(255,255,255,0.86)' }}
            >
              Everything happening across the {brand.name} community — past, present, and
              upcoming.
            </p>
            <div className="flex gap-7">
              <div>
                <div className="f-serif text-[34px] font-semibold leading-none text-white">
                  {eventStats.thisYear}
                </div>
                <div className="mt-[6px] text-[13px]" style={{ color: 'rgba(255,255,255,0.7)' }}>
                  This year
                </div>
              </div>
              <div className="w-px" style={{ background: 'rgba(255,255,255,0.2)' }} />
              <div>
                <div className="f-serif text-[34px] font-semibold leading-none text-white">
                  {eventStats.upcoming}
                </div>
                <div className="mt-[6px] text-[13px]" style={{ color: 'rgba(255,255,255,0.7)' }}>
                  Upcoming
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <EventsExplorer events={allEvents} />
    </PublicShell>
  );
}
