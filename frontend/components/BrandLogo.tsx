import Image from 'next/image';

/**
 * The association's logo.
 *
 * `unoptimized` on purpose: a white-label logo can live on any host an admin
 * uploads to or points at, and next/image rejects any origin missing from
 * `remotePatterns` in next.config.ts. Pinning hosts works when the images are
 * ours; it would mean editing config for every new association here. Logos are
 * small and served once per page, so skipping the optimizer costs little.
 *
 * Takes props rather than reading context so the same component works in
 * server and client trees.
 */
export default function BrandLogo({
  src,
  alt,
  size = 40,
  className = 'h-full w-full object-cover',
}: {
  src: string;
  alt: string;
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      width={size}
      height={size}
      className={className}
      unoptimized
    />
  );
}
