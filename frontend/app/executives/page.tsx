import PublicShell from '@/components/PublicShell';
import ExecutivesBrowser from '@/components/ExecutivesBrowser';
import { executivesByYear as mockExecutivesByYear } from '@/lib/mock-content';
import type { ArchivedExecutive } from '@/lib/mock-content';
import { getExecutivesByYear, getExecutiveYears } from '@/lib/public-api';
import { getBranding } from '@/lib/branding';
import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();
  return {
    title: 'Executives',
    description: `Meet the executive body of ${brand.fullName || brand.name}, past and present.`,
    alternates: { canonical: '/executives' },
  };
}

export default async function ExecutivesPage() {
  // Live rosters keyed by academic session (active year first); mock fallback
  // while the backend is unreachable or has no linked years.
  const years = await getExecutiveYears();
  const sorted = [...years].sort((a, b) =>
    a.isActive === b.isActive ? b.name.localeCompare(a.name) : a.isActive ? -1 : 1,
  );
  const rosters = await Promise.all(sorted.map((y) => getExecutivesByYear(y.name)));

  const executivesByYear: Record<string, ArchivedExecutive[]> = {};
  sorted.forEach((y, i) => {
    if (rosters[i].length > 0) executivesByYear[y.name] = rosters[i];
  });
  const live = Object.keys(executivesByYear).length > 0;

  return (
    <PublicShell>
      <ExecutivesBrowser
        years={Object.keys(live ? executivesByYear : mockExecutivesByYear)}
        executivesByYear={live ? executivesByYear : mockExecutivesByYear}
      />
    </PublicShell>
  );
}
