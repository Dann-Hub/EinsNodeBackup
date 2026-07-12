import PublicShell from '@/components/PublicShell';
import PageHeader from '@/components/PageHeader';
import GalleryTiles from '@/components/GalleryTiles';
import { galleryItems as dummyGalleryItems } from '@/lib/public-content';
import { getGalleryItems } from '@/lib/public-api';

export const metadata = {
  title: 'Gallery | GESA-UENR',
  description: 'Photos from GESA-UENR events, outreach, and campus life.',
};

export default async function GalleryPage() {
  const apiGalleryItems = await getGalleryItems();
  const galleryItems =
    apiGalleryItems.length > 0 ? apiGalleryItems : dummyGalleryItems;

  return (
    <PublicShell>
      <PageHeader
        title="Gallery"
        subtitle="Moments from engineering week, outreach programmes, and life across campus."
      />
      <div className="g-pad px-16 py-12 pb-20">
        <GalleryTiles items={galleryItems} />
      </div>
    </PublicShell>
  );
}
