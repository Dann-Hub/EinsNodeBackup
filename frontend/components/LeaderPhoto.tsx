'use client';

import React, { useState } from 'react';
import Image from 'next/image';

interface LeaderPhotoProps {
    photoUrl: string | null;
    name: string;
    /** Frame shape/spacing classes; override for larger or unrounded frames. */
    frameClass?: string;
    /** next/image sizes hint — raise it when the rendered photo is larger. */
    sizes?: string;
    /** JPEG quality — must be listed in next.config images.qualities. */
    quality?: number;
}

// The photo URL may be a guessed SIS portrait that doesn't exist for every
// member, so a load error swaps in the striped placeholder instead of a
// broken image.
const LeaderPhoto = ({
    photoUrl,
    name,
    frameClass = 'mb-[14px] aspect-square rounded-[10px]',
    sizes = '200px',
    quality,
}: LeaderPhotoProps) => {
    const [failed, setFailed] = useState(false);

    if (!photoUrl || failed) {
        return (
            <div
                className={`w-full ${frameClass}`}
                style={{
                    background:
                        'repeating-linear-gradient(45deg,oklch(90% 0.01 80),oklch(90% 0.01 80) 6px,oklch(95% 0.01 80) 6px,oklch(95% 0.01 80) 12px)',
                }}
            />
        );
    }

    return (
        <div className={`relative w-full overflow-hidden ${frameClass}`}>
            <Image
                src={photoUrl}
                alt={name}
                fill
                sizes={sizes}
                quality={quality}
                className="object-cover"
                onError={() => setFailed(true)}
            />
        </div>
    );
};

export default LeaderPhoto;
