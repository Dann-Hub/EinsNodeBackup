import PublicShell from '@/components/PublicShell';
import PageHeader from '@/components/PageHeader';
import ExecutivesByYear from '@/components/ExecutivesByYear';
import { pastExecutives } from '@/lib/public-content';
import { getLeadership } from '@/lib/public-api';

export const metadata = {
  title: 'Executives | GESA-UENR',
  description: 'Meet the executive body of the Ghana Engineering Students’ Association, past and present.',
};

// TODO: derive the label from the active AcademicYear once executives are
// queryable by year on the backend.
const CURRENT_YEAR_LABEL = '2025/2026';

export default async function ExecutivesPage() {
  const current = await getLeadership();

  return (
    <PublicShell>
      <PageHeader
        title="Our executives"
        subtitle="Behind every success is a team of committed leaders — browse the administrations by academic year."
      />
      <ExecutivesByYear
        currentYearLabel={CURRENT_YEAR_LABEL}
        currentExecutives={current.map((p) => ({ name: p.name, role: p.role, photoUrl: p.photoUrl }))}
        archive={pastExecutives}
      />
    </PublicShell>
  );
}
