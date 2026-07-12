import { ChevronDown } from 'lucide-react';
import PublicShell from '@/components/PublicShell';
import PageHeader from '@/components/PageHeader';
import GalleryTiles from '@/components/GalleryTiles';
import GalleryShowcase from '@/components/GalleryShowcase';
import { galleryItems as dummyGalleryItems } from '@/lib/public-content';
import { getGalleryItems } from '@/lib/public-api';

export const metadata = {
  title: 'Gallery | GESA-UENR',
  description: 'Photos from GESA-UENR events, outreach, and campus life.',
};

export default async function GalleryPage() {
  const items = await getGalleryItems();
  const photos = items.filter(
    (i): i is typeof i & { imageUrl: string } => Boolean(i.imageUrl),
  );

  // Until real photos exist, keep the placeholder-tile layout.
  if (photos.length === 0) {
    return (
      <PublicShell>
        <PageHeader
          title="Gallery"
          subtitle="Moments from engineering week, outreach programmes, and life across campus."
        />
        <div className="g-pad px-16 py-12 pb-20">
          <GalleryTiles items={dummyGalleryItems} />
        </div>
      </PublicShell>
    );
  }

  const cover = photos[0];

  return (
    <PublicShell>
      {/* COVER — full-viewport photo under the sticky nav */}
      <div className="relative flex h-[calc(100vh-81px)] min-h-[420px] items-center justify-center overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={cover.imageUrl}
          alt={cover.caption}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-[oklch(20%_0.02_20)]/40" />
        <div className="relative px-6 text-center">
          <p className="mb-4 text-[12px] font-semibold uppercase tracking-[0.2em] text-[oklch(88%_0.06_85)]">
            GESA-UENR
          </p>
          <h1 className="font-[family-name:var(--font-newsreader)] text-[52px] font-medium leading-[1.1] text-white">
            Gallery
          </h1>
          <p className="mt-4 text-[14px] uppercase tracking-[0.14em] text-white/75">
            Moments from across campus
          </p>
        </div>
        <ChevronDown
          size={26}
          strokeWidth={1.5}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 animate-bounce text-white/80"
        />
      </div>

      {/* SHOWCASE GRID */}
      <div className="px-[10px] py-[10px] md:px-4 md:py-6">
        <GalleryShowcase photos={photos} />
      </div>
    </PublicShell>
  );
}
