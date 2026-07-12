import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PublicShell from '@/components/PublicShell';
import CollectionGallery from '@/components/CollectionGallery';
import { demoGalleryCollections } from '@/lib/public-content';
import type { GalleryCollection } from '@/lib/public-content';
import { getGalleryCollection, getGalleryCollections } from '@/lib/public-api';
import { formatCollectionDate } from '@/utils/galleryDate';

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function loadCollection(slug: string): Promise<GalleryCollection | null> {
  const real = await getGalleryCollection(slug);
  if (real) return real;
  // The demo set is only reachable while no real collections exist, matching
  // the /gallery index fallback.
  const published = await getGalleryCollections();
  if (published.length > 0) return null;
  return demoGalleryCollections.find((c) => c.slug === slug) ?? null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const collection = await loadCollection(slug);
  const description =
    'Photo collection from GESA-UENR events, outreach, and campus life.';
  return {
    title: collection?.title ?? 'Gallery',
    description,
    alternates: { canonical: `/gallery/${slug}` },
    openGraph: collection?.coverImageUrl
      ? {
          title: collection.title,
          description,
          images: [{ url: collection.coverImageUrl, alt: collection.title }],
        }
      : undefined,
  };
}

export default async function GalleryCollectionPage({ params }: PageProps) {
  const { slug } = await params;
  const collection = await loadCollection(slug);
  if (!collection || collection.photos.length === 0) notFound();

  return (
    <PublicShell>
      <CollectionGallery
        slug={collection.slug}
        title={collection.title}
        dateLabel={formatCollectionDate(collection.eventDate)}
        coverImageUrl={collection.coverImageUrl}
        photos={collection.photos}
      />
    </PublicShell>
  );
}
