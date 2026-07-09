import Link from 'next/link';
import { Newsreader } from 'next/font/google';
import GesaNav from '@/components/GesaNav';
import AnnouncementsGrid from '@/components/AnnouncementsGrid';
import EventsGrid from '@/components/EventsGrid';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-newsreader',
});

const maroon = 'oklch(32% 0.13 20)';

const announcements = [
  { date: 'JUL 02, 2026', text: 'AGM registration now open for all chartered members' },
  { date: 'JUN 24, 2026', text: 'New CE credit requirements effective Jan 2027' },
  { date: 'JUN 11, 2026', text: 'Call for papers: 2026 National Symposium' },
  { date: 'MAY 28, 2026', text: 'Scholarship applications for the 2026/27 academic year now open' },
  { date: 'MAY 10, 2026', text: 'Mentorship program matching begins next week' },
  { date: 'APR 22, 2026', text: 'Chapter elections results announced' },
];

const events = [
  { date: 'AUG 14', title: 'National Engineering Symposium', location: 'Accra International Conference Centre' },
  { date: 'SEP 03', title: 'Kumasi Chapter Networking Evening', location: 'KNUST Engineering Auditorium' },
  { date: 'OCT 21', title: 'Annual General Meeting', location: 'GESA Head Office, Accra' },
  { date: 'NOV 05', title: 'Industry Career Fair', location: 'UENR Sunyani Campus' },
  { date: 'NOV 19', title: 'Takoradi Chapter Site Visit', location: 'Takoradi Port Engineering Works' },
  { date: 'DEC 10', title: 'Year-End Awards Dinner', location: 'Kempinski Hotel, Accra' },
];

const leadership = [
  { name: 'Dr. A. Mensah', role: 'President' },
  { name: 'E. Owusu', role: 'Vice President' },
  { name: 'S. Boateng', role: 'General Secretary' },
];

export default function Home() {
  return (
    <div className={`${newsreader.variable} bg-white`}>
      {/* NAV */}
      <GesaNav />

      {/* HERO */}
      <div className="g-hero grid grid-cols-2">
        <div className="g-hero-text flex flex-col justify-center px-16 py-[100px]">
          <p className="mb-[18px] text-[12.5px] font-semibold uppercase tracking-[0.14em]" style={{ color: maroon }}>
            Ghana Engineering Student Association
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
          className="g-hero-img flex min-h-[480px] items-center justify-center"
          style={{
            background:
              'repeating-linear-gradient(135deg,oklch(90% 0.02 85),oklch(90% 0.02 85) 14px,oklch(94% 0.02 85) 14px,oklch(94% 0.02 85) 28px)',
          }}
        >
          <span className="font-mono text-[13px] tracking-[0.05em] text-[oklch(45%_0.02_85)]">[ photo: members at work ]</span>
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
          {[
            { value: '1,240+', label: 'Registered members' },
            { value: '16', label: 'Regional chapters' },
            { value: '1958', label: 'Founded' },
          ].map((stat) => (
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
        <AnnouncementsGrid items={announcements} />
      </div>

      {/* EVENTS */}
      <div id="events" className="g-pad border-t border-[oklch(92%_0.01_80)] px-16 py-20">
        <h2 className="mb-[30px] font-[family-name:var(--font-newsreader)] text-[28px] font-medium text-[oklch(18%_0.01_80)]">
          Upcoming events
        </h2>
        <EventsGrid items={events} />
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
        <div className="g-leaders grid max-w-[800px] grid-cols-3 gap-6">
          {leadership.map((person) => (
            <div key={person.name} className="text-center">
              <div
                className="mb-[14px] aspect-square w-full rounded-[10px]"
                style={{
                  background:
                    'repeating-linear-gradient(45deg,oklch(90% 0.01 80),oklch(90% 0.01 80) 6px,oklch(95% 0.01 80) 6px,oklch(95% 0.01 80) 12px)',
                }}
              />
              <div className="text-sm font-semibold text-[oklch(20%_0.01_80)]">{person.name}</div>
              <div className="mt-[3px] text-[12.5px] text-[oklch(50%_0.01_80)]">{person.role}</div>
            </div>
          ))}
        </div>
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
