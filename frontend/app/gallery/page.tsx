import PublicShell from '@/components/PublicShell';
import GalleryAlbums from '@/components/GalleryAlbums';
import { galleryCollections as mockCollections } from '@/lib/mock-content';
import { getGalleryCollections } from '@/lib/public-api';
import { T } from '@/lib/public-theme';
import { getBranding } from '@/lib/branding';
import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();
  return {
    title: 'Gallery',
    description: `Photo collections from ${brand.name} events, outreach, and community life.`,
    alternates: { canonical: '/gallery' },
  };
}

export default async function GalleryPage() {
  const [apiCollections, brand] = await Promise.all([
    getGalleryCollections(),
    getBranding(),
  ]);
  const galleryCollections = apiCollections.length > 0 ? apiCollections : mockCollections;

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
            Gallery
          </h1>
          <p className="m-0 max-w-[34em] text-lg leading-[1.6]" style={{ color: T.bodySoft }}>
            Moments from our events, outreach, and community — captured across the years.
          </p>
        </div>
      </section>

      <GalleryAlbums collections={galleryCollections} />
    </PublicShell>
  );
}
