import Link from 'next/link';
import type { GalleryCollectionSummary } from '@/lib/public-content';
import { formatCollectionDate } from '@/utils/galleryDate';

// Homepage gallery preview: one card per collection (cover, title, count),
// each opening its /gallery/[slug] page — not a strip of individual photos.
export default function GalleryTiles({
  collections,
}: {
  collections: GalleryCollectionSummary[];
}) {
  return (
    <div className="g-gallery grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-4">
      {collections.map((c, i) => {
        const date = formatCollectionDate(c.eventDate);
        return (
          <Link key={c.slug} href={`/gallery/${c.slug}`} className="group block">
            <span className="relative block aspect-[4/3] overflow-hidden rounded-[10px] bg-[oklch(96%_0.005_80)]">
              {c.coverImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={c.coverImageUrl}
                  alt={c.title}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
              ) : (
                <span
                  className="absolute inset-0"
                  style={{
                    background: `repeating-linear-gradient(45deg,oklch(91% 0.02 ${[20, 85, 150][i % 3]}),oklch(91% 0.02 ${[20, 85, 150][i % 3]}) 10px,oklch(95% 0.02 ${[20, 85, 150][i % 3]}) 10px,oklch(95% 0.02 ${[20, 85, 150][i % 3]}) 20px)`,
                  }}
                />
              )}
            </span>
            <span className="mt-4 block text-[13px] font-bold uppercase tracking-[0.16em] text-[oklch(24%_0.01_80)]">
              {c.title}
            </span>
            <span className="mt-1 block text-[10.5px] uppercase tracking-[0.16em] text-[oklch(46%_0.01_80)]">
              {date ? `${date} · ` : ''}
              {c.photoCount} photo{c.photoCount === 1 ? '' : 's'}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
