import PublicShell from '@/components/PublicShell';
import PageHeader from '@/components/PageHeader';
import OpportunityCard from '@/components/OpportunityCard';
import { opportunities } from '@/lib/public-content';

export const metadata = {
  title: 'Opportunities | GESA-UENR',
  description: 'Scholarships, internships, and graduate programmes for engineering students.',
};

export default function OpportunitiesPage() {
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
