import Link from 'next/link';
import { GraduationCap, Lightbulb, Users, Zap } from 'lucide-react';
import PublicShell from '@/components/PublicShell';
import AnnouncementsGrid from '@/components/AnnouncementsGrid';
import EventsGrid from '@/components/EventsGrid';
import HeroCarousel from '@/components/HeroCarousel';
import LeaderPhoto from '@/components/LeaderPhoto';
import OpportunityCard from '@/components/OpportunityCard';
import SpotlightSection from '@/components/SpotlightSection';
import GalleryTiles from '@/components/GalleryTiles';
import {
  demoGalleryCollections,
  featureCards,
  heroSlides as dummyHeroSlides,
  opportunities as dummyOpportunities,
  patron as dummyPatron,
  personality as dummyPersonality,
  recentEvents as dummyRecentEvents,
} from '@/lib/public-content';
import {
  getAnnouncements,
  getEvents,
  getGalleryCollections,
  getHeroImageUrls,
  getLeadership,
  getOpportunities,
  getPastEvents,
  getSpotlights,
  getStats,
} from '@/lib/public-api';

const maroon = 'oklch(32% 0.13 20)';

const featureIcons = {
  users: Users,
  graduation: GraduationCap,
  lightbulb: Lightbulb,
  zap: Zap,
};

function SectionHeading({ title, viewAll }: { title: string; viewAll?: { href: string; label: string } }) {
  return (
    <div className="mb-[30px] flex flex-wrap items-baseline justify-between gap-3">
      <h2 className="font-[family-name:var(--font-newsreader)] text-[28px] font-medium text-[oklch(18%_0.01_80)]">
        {title}
      </h2>
      {viewAll && (
        <Link href={viewAll.href} className="text-[13.5px] font-semibold" style={{ color: maroon }}>
          {viewAll.label} →
        </Link>
      )}
    </div>
  );
}

