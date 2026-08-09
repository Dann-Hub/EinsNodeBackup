import PublicShell from '@/components/PublicShell';
import AnnouncementsGrid from '@/components/AnnouncementsGrid';
import { announcements as mockAnnouncements } from '@/lib/mock-content';
import { getAnnouncements } from '@/lib/public-api';
import { T } from '@/lib/public-theme';
import { getBranding } from '@/lib/branding';
import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();
  return {
    title: 'Announcements',
    description: `Official announcements from ${brand.fullName || brand.name}.`,
    alternates: { canonical: '/announcements' },
  };
}

export default async function AnnouncementsPage() {
  // Live published announcements; mock fallback while the backend is
  // unreachable or the table is empty.
  const [apiAnnouncements, brand] = await Promise.all([
    getAnnouncements(),
    getBranding(),
  ]);
  const announcements = apiAnnouncements.length > 0 ? apiAnnouncements : mockAnnouncements;

  return (
    <PublicShell>
      {/* HERO */}
      <section className="border-b" style={{ borderColor: T.line }}>
        <div className="g-pad g-section mx-auto max-w-[1180px] px-10 pb-16 pt-[84px]">
          <div
            className="mb-5 text-[12.5px] font-bold uppercase tracking-[0.14em]"
            style={{ color: T.maroon }}
          >
            {brand.name}
          </div>
          <h1
            className="f-serif m-0 mb-5 text-[56px] font-semibold leading-[1.05] tracking-[-0.015em] max-[860px]:text-[36px]"
            style={{ color: T.ink }}
          >
            Announcements
          </h1>
          <p className="m-0 max-w-[34em] text-lg leading-[1.6]" style={{ color: T.bodySoft }}>
            Dues deadlines, academic notices, and association news — straight from the executive
            body.
          </p>
        </div>
      </section>

      <section style={{ background: T.tint }}>
        <div className="g-pad g-section mx-auto max-w-[1180px] px-10 pb-20 pt-14">
          <AnnouncementsGrid items={announcements} />
        </div>
      </section>
    </PublicShell>
  );
}
