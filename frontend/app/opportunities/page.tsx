import PublicShell from '@/components/PublicShell';
import PageHeader from '@/components/PageHeader';
import OpportunityCard from '@/components/OpportunityCard';
import { opportunities as dummyOpportunities } from '@/lib/public-content';
import { getOpportunities } from '@/lib/public-api';

export const metadata = {
  title: 'Opportunities',
  description: 'Scholarships, internships, and graduate programmes for engineering students.',
  alternates: { canonical: '/opportunities' },
};

export default async function OpportunitiesPage() {
  const apiOpportunities = await getOpportunities();
  const opportunities =
    apiOpportunities.length > 0 ? apiOpportunities : dummyOpportunities;

  return (
    <PublicShell>
      <PageHeader
        title="Opportunities"
        subtitle="Scholarships, internships, and graduate programmes curated for engineering students."
      />
      <div className="g-pad px-16 py-12 pb-20">
        <div className="g-grid3 grid grid-cols-3 gap-5">
          {opportunities.map((item) => (
            <OpportunityCard key={item.title} item={item} />
          ))}
        </div>
      </div>
    </PublicShell>
  );
}
