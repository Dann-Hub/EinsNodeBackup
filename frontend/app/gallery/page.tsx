import PublicShell from '@/components/PublicShell';
import PageHeader from '@/components/PageHeader';
import GalleryTiles from '@/components/GalleryTiles';
import { galleryItems } from '@/lib/public-content';

export const metadata = {
  title: 'Gallery | GESA-UENR',
  description: 'Photos from GESA-UENR events, outreach, and campus life.',
};

export default function GalleryPage() {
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
