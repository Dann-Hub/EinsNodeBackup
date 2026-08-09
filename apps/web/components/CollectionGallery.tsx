'use client';

import { useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { useBranding } from '@/context/BrandingContext';
import LightGallery from 'lightgallery/react';
import lgAutoplay from 'lightgallery/plugins/autoplay';
import lgShare from 'lightgallery/plugins/share';
import lgHash from 'lightgallery/plugins/hash';

import 'lightgallery/css/lightgallery.css';
import 'lightgallery/css/lg-autoplay.css';
import 'lightgallery/css/lg-share.css';
import './collection-lightbox.css';

import type { GalleryPhoto } from '@/lib/mock-content';

// Browser-facing API base: the same-origin /api rewrite in dev, the real
// backend URL in production builds
const API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL || '/api';

interface CollectionGalleryProps {
  slug: string;
  title: string;
  dateLabel: string | null;
  coverImageUrl: string | null;
  photos: GalleryPhoto[];
}

// Pixieset-style collection page: full-viewport cover with a "VIEW GALLERY"
// scroll cue, then a tight-gutter masonry grid opening into a lightGallery
// lightbox (zoom, thumbnails, slideshow, fullscreen) restyled white to match
// Pixieset's photo view. The hash plugin keeps the open photo in the URL
// (#lg=<slug>&slide=N) so individual photos are shareable.
export default function CollectionGallery({
  slug,
  title,
  dateLabel,
  coverImageUrl,
  photos,
}: CollectionGalleryProps) {
  const brand = useBranding();
  const gridRef = useRef<HTMLDivElement>(null);
  const cover = coverImageUrl ?? photos[0]?.imageUrl;

  return (
    <>
      {/* COVER — full viewport under the 81px nav */}
      <div className="relative flex h-[calc(100vh-81px)] min-h-[420px] items-center justify-center overflow-hidden">
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover}
            alt={title}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-[oklch(20%_0.02_20)]/40" />
        <div className="relative px-6 text-center">
          <h1 className="font-[family-name:var(--font-display-active)] text-[44px] font-medium leading-[1.1] text-white sm:text-[56px]">
            {title}
          </h1>
          {dateLabel && (
            <p className="mt-4 text-[12px] uppercase tracking-[0.22em] text-white/80">
              {dateLabel}
            </p>
          )}
          <button
            type="button"
            onClick={() =>
              gridRef.current?.scrollIntoView({ behavior: 'smooth' })
            }
            className="mt-9 inline-block border border-white/80 px-9 py-3.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-white transition-colors duration-300 hover:bg-white hover:text-[oklch(24%_0.01_80)]"
          >
            View Gallery
          </button>
        </div>
        <ChevronDown
          size={26}
          strokeWidth={1.5}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 animate-bounce text-white/80"
        />
      </div>

      {/* MASONRY GRID + LIGHTBOX */}
      <div ref={gridRef} className="scroll-mt-[81px] px-1.5 py-1.5 md:px-3 md:py-3">
        <div className="mb-6 mt-8 text-center md:mb-8">
          <h2 className="text-[15px] font-bold uppercase tracking-[0.2em] text-[oklch(24%_0.01_80)]">
            {title}
          </h2>
          <p className="mt-1.5 text-[10.5px] uppercase tracking-[0.18em] text-[oklch(46%_0.01_80)]">
            {brand.name}
          </p>
        </div>
        <LightGallery
          plugins={[lgAutoplay, lgShare, lgHash]}
          galleryId={slug}
          speed={300}
          download={true}
          facebook={true}
          twitter={true}
          pinterest={true}
          elementClassNames="columns-1 gap-1.5 sm:columns-2 lg:columns-3"
        >
          {photos.map((photo, i) => {
            // Drive-proxied photos support resized thumbnails (?sz=) and a
            // direct attachment mode (?download=1); other hosts go through
            // the generic download proxy.
            const isDrive = photo.imageUrl.includes('/gallery/drive/');
            // Grid tiles prefer the stored AVIF thumbnail (uploads/imports);
            // Drive photos get a resized variant via ?sz= instead.
            const gridSrc =
              photo.thumbnailUrl ??
              (isDrive ? `${photo.imageUrl}?sz=w800` : photo.imageUrl);
            // Lightbox slides use a wide resized variant (served via a CDN
            // redirect) — far faster than the multi-MB original, which stays
            // reachable through the download button.
            const slideSrc = isDrive ? `${photo.imageUrl}?sz=w2000` : photo.imageUrl;
            const downloadUrl = isDrive
              ? `${photo.imageUrl}?download=1`
              : `${API_BASE}/gallery/download?src=${encodeURIComponent(photo.imageUrl)}`;
            return (
            <a
              key={`${photo.imageUrl}-${i}`}
              href={slideSrc}
              data-src={slideSrc}
              data-download-url={downloadUrl}
              data-sub-html={photo.caption ? `<p>${photo.caption}</p>` : undefined}
              className="group relative mb-1.5 block cursor-pointer break-inside-avoid"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={gridSrc}
                alt={photo.caption || title}
                loading="lazy"
                className="h-auto w-full transition-opacity duration-300 group-hover:opacity-90"
              />
              {photo.caption && (
                <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end bg-gradient-to-t from-[oklch(20%_0.02_20)]/70 to-transparent p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-white">
                    {photo.caption}
                  </span>
                </span>
              )}
            </a>
            );
          })}
        </LightGallery>
      </div>
    </>
  );
}
