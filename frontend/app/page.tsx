import Image from 'next/image';
import Link from 'next/link';
import { Newsreader } from 'next/font/google';
import GesaNav from '@/components/GesaNav';
import AnnouncementsGrid, { type Announcement } from '@/components/AnnouncementsGrid';
import EventsGrid, { type EventItem } from '@/components/EventsGrid';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-newsreader',
});

const maroon = 'oklch(32% 0.13 20)';

// This file fetches on the server, where a relative /api base (used by the
// browser via the same-origin rewrite proxy) is not a valid fetch URL — talk
// to the backend directly instead.
const API_URL = process.env.BACKEND_INTERNAL_API_URL
    || (process.env.NEXT_PUBLIC_BACKEND_API_URL?.startsWith('http')
        ? process.env.NEXT_PUBLIC_BACKEND_API_URL
        : 'http://localhost:3001/api');
const REVALIDATE_SECONDS = 60;

interface AnnouncementDto {
  title: string;
  createdAt: string;
}

interface EventDto {
  title: string;
  venue: string | null;
  thumbnailUrl: string | null;
  startDate: string;
}

interface ExecutiveDto {
  id: string;
  member: {
    firstName: string;
    lastName: string;
    photoUrl: string | null;
  };
  position: {
    title: string;
  };
}

interface HomeStats {
  memberCount: number;
  chapterCount: number | null;
  foundingYear: number | null;
}

interface Leader {
  id: string;
  name: string;
  role: string;
  photoUrl: string | null;
}

// Fixed to UTC so the rendered date doesn't shift with the server's local
// timezone config — otherwise the same announcement/event can display a
// different day depending on where it's deployed.
function formatAnnouncementDate(iso: string): string {
  return new Date(iso)
    .toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' })
    .toUpperCase();
}

function formatEventDate(iso: string): string {
  return new Date(iso)
    .toLocaleDateString('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' })
    .toUpperCase();
}

