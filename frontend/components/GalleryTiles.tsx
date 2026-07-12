import type { GalleryItem } from '@/lib/public-content';

// Real photos when the gallery API has content; striped placeholders otherwise.
export default function GalleryTiles({ items }: { items: GalleryItem[] }) {
  return (
    <div className="g-gallery grid grid-cols-3 gap-5">
      {items.map((item) =>
        item.imageUrl ? (
          <div key={item.caption} className="relative aspect-[4/3] overflow-hidden rounded-[10px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.imageUrl}
              alt={item.caption}
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
            />
          </div>
        ) : (
          <div
            key={item.caption}
            className="flex aspect-[4/3] items-center justify-center rounded-[10px]"
            style={{
              background: `repeating-linear-gradient(45deg,oklch(91% 0.02 ${item.hue}),oklch(91% 0.02 ${item.hue}) 10px,oklch(95% 0.02 ${item.hue}) 10px,oklch(95% 0.02 ${item.hue}) 20px)`,
            }}
          >
            <span className="font-mono text-[12px] tracking-[0.05em] text-[oklch(45%_0.02_80)]">{item.caption}</span>
          </div>
        ),
      )}
    </div>
  );
}
