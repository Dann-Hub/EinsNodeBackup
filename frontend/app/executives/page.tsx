import PublicShell from '@/components/PublicShell';
import PageHeader from '@/components/PageHeader';
import ExecutivesByYear from '@/components/ExecutivesByYear';
import { pastExecutives as dummyPastExecutives } from '@/lib/public-content';
import type { ArchivedExecutive } from '@/lib/public-content';
import {
  getExecutiveYears,
  getExecutivesByYear,
  getLeadership,
} from '@/lib/public-api';

export const metadata = {
  title: 'Executives',
  description: 'Meet the executive body of the Ghana Engineering Students’ Association, past and present.',
  alternates: { canonical: '/executives' },
};

// Shown while no academic year is linked to any executive yet.
const FALLBACK_YEAR_LABEL = '2025/2026';

export default async function ExecutivesPage() {
  const [current, years] = await Promise.all([
    getLeadership(),
    getExecutiveYears(),
  ]);

  const activeYear = years.find((y) => y.isActive);
  const currentYearLabel = activeYear?.name ?? FALLBACK_YEAR_LABEL;

  // Past administrations, fetched per year the backend knows about; the
  // placeholder archive fills in until real history exists.
  const pastYears = years.filter((y) => !y.isActive);
  const rosters = await Promise.all(
    pastYears.map((y) => getExecutivesByYear(y.name)),
  );
  const archive: Record<string, ArchivedExecutive[]> = {};
  pastYears.forEach((y, i) => {
    if (rosters[i].length > 0) archive[y.name] = rosters[i];
  });

  const hasRealArchive = Object.keys(archive).length > 0;

  return (
    <PublicShell>
      <PageHeader
        title="Our executives"
        subtitle="Behind every success is a team of committed leaders — browse the administrations by academic year."
      />
      <ExecutivesByYear
        currentYearLabel={currentYearLabel}
        currentExecutives={current.map((p) => ({ name: p.name, role: p.role, photoUrl: p.photoUrl }))}
        archive={hasRealArchive ? archive : dummyPastExecutives}
      />
    </PublicShell>
  );
}
