import Link from 'next/link';
import PublicShell from '@/components/PublicShell';
import { demoGalleryCollections } from '@/lib/public-content';
import { getGalleryCollections } from '@/lib/public-api';
import { formatCollectionDate } from '@/utils/galleryDate';

export const metadata = {
  title: 'Gallery',
  description: 'Photo collections from GESA-UENR events, outreach, and campus life.',
  alternates: { canonical: '/gallery' },
};

// Pixieset-style collections index: centered wordmark over a grid of square
// cover cards, each opening the collection at /gallery/[slug].
export default async function GalleryPage() {
  const real = await getGalleryCollections();
  // Until an admin creates the first collection, show the stock demo set.
  const collections = real.length > 0 ? real : demoGalleryCollections;

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-[1100px] px-6 pb-24 pt-16">
        <h1 className="text-center text-[20px] font-bold uppercase tracking-[0.24em] text-[oklch(24%_0.01_80)]">
          GESA UENR
        </h1>

        <div className="mt-16 grid grid-cols-1 gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((c) => {
            const date = formatCollectionDate(c.eventDate);
            return (
              <Link key={c.slug} href={`/gallery/${c.slug}`} className="group block">
                <span className="block aspect-square overflow-hidden bg-[oklch(96%_0.005_80)]">
                  {c.coverImageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={c.coverImageUrl}
                      alt={c.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                  )}
                </span>
                <span className="mt-5 block text-center text-[13px] font-bold uppercase tracking-[0.18em] text-[oklch(24%_0.01_80)]">
                  {c.title}
                </span>
                {date && (
                  <span className="mt-2 block text-center text-[10.5px] uppercase tracking-[0.18em] text-[oklch(60%_0.01_80)]">
                    {date}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>
    </PublicShell>
  );
}
