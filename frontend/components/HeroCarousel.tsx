'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import type { HeroSlide } from '@/lib/public-content';

const ADVANCE_MS = 6000;

export default function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % slides.length), ADVANCE_MS);
    return () => clearInterval(timer);
  }, [paused, slides.length]);

  if (slides.length === 0) return null;

  return (
    <div
      className="g-hero-img relative min-h-[540px] overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {slides.map((slide, i) => (
        <div
          key={slide.caption}
          aria-hidden={i !== index}
          className="absolute inset-0 flex items-center justify-center transition-opacity duration-700"
          style={{
            opacity: i === index ? 1 : 0,
            background: slide.url
              ? undefined
              : 'repeating-linear-gradient(135deg,oklch(90% 0.02 85),oklch(90% 0.02 85) 14px,oklch(94% 0.02 85) 14px,oklch(94% 0.02 85) 28px)',
          }}
        >
          {slide.url ? (
            <Image
              src={slide.url}
              alt="GESA members at work"
              fill
              sizes="(max-width: 860px) 100vw, 50vw"
              className="object-cover"
              priority={i === 0}
              fetchPriority={i === 0 ? 'high' : undefined}
            />
          ) : (
            <span className="font-mono text-[13px] tracking-[0.05em] text-[oklch(45%_0.02_85)]">{slide.caption}</span>
          )}
        </div>
      ))}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[120px]"
        style={{ background: 'linear-gradient(to top, rgba(20,10,12,0.62), transparent)' }}
      />
      {slides.length > 1 && (
        <div className="absolute bottom-[26px] right-[26px] flex gap-[7px]">
          {slides.map((slide, i) => (
            <button
              key={slide.caption}
              type="button"
              aria-label={`Show slide ${i + 1}`}
              onClick={() => setIndex(i)}
              className="h-[7px] w-[7px] rounded-full transition-colors"
              style={{ background: i === index ? '#fff' : 'rgba(255,255,255,0.45)' }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
