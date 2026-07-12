'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';

export interface ShowcasePhoto {
  caption: string;
  imageUrl: string;
}

// Pixieset-style gallery: tight-gutter masonry columns with natural aspect
// ratios, and a white full-screen lightbox with keyboard navigation.
export default function GalleryShowcase({ photos }: { photos: ShowcasePhoto[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const close = useCallback(() => setOpenIndex(null), []);
  const step = useCallback(
    (delta: number) => {
      setOpenIndex((i) => (i === null ? i : (i + delta + photos.length) % photos.length));
    },
    [photos.length],
  );

  useEffect(() => {
    if (openIndex === null) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    // Lock page scroll while the lightbox is open
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [openIndex, close, step]);

  const current = openIndex !== null ? photos[openIndex] : null;

  return (
    <>
      {/* MASONRY GRID */}
      <div className="columns-1 gap-[10px] sm:columns-2 lg:columns-3">
        {photos.map((photo, i) => (
          <button
            key={photo.imageUrl}
            type="button"
            onClick={() => setOpenIndex(i)}
            className="group relative mb-[10px] block w-full cursor-zoom-in break-inside-avoid"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo.imageUrl}
              alt={photo.caption}
              className="h-auto w-full transition-opacity duration-300 group-hover:opacity-90"
              loading="lazy"
            />
            <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end bg-gradient-to-t from-[oklch(20%_0.02_20)]/70 to-transparent p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
              <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-white">
                {photo.caption}
              </span>
            </span>
          </button>
        ))}
      </div>

      {/* LIGHTBOX */}
      {current && openIndex !== null && (
        <div className="fixed inset-0 z-50 flex flex-col bg-white">
          {/* Top bar */}
          <div className="flex items-center justify-between px-5 py-4">
            <button
              type="button"
              onClick={close}
              aria-label="Back to gallery"
              className="p-2 text-[oklch(45%_0.01_80)] transition-colors hover:text-[oklch(18%_0.01_80)]"
            >
              <ArrowLeft size={20} />
            </button>
            <span className="text-[12px] font-semibold tracking-[0.08em] text-[oklch(55%_0.01_80)]">
              {openIndex + 1} / {photos.length}
            </span>
          </div>

          {/* Photo */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-14 sm:px-20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.imageUrl}
              alt={current.caption}
              className="max-h-full max-w-full object-contain"
            />
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous photo"
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-3 text-[oklch(45%_0.01_80)] transition-colors hover:text-[oklch(18%_0.01_80)] sm:left-5"
                >
                  <ChevronLeft size={30} strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next photo"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-3 text-[oklch(45%_0.01_80)] transition-colors hover:text-[oklch(18%_0.01_80)] sm:right-5"
                >
                  <ChevronRight size={30} strokeWidth={1.5} />
                </button>
              </>
            )}
          </div>

          {/* Caption */}
          <div className="px-6 pb-6 pt-4 text-center">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[oklch(55%_0.01_80)]">
              {current.caption}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
