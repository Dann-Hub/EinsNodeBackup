import Link from 'next/link';
import { Image as ImageIcon } from 'lucide-react';
import { T } from '@/lib/public-theme';
import type { GalleryCollection } from '@/lib/mock-content';

// Gallery album card: cover photo with gradient overlay, gold category chip,
// title, and photo count + date. Shared by /gallery and the homepage strip.
export default function AlbumCard({
  collection,
  height = 270,
}: {
  collection: Pick<
    GalleryCollection,
    'title' | 'slug' | 'category' | 'shortDate' | 'coverImageUrl' | 'photoCount'
  >;
  height?: number;
}) {
  return (
    <Link href={`/gallery/${collection.slug}`} className="block" style={{ color: 'inherit' }}>
      <div className="relative overflow-hidden rounded-[16px] shadow-[0_20px_42px_-28px_rgba(40,20,10,0.4)] transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-[0_26px_50px_-28px_rgba(40,20,10,0.5)]">
        <div className="overflow-hidden" style={{ height, background: T.tintDeep }}>
          {collection.coverImageUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={collection.coverImageUrl}
              alt={collection.title}
              className="h-full w-full object-cover"
            />
          )}
        </div>
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(to top, rgba(20,10,12,0.74), transparent 55%)' }}
        />
        <span
          className="absolute left-4 top-4 rounded-full px-[11px] py-[5px] text-[10.5px] font-bold uppercase tracking-[0.09em]"
          style={{ background: T.goldLight, color: T.goldCtaText }}
        >
          {collection.category}
        </span>
        <div className="absolute bottom-[18px] left-5 right-5">
          <div className="f-serif mb-[5px] text-[22px] font-semibold leading-[1.2] text-white">
            {collection.title}
          </div>
          <div
            className="flex items-center gap-2 text-[13px]"
            style={{ color: 'rgba(255,255,255,0.85)' }}
          >
            <ImageIcon size={14} />
            {collection.photoCount} photos · {collection.shortDate}
          </div>
        </div>
      </div>
    </Link>
  );
}
