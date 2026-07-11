'use client';

import React, { useState } from 'react';
import Image from 'next/image';

interface LeaderPhotoProps {
    photoUrl: string | null;
    name: string;
}

// The photo URL may be a guessed SIS portrait that doesn't exist for every
// member, so a load error swaps in the striped placeholder instead of a
// broken image.
const LeaderPhoto = ({ photoUrl, name }: LeaderPhotoProps) => {
    const [failed, setFailed] = useState(false);

    if (!photoUrl || failed) {
        return (
            <div
                className="mb-[14px] aspect-square w-full rounded-[10px]"
                style={{
                    background:
                        'repeating-linear-gradient(45deg,oklch(90% 0.01 80),oklch(90% 0.01 80) 6px,oklch(95% 0.01 80) 6px,oklch(95% 0.01 80) 12px)',
                }}
            />
        );
    }

    return (
        <div className="relative mb-[14px] aspect-square w-full overflow-hidden rounded-[10px]">
            <Image
                src={photoUrl}
                alt={name}
                fill
                sizes="200px"
                className="object-cover"
                onError={() => setFailed(true)}
            />
        </div>
    );
};

export default LeaderPhoto;
