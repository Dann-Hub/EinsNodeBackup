import Link from 'next/link';
import PublicShell from '@/components/PublicShell';
import AlbumCard from '@/components/AlbumCard';
import AnnouncementsGrid from '@/components/AnnouncementsGrid';
import EventsGrid from '@/components/EventsGrid';
import HeroCarousel from '@/components/HeroCarousel';
import LeaderPhoto from '@/components/LeaderPhoto';
import NewsletterForm from '@/components/NewsletterForm';
import OpportunityCard from '@/components/OpportunityCard';
import SpotlightSection from '@/components/SpotlightSection';
import { Section, SectionHeading } from '@/components/SectionShell';
import { T } from '@/lib/public-theme';
import {
  getAnnouncements,
  getBlogPosts,
  getEvents,
  getGalleryCollections,
  getHeroImageUrls,
  getLeadership,
  getOpportunities,
  getPastEvents,
  getSpotlights,
} from '@/lib/public-api';
import {
  announcements as mockAnnouncements,
  blogPostsAsPublic,
  galleryCollections as mockGalleryCollections,
  heroSlides as mockHeroSlides,
  leadership as mockLeadership,
  opportunities as mockOpportunities,
  patron as mockPatron,
  personality as mockPersonality,
  recentEvents,
  upcomingEvents,
} from '@/lib/mock-content';
import { getBranding } from '@/lib/branding';
import AtAGlance from "@/components/AtAGlance";

export const metadata = {
  alternates: { canonical: '/' },
};

// Sitewide Organization entity for search engines, rendered once on the
// homepage as JSON-LD. Built from this association's branding — the parent
// institution is only emitted when one is configured, since not every
// association sits inside a university.
function buildOrganizationJsonLd(brand: Awaited<ReturnType<typeof getBranding>>) {
  const logo = brand.logoUrl.startsWith('http')
    ? brand.logoUrl
    : `${brand.siteUrl}${brand.logoUrl}`;

  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: brand.fullName,
    alternateName: brand.name,
    url: brand.siteUrl,
    logo,
    ...(brand.description ? { description: brand.description } : {}),
    ...(brand.email ? { email: brand.email } : {}),
    ...(brand.phone ? { telephone: brand.phone } : {}),
    ...(brand.institution
      ? {
          parentOrganization: {
            '@type': 'CollegeOrUniversity',
            name: brand.institution,
          },
        }
      : {}),
  };
}

