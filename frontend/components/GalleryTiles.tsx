import type { GalleryItem } from '@/lib/public-content';

// Striped placeholder tiles until real gallery photos exist in GCS.
export default function GalleryTiles({ items }: { items: GalleryItem[] }) {
  return (
    <div className="g-gallery grid grid-cols-3 gap-5">
      {items.map((item) => (
        <div
          key={item.caption}
          className="flex aspect-[4/3] items-center justify-center rounded-[10px]"
          style={{
            background: `repeating-linear-gradient(45deg,oklch(91% 0.02 ${item.hue}),oklch(91% 0.02 ${item.hue}) 10px,oklch(95% 0.02 ${item.hue}) 10px,oklch(95% 0.02 ${item.hue}) 20px)`,
          }}
        >
          <span className="font-mono text-[12px] tracking-[0.05em] text-[oklch(45%_0.02_80)]">{item.caption}</span>
        </div>
      ))}
    </div>
  );
}