async function getAnnouncements(): Promise<Announcement[]> {
  try {
    const res = await fetch(`${API_URL}/announcements/published`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: AnnouncementDto[] = await res.json();
    return data.map((a) => ({ date: formatAnnouncementDate(a.createdAt), text: a.title }));
  } catch {
    return [];
  }
}

async function getEvents(): Promise<EventItem[]> {
  try {
    const res = await fetch(`${API_URL}/events/upcoming`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: EventDto[] = await res.json();
    return data.map((e) => ({
      date: formatEventDate(e.startDate),
      title: e.title,
      location: e.venue || 'Location TBA',
      thumbnailUrl: e.thumbnailUrl,
    }));
  } catch {
    return [];
  }
}

async function getLeadership(): Promise<Leader[]> {
  try {
    const res = await fetch(`${API_URL}/executives?current=true`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: ExecutiveDto[] = await res.json();
    return data.map((e) => ({
      id: e.id,
      name: `${e.member.firstName} ${e.member.lastName}`.trim(),
      role: e.position.title,
      photoUrl: e.member.photoUrl,
    }));
  } catch {
    return [];
  }
}

async function getStats(): Promise<HomeStats> {
  try {
    const res = await fetch(`${API_URL}/home/stats`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return { memberCount: 0, chapterCount: null, foundingYear: null };
    return await res.json();
  } catch {
    return { memberCount: 0, chapterCount: null, foundingYear: null };
  }
}

async function getHeroImageUrl(): Promise<string | null> {
  try {
    const res = await fetch(`${API_URL}/home/hero-image`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return null;
    const data: { url: string | null } = await res.json();
    return data.url;
  } catch {
    return null;
  }
}

export default async function Home() {
  const [announcements, events, leadership, stats, heroImageUrl] = await Promise.all([
    getAnnouncements(),
    getEvents(),
    getLeadership(),
    getStats(),
    getHeroImageUrl(),
  ]);

  const stats3 = [
    {
      value: stats.memberCount > 0 ? `${stats.memberCount.toLocaleString()}+` : '0',
      label: 'Registered members',
    },
    { value: stats.chapterCount != null ? String(stats.chapterCount) : '—', label: 'Regional chapters' },
    { value: stats.foundingYear != null ? String(stats.foundingYear) : '—', label: 'Founded' },
  ];

  return (
    <div className={`${newsreader.variable} bg-white`}>
      {/* NAV */}
      <GesaNav />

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
        <div
          className="g-hero-img relative flex min-h-[480px] items-center justify-center overflow-hidden"
          style={
            heroImageUrl
              ? undefined
              : {
                  background:
                    'repeating-linear-gradient(135deg,oklch(90% 0.02 85),oklch(90% 0.02 85) 14px,oklch(94% 0.02 85) 14px,oklch(94% 0.02 85) 28px)',
                }
          }
        >
          {heroImageUrl ? (
            <Image
              src={heroImageUrl}
              alt="GESA members at work"
              fill
              sizes="(max-width: 860px) 100vw, 50vw"
              className="object-cover"
              priority
            />
          ) : (
            <span className="font-mono text-[13px] tracking-[0.05em] text-[oklch(45%_0.02_85)]">[ photo: members at work ]</span>
          )}
        </div>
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
        <div className="g-stats grid max-w-[800px] grid-cols-3 gap-6">
          {stats3.map((stat) => (
            <div key={stat.label} className="rounded-[10px] border border-[oklch(90%_0.01_80)] p-6">
              <div className="font-[family-name:var(--font-newsreader)] text-[28px] font-semibold" style={{ color: maroon }}>
                {stat.value}
              </div>
              <div className="mt-[6px] text-[13px] text-[oklch(48%_0.01_80)]">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ANNOUNCEMENTS */}
      <div id="announcements" className="g-pad border-t border-[oklch(92%_0.01_80)] bg-[oklch(98%_0.005_80)] px-16 py-20">
        <h2 className="mb-[30px] font-[family-name:var(--font-newsreader)] text-[28px] font-medium text-[oklch(18%_0.01_80)]">
          Announcements
        </h2>
        {announcements.length > 0 ? (
          <AnnouncementsGrid items={announcements} />
        ) : (
          <p className="text-[14.5px] text-[oklch(48%_0.01_80)]">No announcements yet — check back soon.</p>
        )}
      </div>

      {/* EVENTS */}
      <div id="events" className="g-pad border-t border-[oklch(92%_0.01_80)] px-16 py-20">
        <h2 className="mb-[30px] font-[family-name:var(--font-newsreader)] text-[28px] font-medium text-[oklch(18%_0.01_80)]">
          Upcoming events
        </h2>
        {events.length > 0 ? (
          <EventsGrid items={events} />
        ) : (
          <p className="text-[14.5px] text-[oklch(48%_0.01_80)]">No upcoming events scheduled.</p>
        )}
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
        <h2 className="mb-[30px] font-[family-name:var(--font-newsreader)] text-[28px] font-medium text-[oklch(18%_0.01_80)]">
          Leadership
        </h2>
        {leadership.length > 0 ? (
          <div className="g-leaders grid max-w-[800px] grid-cols-3 gap-6">
            {leadership.map((person) => (
              <div key={person.id} className="text-center">
                {person.photoUrl ? (
                  <div className="relative mb-[14px] aspect-square w-full overflow-hidden rounded-[10px]">
                    <Image src={person.photoUrl} alt={person.name} fill sizes="200px" className="object-cover" />
                  </div>
                ) : (
                  <div
                    className="mb-[14px] aspect-square w-full rounded-[10px]"
                    style={{
                      background:
                        'repeating-linear-gradient(45deg,oklch(90% 0.01 80),oklch(90% 0.01 80) 6px,oklch(95% 0.01 80) 6px,oklch(95% 0.01 80) 12px)',
                    }}
                  />
                )}
                <div className="text-sm font-semibold text-[oklch(20%_0.01_80)]">{person.name}</div>
                <div className="mt-[3px] text-[12.5px] text-[oklch(50%_0.01_80)]">{person.role}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[14.5px] text-[oklch(48%_0.01_80)]">Leadership information coming soon.</p>
        )}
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

      {/* FOOTER */}
      <div className="g-footer g-pad flex flex-wrap items-center justify-between gap-4 border-t border-[oklch(90%_0.01_80)] bg-[oklch(97%_0.005_80)] px-16 py-9">
        <span className="text-[13px] text-[oklch(45%_0.01_80)]">© 2026 Ghana Engineering Student Association</span>
        <div className="flex gap-[22px] text-[13px] text-[oklch(45%_0.01_80)]">
          <Link href="#">Contact</Link>
          <Link href="#">Privacy</Link>
          <Link href="#">Constitution</Link>
        </div>
      </div>

      <style>{`
        @media (max-width: 860px) {
          .g-pad { padding-left: 24px !important; padding-right: 24px !important; }
          .g-nav-links { display: none !important; }
          .g-nav-toggle { display: flex !important; }
          .g-hero { grid-template-columns: 1fr !important; }
          .g-hero-img { min-height: 220px !important; order: -1; }
          .g-hero-text { padding: 56px 24px !important; }
          .g-h1 { font-size: 32px !important; }
          .g-grid3 { grid-template-columns: 1fr !important; }
          .g-stats { grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)) !important; }
          .g-leaders { grid-template-columns: repeat(3, 1fr) !important; gap: 12px !important; }
          .g-portal { flex-direction: column !important; align-items: flex-start !important; text-align: left; margin-left: 24px !important; margin-right: 24px !important; padding: 32px 24px !important; }
          .g-portal a { width: 100%; text-align: center; box-sizing: border-box; }
          .g-newsletter { flex-direction: column !important; align-items: flex-start !important; }
          .g-newsletter-form { width: 100%; }
          .g-newsletter-form input { flex: 1; width: auto !important; }
          .g-footer { flex-direction: column !important; align-items: flex-start !important; }
        }
      `}</style>
    </div>
  );
}