export default async function Home() {
  // Every section is live-wired, each falling back to mock content while the
  // backend is unreachable or its table is empty.
  const [
    apiPosts,
    apiUpcoming,
    apiPast,
    apiOpportunities,
    apiCollections,
    apiLeadership,
    apiAnnouncements,
    apiSpotlights,
    apiHeroUrls,
  ] = await Promise.all([
    getBlogPosts(),
    getEvents(),
    getPastEvents(),
    getOpportunities(),
    getGalleryCollections(),
    getLeadership(),
    getAnnouncements(),
    getSpotlights(),
    getHeroImageUrls(),
  ]);
  const blogPosts = apiPosts.length > 0 ? apiPosts : blogPostsAsPublic;
  const upcoming = apiUpcoming.length > 0 ? apiUpcoming : upcomingEvents;
  const recent = apiPast.length > 0 ? apiPast : recentEvents;
  const opportunities = apiOpportunities.length > 0 ? apiOpportunities : mockOpportunities;
  const galleryCollections = apiCollections.length > 0 ? apiCollections : mockGalleryCollections;
  const leadership = apiLeadership.length > 0 ? apiLeadership : mockLeadership;
  const announcements = apiAnnouncements.length > 0 ? apiAnnouncements : mockAnnouncements;
  const personality = apiSpotlights.personality ?? mockPersonality;
  const patron = apiSpotlights.patron ?? mockPatron;
  const heroSlides =
    apiHeroUrls.length > 0
      ? apiHeroUrls.map((url, i) => ({ url, caption: `Hero slide ${i + 1}` }))
      : mockHeroSlides;

  const brand = await getBranding();

  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildOrganizationJsonLd(brand)) }}
      />

      {/* HERO */}
      <section className="overflow-hidden border-b" style={{ borderColor: T.line }}>
        <div className="g-hero mx-auto grid min-h-[540px] max-w-[1180px] grid-cols-[1fr_1.15fr] items-stretch">
          <div className="g-hero-text flex flex-col justify-center py-24 pl-10 pr-14">
            <p
              className="g-hero-eyebrow mb-[22px] text-[12.5px] font-bold uppercase tracking-[0.14em]"
              style={{ color: T.maroon }}
            >
              {brand.fullName || brand.name}
            </p>
            <h1
              className="g-h1 f-serif mb-6 text-[58px] font-semibold leading-[1.04] tracking-[-0.015em]"
              style={{ color: T.ink }}
            >
              Engineering excellence, organized
            </h1>
            <p className="g-hero-sub mb-9 max-w-[26em] text-lg leading-[1.6]" style={{ color: T.bodySoft }}>
              Standards, community, and continuing growth for engineers across Ghana.
            </p>
            <div className="flex flex-wrap gap-[14px]">
              <Link
                href="/register"
                className="g-cta-gold-m rounded-[9px] px-[26px] py-[14px] text-[15.5px] font-semibold text-white"
                style={{ background: T.maroon }}
              >
                Become a member
              </Link>
              <Link
                href="/#about"
                className="g-cta-ghost-m rounded-[9px] border bg-[var(--brand-card)] px-[26px] py-[14px] text-[15.5px] font-semibold"
                style={{ borderColor: T.lineStrong, color: '#3A332C' }}
              >
                Learn more
              </Link>
            </div>
          </div>
          {/* Bleed the photo to the right viewport edge on wide screens. */}
          <div
            className="g-hero-bleed"
            style={{ marginRight: 'calc(-1 * max(0px, (100vw - 1180px) / 2))' }}
          >
            <HeroCarousel slides={heroSlides} />
          </div>
        </div>
      </section>

      {/* PERSONALITY OF THE WEEK */}
      <SpotlightSection id="about" spotlight={personality} tinted />

      {/* PATRON */}
      <SpotlightSection spotlight={patron} reverse />

      {/* AT A GLANCE */}
      <Section id="glance" >
        <AtAGlance />
      </Section>

      {/* ANNOUNCEMENTS */}
      <Section id="announcements" tinted>
        <SectionHeading
          title="Announcements"
          viewAll={{ href: '/announcements', label: 'All announcements' }}
        />
        <AnnouncementsGrid items={announcements.slice(0, 3)} />
      </Section>

      {/* UPCOMING EVENTS */}
      <Section id="events">
        <SectionHeading title="Upcoming events" viewAll={{ href: '/events', label: 'All events' }} />
        <EventsGrid items={upcoming.slice(0, 3)} scrollOnMobile />
      </Section>

      {/* RECENT EVENTS */}
      <Section tinted>
        <SectionHeading title="Recent events" viewAll={{ href: '/events', label: 'All events' }} />
        <EventsGrid items={recent.slice(0, 3)} scrollOnMobile />
      </Section>

      {/* FROM THE BLOG */}
      <Section tinted>
        <SectionHeading title="From the blog" viewAll={{ href: '/blog', label: 'All posts' }} />
        <div className="g-grid3 grid grid-cols-3 gap-[22px]">
          {blogPosts.slice(0, 3).map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="flex flex-col overflow-hidden rounded-[12px] border bg-[var(--brand-card)] transition-shadow hover:shadow-[0_16px_34px_-22px_rgba(40,20,10,0.45)]"
              style={{ borderColor: T.line, color: 'inherit' }}
            >
              <div className="h-[170px] overflow-hidden" style={{ background: T.tintDeep }}>
                {post.coverThumbUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={post.coverThumbUrl} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="p-[22px]">
                <div
                  className="mb-[10px] text-[11px] font-bold uppercase tracking-[0.09em]"
                  style={{ color: T.goldText }}
                >
                  {post.tag}
                </div>
                <div className="f-serif text-[19px] font-semibold leading-[1.25]" style={{ color: T.ink }}>
                  {post.title}
                </div>
                <div className="mt-3 text-[13px]" style={{ color: T.fainter }}>
                  {post.author} · {post.date}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </Section>

      {/* OPPORTUNITIES */}
      <Section id="opportunities">
        <SectionHeading
          title="Latest opportunities"
          viewAll={{ href: '/opportunities', label: 'All opportunities' }}
          subtitle="Scholarships, internships, and graduate programmes for engineering students."
        />
        <div className="g-grid3 grid grid-cols-3 gap-[22px]">
          {opportunities.slice(0, 3).map((item) => (
            <OpportunityCard key={item.title} item={item} />
          ))}
        </div>
      </Section>

      {/* MEMBERS PORTAL */}
      <Section id="portal" paddingY="py-14">
        <div
          className="g-portal relative flex flex-wrap items-center justify-between gap-10 overflow-hidden rounded-[16px] px-14 py-[52px]"
          style={{ background: T.maroon }}
        >
          <div
            className="pointer-events-none absolute -right-10 -top-10 h-[240px] w-[240px] rounded-full"
            style={{ background: 'rgba(194,154,59,0.14)' }}
          />
          <div className="relative">
            <h2 className="f-serif m-0 mb-3 text-[34px] font-semibold text-white">Members portal</h2>
            <p className="m-0 max-w-[34em] text-[16.5px] leading-[1.6]" style={{ color: T.onMaroon }}>
              Dues, receipts, event registration, and your membership certificate — all in one place.
            </p>
          </div>
          <Link
            href="/login"
            className="relative flex-none rounded-[9px] px-[34px] py-[15px] text-base font-bold"
            style={{ background: T.goldCta, color: T.goldCtaText }}
          >
            Sign in
          </Link>
        </div>
      </Section>

      {/* LEADERSHIP */}
      <Section id="leadership">
        <SectionHeading title="Leadership" viewAll={{ href: '/executives', label: 'Past executives' }} />
        <div className="g-leaders grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-6 gap-y-8">
          {leadership.map((person) => (
            <div key={person.id}>
              <LeaderPhoto
                photoUrl={person.photoUrl}
                name={person.name}
                frameClass="mb-4 h-[230px] rounded-[14px] shadow-[0_16px_34px_-26px_rgba(40,20,10,0.4)]"
                sizes="(max-width: 860px) 45vw, 230px"
              />
              <div className="text-[16.5px] font-bold" style={{ color: T.inkCard }}>
                {person.name}
              </div>
              <div className="mt-[2px] text-[13.5px]" style={{ color: T.faint }}>
                {person.role}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* GALLERY */}
      <Section id="gallery" tinted>
        <SectionHeading title="Gallery" viewAll={{ href: '/gallery', label: 'Full gallery' }} />
        <div className="g-gallery g-scroll-m grid grid-cols-4 gap-[22px]">
          {galleryCollections.slice(0, 4).map((collection) => (
            <AlbumCard key={collection.slug} collection={collection} height={200} />
          ))}
        </div>
      </Section>

      {/* NEWSLETTER */}
      <Section paddingY="py-16">
        <div className="g-newsletter flex flex-wrap items-center justify-between gap-10">
          <div>
            <h2 className="f-serif m-0 mb-[6px] text-[30px] font-semibold" style={{ color: T.ink }}>
              Stay informed
            </h2>
            <p className="m-0 text-base" style={{ color: T.muted }}>
              Monthly newsletter with events and announcements.
            </p>
          </div>
          <NewsletterForm />
        </div>
      </Section>
    </PublicShell>
  );
}
