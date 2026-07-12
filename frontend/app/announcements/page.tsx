import PublicShell from '@/components/PublicShell';
import PageHeader from '@/components/PageHeader';
import AnnouncementsGrid from '@/components/AnnouncementsGrid';
import { dummyAnnouncements } from '@/lib/public-content';
import { getAnnouncements } from '@/lib/public-api';

export const metadata = {
  title: 'Announcements',
  description: 'Official announcements from the Ghana Engineering Students’ Association.',
  alternates: { canonical: '/announcements' },
};

export default async function AnnouncementsPage() {
  const announcements = await getAnnouncements();
  // Fall back to placeholder items while the database has no published
  // announcements, so the page never renders empty.
  const items = announcements.length > 0 ? announcements : dummyAnnouncements;

  return (
    <PublicShell>
      <PageHeader
        title="Announcements"
        subtitle="Dues deadlines, academic notices, and association news — straight from the executive body."
      />
      <div className="g-pad px-16 py-12 pb-20">
        <AnnouncementsGrid items={items} />
      </div>
    </PublicShell>
  );
}