export default async function Home() {
  const [
    announcements,
    events,
    leadership,
    stats,
    heroImageUrls,
    pastEvents,
    apiOpportunities,
    spotlights,
    apiGalleryCollections,
  ] = await Promise.all([
    getAnnouncements(),
    getEvents(),
    getLeadership(),
    getStats(),
    getHeroImageUrls(),
    getPastEvents(),
    getOpportunities(),
    getSpotlights(),
    getGalleryCollections(),
  ]);

  // Real content when the backend has it, placeholder content otherwise.
  const slides =
    heroImageUrls.length > 0
      ? heroImageUrls.map((url, i) => ({ url, caption: `hero photo ${i + 1}` }))
      : dummyHeroSlides;
  const recentEvents = pastEvents.length > 0 ? pastEvents : dummyRecentEvents;
  const opportunities =
    apiOpportunities.length > 0 ? apiOpportunities : dummyOpportunities;
  const patron = spotlights.patron ?? dummyPatron;
  const personality = spotlights.personality ?? dummyPersonality;
  const galleryCollections =
    apiGalleryCollections.length > 0
      ? apiGalleryCollections
      : demoGalleryCollections;

  const stats3 = [
    {
      value: stats.memberCount > 0 ? `${stats.memberCount.toLocaleString()}+` : '0',
      label: 'Registered members',
    },
    { value: stats.chapterCount != null ? String(stats.chapterCount) : '—', label: 'Regional chapters' },
    { value: stats.foundingYear != null ? String(stats.foundingYear) : '—', label: 'Founded' },
  ];

  return (
    <PublicShell>
      {/* HERO */}
      <div className="g-hero grid grid-cols-2">
        <div className="g-hero-text flex flex-col justify-center px-16 py-[100px]">
          <p className="mb-[18px] text-[12.5px] font-semibold uppercase tracking-[0.14em]" style={{ color: maroon }}>
            Ghana Engineering Students&#39; Association
          </p>
          <h1 className="g-h1 mb-[26px] font-[family-name:var(--font-newsreader)] text-[46px] font-medium leading-[1.2] text-[oklch(18%_0.01_80)]">
            Engineering excellence, organized
          </h1>
          <p className="mb-9 max-w-[440px] text-base leading-[1.7] text-[oklch(40%_0.01_80)]">
            Standards, community, and continuing growth for engineers across Ghana.
          </p>
          <div className="flex flex-wrap gap-4">
            <Link
              href="/register"
              className="rounded-[7px] px-[30px] py-[15px] text-[14.5px] font-semibold text-white"
              style={{ background: maroon }}
            >
              Become a member
            </Link>
            <Link
              href="#about"
              className="rounded-[7px] border border-[oklch(78%_0.01_80)] px-[30px] py-[15px] text-[14.5px] text-[oklch(20%_0.01_80)]"
            >
              Learn more
            </Link>
          </div>
        </div>
        <HeroCarousel slides={slides} />
      </div>

      {/* ABOUT */}
      <div id="about" className="g-pad border-t border-[oklch(92%_0.01_80)] px-16 py-20">
        <h2 className="mb-[18px] font-[family-name:var(--font-newsreader)] text-[28px] font-medium text-[oklch(18%_0.01_80)]">
          Our mission
        </h2>
        <p className="mb-9 max-w-[720px] text-[15px] leading-[1.75] text-[oklch(40%_0.01_80)]">
          GESA upholds engineering standards, supports professional development, and connects engineers with the
          institutions and communities that rely on their work.
        </p>
        <div className="g-stats mb-12 grid max-w-[800px] grid-cols-3 gap-6">
          {stats3.map((stat) => (
            <div key={stat.label} className="rounded-[10px] border border-[oklch(90%_0.01_80)] p-6">
              <div className="font-[family-name:var(--font-newsreader)] text-[28px] font-semibold" style={{ color: maroon }}>
                {stat.value}
              </div>
              <div className="mt-[6px] text-[13px] text-[oklch(48%_0.01_80)]">{stat.label}</div>
            </div>
          ))}
        </div>
        <div className="g-cards4 grid grid-cols-4 gap-5">
          {featureCards.map((card) => {
            const Icon = featureIcons[card.icon];
            return (
              <div key={card.title} className="rounded-[10px] border border-[oklch(90%_0.01_80)] p-6">
                <div
                  className="mb-4 flex h-10 w-10 items-center justify-center rounded-[9px]"
                  style={{ background: 'oklch(95% 0.03 20)', color: maroon }}
                >
                  <Icon size={19} />
                </div>
                <div className="text-[14.5px] font-semibold text-[oklch(20%_0.01_80)]">{card.title}</div>
                <p className="mt-2 text-[13px] leading-[1.6] text-[oklch(48%_0.01_80)]">{card.blurb}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* PATRON */}
      <SpotlightSection spotlight={patron} tinted />

      {/* PERSONALITY OF THE WEEK */}
      <SpotlightSection spotlight={personality} reverse />

      {/* ANNOUNCEMENTS */}
      <div id="announcements" className="g-pad border-t border-[oklch(92%_0.01_80)] bg-[oklch(98%_0.005_80)] px-16 py-20">
        <SectionHeading title="Announcements" viewAll={{ href: '/announcements', label: 'All announcements' }} />
        {announcements.length > 0 ? (
          <AnnouncementsGrid items={announcements} />
        ) : (
          <p className="text-[14.5px] text-[oklch(48%_0.01_80)]">No announcements yet — check back soon.</p>
        )}
      </div>

      {/* UPCOMING EVENTS */}
      <div id="events" className="g-pad border-t border-[oklch(92%_0.01_80)] px-16 py-20">
        <SectionHeading title="Upcoming events" viewAll={{ href: '/events', label: 'All events' }} />
        {events.length > 0 ? (
          <EventsGrid items={events} />
        ) : (
          <p className="text-[14.5px] text-[oklch(48%_0.01_80)]">No upcoming events scheduled.</p>
        )}
      </div>

      {/* RECENT EVENTS */}
      <div className="g-pad border-t border-[oklch(92%_0.01_80)] bg-[oklch(98%_0.005_80)] px-16 py-20">
        <SectionHeading title="Recent events" viewAll={{ href: '/events', label: 'All events' }} />
        <EventsGrid items={recentEvents} />
      </div>

      {/* OPPORTUNITIES */}
      <div id="opportunities" className="g-pad border-t border-[oklch(92%_0.01_80)] px-16 py-20">
        <SectionHeading title="Latest opportunities" viewAll={{ href: '/opportunities', label: 'All opportunities' }} />
        <p className="-mt-[18px] mb-[30px] max-w-[560px] text-[14.5px] leading-[1.7] text-[oklch(40%_0.01_80)]">
          Scholarships, internships, and graduate programmes for engineering students.
        </p>
        <div className="g-grid3 grid grid-cols-3 gap-5">
          {opportunities.slice(0, 3).map((item) => (
            <OpportunityCard key={item.title} item={item} />
          ))}
        </div>
      </div>

      {/* MEMBERS PORTAL */}
      <div
        className="g-portal g-pad mx-16 mb-20 flex items-center justify-between gap-6 rounded-[14px] px-14 py-[52px]"
        style={{ background: maroon }}
      >
        <div>
          <div className="mb-[10px] font-[family-name:var(--font-newsreader)] text-2xl font-medium text-white">
            Members portal
          </div>
          <div className="max-w-[420px] text-sm leading-[1.6] text-[oklch(88%_0.02_20)]">
            Dues, receipts, event registration, and your membership certificate — all in one place.
          </div>
        </div>
        <Link
          href="/login"
          className="flex-shrink-0 rounded-[8px] px-[30px] py-[15px] text-sm font-semibold"
          style={{ background: 'oklch(72% 0.13 85)', color: 'oklch(18% 0.01 80)' }}
        >
          Sign in
        </Link>
      </div>

      {/* LEADERSHIP */}
      <div id="leadership" className="g-pad px-16 pb-20">
        <SectionHeading title="Leadership" viewAll={{ href: '/executives', label: 'Past executives' }} />
        {leadership.length > 0 ? (
          <div className="g-leaders grid max-w-[800px] grid-cols-3 gap-6">
            {leadership.map((person) => (
              <div key={person.id} className="text-center">
                <LeaderPhoto photoUrl={person.photoUrl} name={person.name} />
                <div className="text-sm font-semibold text-[oklch(20%_0.01_80)]">{person.name}</div>
                <div className="mt-[3px] text-[12.5px] text-[oklch(50%_0.01_80)]">{person.role}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[14.5px] text-[oklch(48%_0.01_80)]">Leadership information coming soon.</p>
        )}
      </div>

      {/* GALLERY */}
      <div id="gallery" className="g-pad border-t border-[oklch(92%_0.01_80)] bg-[oklch(98%_0.005_80)] px-16 py-20">
        <SectionHeading title="Gallery" viewAll={{ href: '/gallery', label: 'Full gallery' }} />
        <GalleryTiles collections={galleryCollections.slice(0, 6)} />
      </div>

      {/* NEWSLETTER */}
      <div className="g-newsletter g-pad flex flex-wrap items-center justify-between gap-6 border-t border-[oklch(92%_0.01_80)] px-16 py-[52px]">
        <div>
          <div className="mb-[5px] font-[family-name:var(--font-newsreader)] text-[19px] font-medium text-[oklch(18%_0.01_80)]">
            Stay informed
          </div>
          <div className="text-[13.5px] text-[oklch(48%_0.01_80)]">Monthly newsletter with events and announcements</div>
        </div>
        <div className="g-newsletter-form flex gap-[10px]">
          <input
            type="email"
            placeholder="you@email.com"
            className="w-[240px] rounded-[7px] border border-[oklch(80%_0.01_80)] bg-white px-4 py-[13px] text-[13.5px] placeholder:text-[oklch(60%_0.01_80)]"
          />
          <button
            type="submit"
            className="whitespace-nowrap rounded-[7px] px-[26px] py-[13px] text-[13.5px] font-semibold text-white"
            style={{ background: maroon }}
          >
            Subscribe
          </button>
        </div>
      </div>
    </PublicShell>
  );
}
