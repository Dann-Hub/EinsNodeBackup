import PublicShell from '@/components/PublicShell';
import PageHeader from '@/components/PageHeader';
import EventsGrid from '@/components/EventsGrid';
import { recentEvents as dummyRecentEvents } from '@/lib/public-content';
import { getEvents, getPastEvents } from '@/lib/public-api';

export const metadata = {
  title: 'Events',
  description: 'Upcoming and recent events from the Ghana Engineering Students’ Association.',
  alternates: { canonical: '/events' },
};

export default async function EventsPage() {
  const [upcoming, past] = await Promise.all([getEvents(), getPastEvents()]);
  const recentEvents = past.length > 0 ? past : dummyRecentEvents;

  return (
    <PublicShell>
      <PageHeader
        title="Events"
        subtitle="Talks, outreach, competitions, and socials from the heart of UENR's engineering community."
      />
      <div className="g-pad px-16 py-12">
        <h2 className="mb-[30px] font-[family-name:var(--font-newsreader)] text-[24px] font-medium text-[oklch(18%_0.01_80)]">
          Upcoming
        </h2>
        {upcoming.length > 0 ? (
          <EventsGrid items={upcoming} />
        ) : (
          <p className="text-[14.5px] text-[oklch(48%_0.01_80)]">No upcoming events scheduled — check back soon.</p>
        )}
      </div>
      <div className="g-pad border-t border-[oklch(92%_0.01_80)] bg-[oklch(98%_0.005_80)] px-16 py-12 pb-20">
        <h2 className="mb-[30px] font-[family-name:var(--font-newsreader)] text-[24px] font-medium text-[oklch(18%_0.01_80)]">
          Recent
        </h2>
        <EventsGrid items={recentEvents} />
      </div>
    </PublicShell>
  );
}
