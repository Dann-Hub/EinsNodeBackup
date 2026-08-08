import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PublicShell from '@/components/PublicShell';
import CollectionGallery from '@/components/CollectionGallery';
import { galleryCollections } from '@/lib/mock-content';
import { getGalleryCollection } from '@/lib/public-api';
import { getBranding } from '@/lib/branding';

interface PageProps {
  params: Promise<{ slug: string }>;
}

// Live collection when the backend has it; mock fallback otherwise.
async function loadCollection(slug: string) {
  const real = await getGalleryCollection(slug);
  if (real && real.photos.length > 0) return real;
  return galleryCollections.find((c) => c.slug === slug) ?? null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const [collection, brand] = await Promise.all([loadCollection(slug), getBranding()]);
  const description = `Photo collection from ${brand.name} events, outreach, and community life.`;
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
        dateLabel={collection.eventDate}
        coverImageUrl={collection.coverImageUrl}
        photos={collection.photos}
      />
    </PublicShell>
  );
}
