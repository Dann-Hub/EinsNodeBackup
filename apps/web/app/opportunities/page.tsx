import PublicShell from '@/components/PublicShell';
import OpportunitiesExplorer from '@/components/OpportunitiesExplorer';
import { opportunities as mockOpportunities } from '@/lib/mock-content';
import { getOpportunities } from '@/lib/public-api';
import { T } from '@/lib/public-theme';
import { getBranding } from '@/lib/branding';
import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();
  return {
    title: 'Opportunities',
    description: `Scholarships, internships, and graduate programmes for ${brand.name} members.`,
    alternates: { canonical: '/opportunities' },
  };
}

export default async function OpportunitiesPage() {
  const [apiOpportunities, brand] = await Promise.all([
    getOpportunities(),
    getBranding(),
  ]);
  const opportunities = apiOpportunities.length > 0 ? apiOpportunities : mockOpportunities;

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
            Opportunities
          </h1>
          <p className="m-0 max-w-[34em] text-lg leading-[1.6]" style={{ color: T.bodySoft }}>
            Scholarships, internships, and graduate programmes curated for {brand.name} members.
          </p>
        </div>
      </section>

      <OpportunitiesExplorer items={opportunities} />
    </PublicShell>
  );
}
